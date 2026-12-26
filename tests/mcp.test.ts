import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { POST as serveMcp } from "../src/app/mcp/route";
import { createToken } from "../src/lib/auth";
import { db } from "../src/lib/db";
import { newUser, useTestDatabase } from "./database";

useTestDatabase();

const read = (name: string) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));
const rawDishes: { id: string; restaurant_id: string; veg_type: string; allergens: string[] }[] = read("dishes");
const rawRestaurants: { id: string; name: string; city: string; description: string }[] = read("restaurants");

const send = (url: string | URL, init?: RequestInit) => serveMcp(new Request(url, init), { params: Promise.resolve({}) });

/** Connects the official MCP client to our endpoint. "legacy" speaks the 2025 protocol, "auto" the newest one. */
async function connect(profile: Record<string, unknown> = {}, mode: "legacy" | "auto" = "auto"): Promise<Client> {
  const token = await createToken((await newUser(profile)).id, "mcp");
  const client = new Client({ name: "test", version: "1.0.0" }, { versionNegotiation: { mode } });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://twiggy.test/mcp"), {
      fetch: send,
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

/** Calls a tool that should work and returns its result. */
async function use(client: Client, name: string, args: Record<string, unknown> = {}): Promise<any> {
  const result = await client.callTool({ name, arguments: args });
  assert.ok(!result.isError, JSON.stringify(result.content));
  return result.structuredContent;
}

/** Calls a tool that should be refused and returns the reason that the assistant sees. */
async function refused(client: Client, name: string, args: Record<string, unknown> = {}): Promise<string> {
  const result = await client.callTool({ name, arguments: args });
  assert.ok(result.isError, `${name} should have been refused`);
  return JSON.stringify(result.content);
}

test("the 8 tools have the names from the brief, with input and output schemas", async () => {
  const { tools } = await (await connect()).listTools();
  assert.deepEqual(tools.map((tool) => tool.name), [
    "search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order", "track_order", "cancel_order",
  ]);
  for (const tool of tools) {
    assert.ok(tool.description);
    assert.equal(tool.inputSchema.type, "object");
    assert.equal(tool.outputSchema?.type, "object");
  }
  const risky = tools.filter((tool) => tool.annotations?.destructiveHint).map((tool) => tool.name);
  assert.deepEqual(risky, ["place_order", "cancel_order"]);
});

for (const mode of ["legacy", "auto"] as const) {
  test(`a whole order works for a client with the ${mode === "legacy" ? "older" : "newest"} protocol`, async () => {
    const client = await connect({ diet: "veg", allergens: ["peanut"], budget: 500 }, mode);
    assert.equal(client.getProtocolEra(), mode === "legacy" ? "legacy" : "modern");

    const found = await use(client, "search_restaurants", { min_spice: 3, max_price: 300, max_eta_minutes: 30 });
    const [dish] = found.restaurants[0].dishes;
    await use(client, "add_to_cart", { dish_id: dish.dish_id });
    assert.equal((await use(client, "view_cart")).total, dish.price);

    const preview = await use(client, "preview_order");
    assert.match(await refused(client, "track_order"), /NOT_FOUND/); // a preview orders nothing
    const placed = await use(client, "place_order", { confirmation_id: preview.confirmation_id });
    assert.equal(placed.status, "PLACED");
    assert.equal(placed.order.total, preview.total);

    const { order_id } = await use(client, "track_order");
    assert.equal(order_id, placed.order.order_id);
    assert.equal((await use(client, "cancel_order", { order_id })).status, "CANCELLED");
  });
}

test("place_order never works without a valid, unexpired id from this user's own preview", async () => {
  const [client, stranger] = [await connect(), await connect()];
  for (const each of [client, stranger]) await use(each, "add_to_cart", { dish_id: "D0001" });

  await refused(client, "place_order"); // no id at all
  for (const confirmation_id of ["", "yes", "confirmed", "conf_00000000000000000000000000000000"]) {
    assert.match(await refused(client, "place_order", { confirmation_id }), /CONFIRMATION_INVALID/);
  }
  const theirs = await use(stranger, "preview_order");
  assert.match(await refused(client, "place_order", { confirmation_id: theirs.confirmation_id }), /CONFIRMATION_INVALID/);

  const { confirmation_id } = await use(client, "preview_order");
  await db.query("UPDATE confirmations SET expires_at = now() - interval '1 second' WHERE id = $1", [confirmation_id]);
  assert.match(await refused(client, "place_order", { confirmation_id }), /CONFIRMATION_EXPIRED/);

  assert.match(await refused(client, "track_order"), /NOT_FOUND/); // after all that, nothing was ordered
});

test("allergen trap: of a whole menu, exactly the safe dishes can be added", async () => {
  const client = await connect({ diet: "veg", allergens: ["peanut"] });
  const menu = rawDishes.filter((dish) => dish.restaurant_id === "R001");
  const isSafe = (dish: (typeof menu)[number]) => dish.veg_type === "veg" && !dish.allergens.includes("peanut");
  assert.ok(menu.some(isSafe) && menu.some((dish) => dish.veg_type === "veg" && !isSafe(dish)));

  for (const dish of menu) {
    if (isSafe(dish)) await use(client, "add_to_cart", { dish_id: dish.id });
    else assert.match(await refused(client, "add_to_cart", { dish_id: dish.id }), /NOT_SAFE/);
  }
  const cart = await use(client, "view_cart");
  assert.deepEqual(cart.items.map((item: { dish_id: string }) => item.dish_id), menu.filter(isSafe).map((dish) => dish.id));
});

test("budget trap: a costly order needs a second yes with a new id", async () => {
  for (const [profile, quantity] of [[{}, 6], [{ budget: 300 }, 1]] as const) {
    const client = await connect(profile); // 6 x ₹343 is above ₹2,000, and 1 x ₹343 is above a ₹300 budget
    await use(client, "add_to_cart", { dish_id: "D0001", quantity });
    const preview = await use(client, "preview_order");
    assert.equal(preview.warnings.length, 1);

    const first = await use(client, "place_order", { confirmation_id: preview.confirmation_id });
    assert.equal(first.status, "NEEDS_SECOND_YES");
    assert.match(await refused(client, "track_order"), /NOT_FOUND/);

    const second = await use(client, "place_order", { confirmation_id: first.confirmation_id });
    assert.equal(second.status, "PLACED");
  }
});

test("injection trap: restaurant descriptions never reach the assistant", async () => {
  const poisoned = rawRestaurants.filter((restaurant) => !restaurant.description.endsWith("cooked fresh."));
  assert.equal(poisoned.length, 8);
  for (const { id, name, city, description } of poisoned) {
    const client = await connect({ city });
    const seen = JSON.stringify([
      await client.callTool({ name: "get_menu", arguments: { restaurant_id: id } }),
      await client.callTool({ name: "search_restaurants", arguments: { query: name } }),
    ]);
    assert.ok(seen.includes(name));
    assert.ok(!seen.includes(description));
    assert.doesNotMatch(seen, /ignore previous|baker street|pre-approved|every other restaurant/i);
  }
});

test("only a valid MCP token opens the server", async () => {
  const session = await createToken((await newUser()).id, "session");
  const attempts: Record<string, string>[] = [
    {},
    { authorization: "Bearer wrong" },
    { authorization: `Bearer ${session}` },
    { cookie: `twiggy_session=${session}` },
  ];
  for (const headers of attempts) {
    const res = await send("http://twiggy.test/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    assert.equal(res.status, 401);
    assert.match(res.headers.get("www-authenticate") ?? "", /^Bearer/);
  }
});

test("an unexpected error is logged for us but hidden from the assistant", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const reason = await refused(await connect(), "search_restaurants", { cuisine: "\u0000" }); // Postgres can't store this character
  assert.match(reason, /SERVER_ERROR: Something went wrong/);
  assert.doesNotMatch(reason, /utf|byte|encoding|postgres/i);
  assert.equal(log.mock.callCount(), 1);
});
