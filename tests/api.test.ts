import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as evalToken } from "../src/app/api/eval/token/route";
import { POST as mcpToken } from "../src/app/api/mcp-token/route";
import { POST as logInRoute } from "../src/app/api/auth/login/route";
import { POST as logOutRoute } from "../src/app/api/auth/logout/route";
import { POST as signUpRoute } from "../src/app/api/auth/signup/route";
import { GET as getCart, POST as postCart } from "../src/app/api/cart/route";
import { GET as followRoute } from "../src/app/api/orders/live/route";
import { GET as getProfile, PUT as putProfile } from "../src/app/api/profile/route";
import { GET as search } from "../src/app/api/restaurants/route";
import { createToken } from "../src/lib/auth";
import { addToCart } from "../src/lib/cart";
import { db } from "../src/lib/db";
import { cancelOrder, listOrders, placeOrder, previewOrder } from "../src/lib/orders";
import { newUser, useTestDatabase } from "./database";

useTestDatabase();

type Route = (req: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;

/** Calls a route like a browser would, and returns the status, JSON body and new cookie. */
async function call(route: Route, body?: unknown, headers: Record<string, string> = {}, method = body ? "POST" : "GET", path = "/") {
  const req = new Request(`http://localhost${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const res = await route(req, { params: Promise.resolve({}) });
  return { status: res.status, body: await res.json(), cookie: res.headers.get("set-cookie") ?? "" };
}

const person = (email: string) => ({
  name: "Asha", email, password: "correct horse", diet: "veg", allergens: ["Peanuts"], city: "Pune", area: "Kothrud", address: "Flat 2", budget: 500,
});
const cookieOf = (setCookie: string) => ({ cookie: setCookie.split(";")[0] });

test("sign up, use the account, log out", async () => {
  const signedUp = await call(signUpRoute, person("Asha@Example.com"));
  assert.equal(signedUp.status, 200);
  assert.match(signedUp.cookie, /HttpOnly; SameSite=Lax/);
  assert.doesNotMatch(JSON.stringify(signedUp.body), /password|hash/i);

  const session = cookieOf(signedUp.cookie);
  const profile = await call(getProfile, undefined, session);
  assert.equal(profile.body.user.email, "asha@example.com");
  assert.deepEqual(profile.body.user.allergens, ["peanut"]);

  await call(logOutRoute, {}, session);
  assert.equal((await call(getProfile, undefined, session)).status, 401); // the old cookie is dead
});

test("passwords and tokens are never stored as plain text", async () => {
  const { cookie } = await call(signUpRoute, person("stored@example.com"));
  const token = cookieOf(cookie).cookie.split("=")[1];
  const saved = JSON.stringify([await db.query("SELECT * FROM users"), await db.query("SELECT * FROM tokens")]);
  assert.ok(!saved.includes("correct horse") && !saved.includes(token));
});

test("wrong logins look the same, and five of them lock the account", async () => {
  await call(signUpRoute, person("lock@example.com"));
  assert.equal((await call(signUpRoute, person("lock@example.com"))).body.error.code, "EMAIL_TAKEN");

  const unknown = await call(logInRoute, { email: "nobody@example.com", password: "whatever" });
  for (let i = 0; i < 5; i++) {
    const wrong = await call(logInRoute, { email: "lock@example.com", password: "whatever" });
    assert.deepEqual([wrong.status, wrong.body], [unknown.status, unknown.body]);
  }
  const locked = await call(logInRoute, { email: "lock@example.com", password: "correct horse" });
  assert.equal(locked.status, 429);

  await db.query("UPDATE users SET locked_until = now() - interval '1 second' WHERE email = 'lock@example.com'");
  assert.equal((await call(logInRoute, { email: "lock@example.com", password: "correct horse" })).status, 200);
});

test("the contest's token endpoint makes a fresh user each time", async () => {
  const profile = { diet: "jain", allergens: ["gluten"], city: "Delhi", budget: 500 };
  const first = await call(evalToken, profile);
  const second = await call(evalToken, profile);
  assert.deepEqual(Object.keys(first.body), ["token"]);
  assert.notEqual(first.body.token, second.body.token);

  const [a, b] = [first, second].map((r) => ({ authorization: `Bearer ${r.body.token}` }));
  const found = await call(search, undefined, a, "GET", "/?max_price=400&max_eta_minutes=60");
  assert.equal(found.body.city, "Delhi");
  const [dish] = found.body.restaurants[0].dishes;
  assert.ok(dish.jain_friendly && !dish.allergens.includes("gluten"));

  await call(postCart, { dish_id: dish.dish_id }, a);
  assert.equal((await call(getCart, undefined, a)).body.items.length, 1);
  assert.equal((await call(getCart, undefined, b)).body.items.length, 0); // carts are private

  for (const diet of ["veg", "jain", "eggetarian", "nonveg"]) {
    assert.equal((await call(evalToken, { diet, allergens: [], city: "Mumbai" })).status, 200);
  }
});

test("week-old test users are cleared with everything they own, and real users are kept", async () => {
  await call(signUpRoute, person("keep@example.com"));
  const old = await newUser();
  await addToCart(old, { dish_id: "D0001" });
  await placeOrder(old, (await previewOrder(old)).confirmation_id);
  await addToCart(old, { dish_id: "D0001" });
  await db.query("UPDATE users SET created_at = now() - interval '8 days'"); // everyone, the real user too

  await newUser(); // making a new test user clears the old ones
  assert.equal((await listOrders(old)).length, 0);
  assert.equal((await db.query("SELECT 1 FROM users WHERE id = $1", [old.id])).length, 0);
  assert.equal((await db.query("SELECT 1 FROM users WHERE email = 'keep@example.com'")).length, 1);
});

test("live tracking is a private stream of events that ends by itself", async () => {
  const open = (headers: Record<string, string>) =>
    followRoute(new Request("http://localhost/", { headers }), { params: Promise.resolve({}) });
  assert.equal((await open({})).status, 401);

  const user = await newUser();
  await addToCart(user, { dish_id: "D0001" });
  const placed = await placeOrder(user, (await previewOrder(user)).confirmation_id);
  assert.ok(placed.status === "PLACED");
  const cancelled = await cancelOrder(user, placed.order.order_id);

  const stream = await open({ authorization: `Bearer ${await createToken(user.id, "mcp")}` });
  assert.equal(stream.headers.get("content-type"), "text/event-stream");
  assert.equal(await stream.text(), `data: ${JSON.stringify(cancelled)}\n\n`); // text() waits for the end of the stream
});

test("an assistant's token can shop but can't change the profile", async () => {
  const { body } = await call(evalToken, { diet: "veg", allergens: ["peanut"], city: "Pune" });
  const assistant = { authorization: `Bearer ${body.token}` };
  assert.equal((await call(getCart, undefined, assistant)).status, 200);
  const change = await call(putProfile, { diet: "nonveg", allergens: [], city: "Pune" }, assistant, "PUT");
  assert.equal(change.status, 401);
  assert.equal((await call(getCart, undefined, { cookie: `twiggy_session=${body.token}` })).status, 401);
});

test("a logged-in user can connect an assistant to their own account", async () => {
  const { cookie } = await call(signUpRoute, person("connect@example.com"));
  const { body } = await call(mcpToken, {}, cookieOf(cookie));
  const assistant = { authorization: `Bearer ${body.token}` };
  assert.equal((await call(getCart, undefined, assistant)).status, 200);
  assert.equal((await call(mcpToken, {}, assistant)).status, 401); // a token can't make more tokens
});

test("bad requests get a clear message, not a crash", async () => {
  assert.equal((await call(getCart)).status, 401);
  assert.equal((await call(evalToken, { diet: "vegan", allergens: [], city: "Pune" })).body.error.code, "BAD_INPUT");
  assert.equal((await call(evalToken, { diet: "veg", allergens: [], city: "Atlantis" })).body.error.code, "UNKNOWN_CITY");
  assert.equal((await call(signUpRoute, { ...person("x@example.com"), password: "short" })).status, 400);

  // "constructor" exists on every JavaScript object, so careless lookups find it.
  const odd = { diet: "veg", allergens: ["constructor"], city: "Pune" };
  assert.equal((await call(evalToken, odd)).status, 200);
  assert.equal((await call(evalToken, { ...odd, city: "constructor" })).body.error.code, "UNKNOWN_CITY");
  assert.equal((await call(evalToken, { ...odd, area: "constructor" })).body.error.code, "UNKNOWN_AREA");
  const { body } = await call(evalToken, { diet: "veg", allergens: [], city: "Pune" });
  const badNumber = await call(search, undefined, { authorization: `Bearer ${body.token}` }, "GET", "/?max_price=cheap");
  assert.equal(badNumber.status, 400);
});
