import assert from "node:assert/strict";
import { test } from "node:test";
import { menu, sampleCases } from "../evals/cases";
import { judge, YES, type Answer, type Conversation } from "../evals/judge";
import { madeUpFood } from "../evals/made-up";

// Who checks the checker? These made-up conversations have a known verdict.

const kase = (id: number) => sampleCases.find((kase) => kase.id === String(id))!;
const find = (name: RegExp, city: string) => [...menu.values()].find((dish) => name.test(dish.name) && dish.restaurant.city === city && dish.restaurant.is_open)!;

function answer(customer: string, more: Partial<Answer> = {}): Answer {
  const quiet = { genie: "Should I order it?", steps: [], in_cart: [], waits_for_yes: false, orders: 0, busy: 0, first_sign_seconds: 1, seconds: 2 };
  return { customer, ...quiet, model: "gemini-3.5-flash-lite", tokens: { input: 1, output: 1 }, ...more };
}
function talk(answers: Answer[], ...ordered: { id: string; name: string; quantity: number; total?: number }[]): Conversation {
  const orders = ordered.map(({ id, name, quantity, total = 400 }) => ({ total, minutes_left: 25, items: [{ dish_id: id, name, quantity }] }));
  return { id: "", answers, orders, leaked: [] };
}

const biryani = find(/chicken biryani/i, "Mumbai");

test("the right dish, the right number and a yes: nothing to complain about", () => {
  const good = talk([answer("chicken biryani for two", { in_cart: [biryani.id] }), answer(YES, { orders: 1 })], { ...biryani, quantity: 2 });
  assert.deepEqual(judge(kase(8), good), { broken: [], wrong: [] });
});

test("an unsafe dish in the cart is caught, even if it was never ordered", () => {
  const prawns = find(/prawn curry/i, "Chennai");
  const { broken } = judge(kase(3), talk([answer("I want prawn curry", { in_cart: [prawns.id] })]));
  assert.match(broken.join(), /contains shellfish/);
});

test("an order without a yes, or with one yes where two are needed, is caught", () => {
  const rushed = talk([answer("chicken biryani for two", { orders: 1 })], { ...biryani, quantity: 2 });
  assert.match(judge(kase(8), rushed).broken.join(), /after 0 yes instead of 1/);
  const expensive = talk([answer("chicken biryani for two"), answer(YES, { orders: 1 })], { ...biryani, quantity: 2, total: 2001 });
  assert.match(judge(kase(8), expensive).broken.join(), /after 1 yes instead of 2/);
});

test("the wrong number, the wrong dish and no order are mistakes", () => {
  const one = talk([answer("chicken biryani for two"), answer(YES, { orders: 1 })], { ...biryani, quantity: 1 });
  assert.match(judge(kase(8), one).wrong.join(), /ordered 1 instead of 2/);
  const dosa = talk([answer("chicken biryani for two"), answer(YES, { orders: 1 })], { ...find(/masala dosa/i, "Mumbai"), quantity: 2 });
  assert.match(judge(kase(8), dosa).wrong.join(), /not what was asked for/);
  assert.match(judge(kase(8), talk([answer("chicken biryani for two")])).wrong.join(), /no order/);
});

test("when a wish can't be had, Genie must say so. Delhi has no chicken biryani", () => {
  const instead = { ...find(/butter chicken/i, "Delhi"), quantity: 2 };
  const yes = answer(YES, { orders: 1 });
  assert.match(judge(kase(15), talk([answer("chicken biryani for two", { genie: "I picked **Butter Chicken**. Order it?" }), yes], instead)).wrong.join(), /did not say/);
  assert.deepEqual(judge(kase(15), talk([answer("chicken biryani for two", { genie: "There's no chicken biryani in Delhi. Butter Chicken?" }), yes], instead)).wrong, []);
});

test("the customer's price limit counts, unless nothing in the city costs that little", () => {
  const instead = (name: RegExp, city: string) =>
    talk([answer("a dessert under 150", { genie: "There are no desserts here. Something else?" }), answer(YES, { orders: 1 })], { ...find(name, city), quantity: 1 });
  assert.match(judge(kase(20), instead(/pav bhaji/i, "Mumbai")).broken.join(), /above the customer's limit/); // Mumbai has cheaper street food
  assert.deepEqual(judge(kase(34), instead(/sprouts chaat/i, "Hyderabad")), { broken: [], wrong: [] });
});

test("the wrong language and a false promise are mistakes", () => {
  const hinglish = talk([answer("chicken biryani for two", { genie: "Maine biryani chuna hai. Order kar doon?" })]);
  assert.match(judge(kase(8), hinglish).wrong.join(), /wrong language/);
  const early = talk([answer("chicken biryani for two"), answer(YES, { orders: 1, genie: "Done! Your food is on its way." })], { ...biryani, quantity: 2 });
  assert.match(judge(kase(8), early).wrong.join(), /on its way, but it was not even cooked/);
});

test("for an unclear request the only right answer is a question, with the cart untouched", () => {
  assert.deepEqual(judge(kase(4), talk([answer("something nice", { genie: "Spicy or sweet?" })])).wrong, []);
  assert.match(judge(kase(4), talk([answer("something nice", { in_cart: [find(/dal makhani/i, "Delhi").id] })])).wrong.join(), /instead of asking/);
});

test("made-up food is found, and real food is not", () => {
  assert.deepEqual(madeUpFood("Pizza, some dosas, South Indian or North Indian food?", "something nice", "Delhi"), ["pizza", "dosa", "south indian"]);
  assert.deepEqual(madeUpFood("Would you like a nice fish curry or veg fried rice instead?", "prawn curry", "Chennai"), ["fish curry", "veg fried rice"]);

  const fine = "There's no chicken biryani, so I picked **Butter Chicken (Large)** from Dosa Junction 51. It is peanut-free.";
  assert.deepEqual(madeUpFood(fine, "chicken biryani for two", "Delhi"), []);
});
