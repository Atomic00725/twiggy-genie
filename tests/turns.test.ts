import assert from "node:assert/strict";
import { test } from "node:test";
import { cardOf, describeStep, orderIn, toTurns, waitsForYes } from "../src/components/turns";
import { asSpoken } from "../src/components/voice";
import type { Cart } from "../src/lib/cart";
import type { ChatEvent } from "../src/lib/chat";

const cart = { total: 343, problems: [] as string[] } as Cart;
const preview: ChatEvent[] = [
  { type: "user", text: "Something spicy" },
  { type: "text", text: "Let me look." },
  { type: "tool_start", id: "a", name: "preview_order", input: {} },
  { type: "tool_end", id: "a", result: { total: 343 } },
  { type: "text", text: "Shall I order it?" },
];

test("events become one turn, with each tool call next to its result", () => {
  const [turn, ...more] = toTurns(preview);
  assert.equal(more.length, 0);
  assert.equal(turn.question, "Something spicy");
  assert.equal(turn.text, "Let me look.\nShall I order it?");
  assert.deepEqual(turn.steps, [{ id: "a", name: "preview_order", input: {}, result: { total: 343 }, error: undefined }]);
  assert.equal(describeStep(turn.steps[0]), "Made a preview for ₹343");
});

test("a refused tool call says why, without the code", () => {
  const step = { id: "b", name: "add_to_cart", input: {}, error: "NOT_SAFE: Pad Thai can't be added: it contains peanut. Pick another." };
  assert.equal(describeStep(step), "Stopped: Pad Thai can't be added: it contains peanut");
});

test("the yes button is only there while the preview still matches the cart", () => {
  const card = cardOf(toTurns(preview)[0]);
  assert.equal(waitsForYes(card, cart), true);
  assert.equal(waitsForYes(card, { ...cart, total: 686 }), false, "the cart changed");
  assert.equal(waitsForYes(card, { ...cart, problems: ["Paneer can't be ordered: it contains dairy."] }), false, "the user added an allergy");
  assert.equal(waitsForYes({ id: "c", name: "place_order", input: {}, result: { status: "PLACED", total: 343 } }, cart), false, "already ordered");
  assert.equal(waitsForYes(undefined, cart), false, "no card at all");
});

test("the live card finds the order in the answer of every tool that has one", () => {
  const order = { order_id: "ORD-1", status: "PLACED" };
  assert.equal(orderIn({ status: "PLACED", order }), order); // place_order
  assert.equal(orderIn(order), order); // track_order and cancel_order
  assert.equal(orderIn({ status: "NEEDS_SECOND_YES", total: 2500 }), undefined);
  assert.equal(orderIn({ confirmation_id: "conf_1", total: 343 }), undefined); // a preview is not an order
  assert.equal(orderIn(undefined), undefined); // a refused tool call
});

test("Genie says prices as rupees, and doesn't read out the stars", () => {
  assert.equal(asSpoken("**Paneer Roll** for ₹2,280. Shall I order it?"), "Paneer Roll for 2,280 rupees. Shall I order it?");
});
