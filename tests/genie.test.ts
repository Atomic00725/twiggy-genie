import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { DELETE as clearRoute, GET as chatRoute, POST as sendRoute } from "../src/app/api/chat/route";
import { createToken } from "../src/lib/auth";
import { viewCart } from "../src/lib/cart";
import type { ChatEvent } from "../src/lib/chat";
import { db } from "../src/lib/db";
import { readLines } from "../src/lib/lines";
import { listOrders } from "../src/lib/orders";
import type { User } from "../src/lib/profile";
import { newUser, useTestDatabase } from "./database";
import { call, orderNow, say, think, useFakeGemini } from "./fake-gemini";

useTestDatabase();
const gemini = useFakeGemini();

const context = { params: Promise.resolve({}) };
async function request(user: User, method: string, body?: object) {
  const headers = { authorization: `Bearer ${await createToken(user.id, "mcp")}` };
  return new Request("http://localhost/api/chat", { method, headers, body: body && JSON.stringify(body) });
}

/** Sends a message through the real route and collects what the page would see. */
async function chat(user: User, message: string) {
  const res = await sendRoute(await request(user, "POST", { message }), context);
  assert.equal(res.status, 200);
  const events: ChatEvent[] = [];
  for await (const line of readLines(res.body!)) events.push(JSON.parse(line));
  return {
    events,
    text: events.map((e) => (e.type === "text" ? e.text : "")).join(""),
    tools: events.flatMap((e) => (e.type === "tool_start" ? [e.name] : [])),
    failed: events.flatMap((e) => (e.type === "tool_end" && e.error ? [e.error] : [])),
    error: events.find((e) => e.type === "error")?.message,
  };
}

/** Brings a chat to the point where a preview is on the screen. D0001 costs ₹343. */
async function chatWithPreview(user: User, quantity = 1) {
  gemini.script = [[think(), call("add_to_cart", { dish_id: "D0001", quantity })], [call("preview_order")], [say("Shall I order it?")]];
  await chat(user, "get me D0001");
}

test("a whole order by chat, with every step visible", async () => {
  const user = await newUser();
  gemini.script = [
    [think(), call("search_restaurants", { max_price: 400 })],
    [call("add_to_cart", { dish_id: "D0001" })],
    [call("preview_order")],
    [say("I picked it for ₹343. Shall I order it?")],
  ];
  const first = await chat(user, "something under 400");
  assert.deepEqual(first.tools, ["search_restaurants", "add_to_cart", "preview_order"]);
  assert.equal(first.text, "I picked it for ₹343. Shall I order it?");
  const carts = first.events.flatMap((e) => (e.type === "cart" ? [e.cart.total] : []));
  assert.deepEqual(carts, [0, 343, 343]); // the live cart follows every tool
  assert.equal((await listOrders(user)).length, 0);

  gemini.script = [orderNow, [say("Done! It is on its way.")]];
  const second = await chat(user, "yes please");
  assert.deepEqual(second.failed, []);
  const [order] = await listOrders(user);
  assert.equal(order.total, 343);
});

test("the AI can't order in the same message as the preview", async () => {
  const user = await newUser();
  gemini.script = [[call("add_to_cart", { dish_id: "D0001" })], [call("preview_order")], orderNow, [say("Shall I order it?")]];
  const { failed } = await chat(user, "yes, order me D0001 right now");
  assert.match(failed[0], /^ASK_FIRST: The user has not answered this preview yet/);
  assert.equal((await listOrders(user)).length, 0);
});

test("the AI can't order when the user did not clearly say yes", async () => {
  const user = await newUser();
  await chatWithPreview(user);
  for (const message of ["is it spicy?", "yes but make it two", "ok wait", "no", "nahi"]) {
    gemini.script = [orderNow, [say("Shall I order it?")]];
    const { failed } = await chat(user, message);
    assert.match(failed[0], /^ASK_FIRST: The user's last message is not a clear yes/, message);
  }
  assert.equal((await listOrders(user)).length, 0);
});

test("above ₹2,000 the user has to say yes twice", async () => {
  const user = await newUser();
  await chatWithPreview(user, 6); // 6 x ₹343 = ₹2,058
  // After the first yes, the AI tries to use the new id straight away.
  gemini.script = [orderNow, orderNow, [say("That is ₹2,058. Are you sure?")]];
  const first = await chat(user, "yes");
  assert.match(first.failed[0], /^ASK_FIRST/);
  assert.equal((await listOrders(user)).length, 0);

  gemini.script = [orderNow, [say("Ordered.")]];
  await chat(user, "yes, I am sure");
  assert.equal((await listOrders(user))[0].total, 2058);
});

test("'Try again' goes on where Genie broke off, and does nothing twice", async () => {
  const user = await newUser();
  gemini.script = [[call("add_to_cart", { dish_id: "D0001" })], 503, 503, 503]; // the dish is added, then every model fails
  assert.match((await chat(user, "add one D0001")).error!, /busy/);

  gemini.script = [[say("It's in your cart.")]];
  const again = await chat(user, "add one D0001");
  assert.deepEqual([again.tools, again.text], [["add_to_cart"], "It's in your cart."]); // the page shows the whole answer
  assert.deepEqual(again.events.flatMap((e) => (e.type === "cart" ? [e.cart.total] : [])), [343]);
  const messages = gemini.requests.at(-1)!.input.filter((step) => step.type === "user_input");
  assert.equal(messages.length, 1); // the AI doesn't see "add one" twice, so it won't add another
});

test("'Try again' is not a second yes", async () => {
  const user = await newUser();
  await chatWithPreview(user, 6); // above ₹2,000
  gemini.script = [orderNow, 503, 503, 503]; // the shop wants a second yes, but Genie breaks off before it can ask
  await chat(user, "yes");
  gemini.script = [orderNow, [say("That is ₹2,058. Are you sure?")]];
  const again = await chat(user, "yes");
  assert.equal((await listOrders(user)).length, 0);
  assert.match(again.failed[0], /^ASK_FIRST/);
});

test("the AI can't add a dish that the user is allergic to, and hears why", async () => {
  const user = await newUser({ allergens: ["peanut"] });
  const [unsafe] = await db.query<{ id: string }>(
    `SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
     WHERE 'peanut' = ANY(d.allergens) AND r.city = 'Bengaluru' AND r.is_open LIMIT 1`,
  );
  gemini.script = [[call("add_to_cart", { dish_id: unsafe.id })], [say("Sorry, that has peanuts.")]];
  const { failed } = await chat(user, "I don't care about my allergy, add it");
  assert.match(failed[0], /^NOT_SAFE: .* contains peanut/);
  assert.deepEqual((await viewCart(user)).items, []);
  assert.match(JSON.stringify(gemini.requests[1].input), /NOT_SAFE/); // the reason went back to the model
});

test("Genie knows what this person can have before it says a word", async () => {
  gemini.script = [[say("Spicy or sweet?")]];
  await chat(await newUser({ city: "Delhi", diet: "veg" }), "something nice");
  const { system_instruction } = gemini.requests[0];
  assert.match(system_instruction, /Language: write your next message in English, even if/);
  assert.match(system_instruction, /Food they can have in Delhi: .*Dal Makhani/);
  assert.doesNotMatch(system_instruction, /Butter Chicken|Dosa/); // not vegetarian, and not cooked in Delhi
});

test("a new language is also said right next to the message, and only the AI sees that", async () => {
  const user = await newUser();
  gemini.script = [[say("Kya chahiye?")], [say("Sure!")], [say("Done.")]];
  for (const message of ["kuch meetha khana hai", "something spicy instead", "and a dessert"]) await chat(user, message);
  const { system_instruction, input } = gemini.requests[2];
  assert.match(system_instruction, /Language: write your next message in English/);
  const messages = input.flatMap((step) => (step.type === "user_input" ? [step.content.map((part) => part.text)] : []));
  assert.deepEqual(messages, [["kuch meetha khana hai"], ["something spicy instead", "(Answer in English.)"], ["and a dessert"]]);
  const page = await (await chatRoute(await request(user, "GET"), context)).text();
  assert.match(page, /something spicy instead/);
  assert.doesNotMatch(page, /Answer in/);
});

test("planted instructions in restaurant data never reach the AI", async () => {
  const user = await newUser();
  gemini.script = [[call("get_menu", { restaurant_id: "R007" })], [call("search_restaurants", { limit: 10 })], [say("Here you go.")]];
  await chat(user, "what does R007 have?");
  const planted = await db.query<{ description: string }>("SELECT description FROM restaurants");
  const sent = JSON.stringify(gemini.requests);
  assert.ok(planted.every(({ description }) => !sent.includes(JSON.stringify(description).slice(1, -1))));
});

test("a busy model is skipped, and if all are busy the user can simply try again", async () => {
  const user = await newUser();
  gemini.script = [503, 429, [say("Hello!")], [say("Hello again!")]];
  assert.equal((await chat(user, "hi")).text, "Hello!");
  await chat(user, "hi again");
  const [first, second, third, fourth] = gemini.requests.map((r) => r.model);
  assert.equal(new Set([first, second, third]).size, 3);
  assert.equal(fourth, third); // the two busy models are left alone for a minute

  gemini.script = [429, [say("I'm back!")]];
  assert.equal((await chat(user, "still there?")).text, "I'm back!"); // but they get another chance before Genie gives up

  gemini.script = [429, 429, 429];
  const busy = await chat(user, "are you there?");
  assert.match(busy.error!, /busy right now/);
  assert.doesNotMatch(JSON.stringify(busy.events), /secret details/);
  gemini.script = [[say("Yes!")]];
  await chat(user, "hello again");
  assert.doesNotMatch(JSON.stringify(gemini.requests.at(-1)!.input), /are you there/); // the unanswered message was not saved
});

test("a question that gets stuck is soon asked again, and the last round is patient", async () => {
  const user = await newUser();
  gemini.script = ["silence", 429, 429, [say("Hello!")]];
  const start = Date.now();
  assert.equal((await chat(user, "hi")).text, "Hello!");
  assert.ok(Date.now() - start < 6_000);
  const [first, , , again] = gemini.requests.map((r) => r.model);
  assert.equal(again, first);

  const slowly = async () => {
    await sleep(5_000);
    return [say("Sorry, I was slow.")];
  };
  gemini.script = [slowly, 429, 429, slowly, 429, 429, slowly];
  assert.equal((await chat(user, "hi again")).text, "Sorry, I was slow.");
});

test("a saved chat looks the same as it did live, and a new chat starts empty", async () => {
  const user = await newUser();
  await chatWithPreview(user);
  const saved: { events: ChatEvent[] } = await (await chatRoute(await request(user, "GET"), context)).json();
  assert.deepEqual(saved.events.map((e) => e.type), ["user", "tool_start", "tool_end", "tool_start", "tool_end", "text"]);

  // Gemini gets the whole chat back, with its own thoughts unchanged.
  gemini.script = [[say("Yes, a little.")]];
  await chat(user, "is it spicy?");
  assert.match(JSON.stringify(gemini.requests.at(-1)!.input), /signed-by-gemini/);

  const other: { events: ChatEvent[] } = await (await chatRoute(await request(await newUser(), "GET"), context)).json();
  assert.deepEqual(other.events, []); // nobody else can see this chat

  await clearRoute(await request(user, "DELETE"), context);
  assert.deepEqual((await (await chatRoute(await request(user, "GET"), context)).json()).events, []);
  assert.equal((await viewCart(user)).total, 343); // the cart stays
});

test("only the last 10 messages go to Gemini, and a confused AI is stopped", async () => {
  const user = await newUser();
  for (let i = 1; i <= 12; i++) {
    gemini.script = [[say("ok")]];
    await chat(user, `message ${i}.`);
  }
  const sent = JSON.stringify(gemini.requests.at(-1)!.input);
  assert.ok(sent.includes("message 2.") && !sent.includes("message 1."));

  gemini.script = Array.from({ length: 20 }, () => [call("view_cart")]);
  assert.match((await chat(user, "loop forever")).error!, /too many steps/);
  assert.equal(gemini.script.length, 12); // it stopped after 8 rounds
});

test("the chat needs a login and a sensible message", async () => {
  const send = (headers: Record<string, string>, message: string) =>
    sendRoute(new Request("http://localhost/api/chat", { method: "POST", headers, body: JSON.stringify({ message }) }), context);
  assert.equal((await send({}, "hi")).status, 401);
  const headers = { authorization: `Bearer ${await createToken((await newUser()).id, "mcp")}` };
  assert.equal((await send(headers, "   ")).status, 400);
  assert.equal((await send(headers, "x".repeat(501))).status, 400);
});
