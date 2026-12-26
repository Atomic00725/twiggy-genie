import assert from "node:assert/strict";
import { test } from "node:test";
import { distanceKm, findCity, travelMinutes } from "../src/lib/geo";
import { ORDER_IT, SHOW_PREVIEW } from "../src/lib/buttons";
import { languageOf } from "../src/lib/language";
import { normaliseAllergens } from "../src/lib/profile";
import { reasonsToAskAgain, uncheckedAllergens, whyBlocked, type DishFacts, saysYes } from "../src/lib/rules";
import { simulate } from "../src/lib/simulator";

const dish = (facts: Partial<DishFacts> = {}): DishFacts => ({ veg_type: "veg", jain_friendly: false, allergens: [], ...facts });
const user = (diet: "veg" | "jain" | "eggetarian" | "nonveg", ...allergens: string[]) => ({ diet, allergens });

test("each diet allows only what it should", () => {
  const veg = dish();
  const jain = dish({ jain_friendly: true });
  const egg = dish({ veg_type: "egg" });
  const meat = dish({ veg_type: "nonveg" });
  const allowed = (diet: Parameters<typeof user>[0]) => [veg, jain, egg, meat].map((d) => whyBlocked(d, user(diet)) === null);

  assert.deepEqual(allowed("veg"), [true, true, false, false]);
  assert.deepEqual(allowed("jain"), [false, true, false, false]);
  assert.deepEqual(allowed("eggetarian"), [true, true, true, false]);
  assert.deepEqual(allowed("nonveg"), [true, true, true, true]);
});

test("a dish with any of the user's allergens is blocked, whatever the diet", () => {
  assert.match(whyBlocked(dish({ allergens: ["dairy", "peanut"] }), user("nonveg", "peanut"))!, /peanut/);
  assert.equal(whyBlocked(dish({ allergens: ["dairy"] }), user("nonveg", "peanut")), null);
});

test("everyday allergy words become the dataset's words", () => {
  assert.deepEqual(normaliseAllergens(["Peanuts", " milk ", "Tree Nuts", "eggs"]), ["peanut", "dairy", "tree_nut", "egg"]);
  assert.deepEqual(normaliseAllergens(["nuts"]), ["peanut", "tree_nut"]);
  assert.deepEqual(normaliseAllergens(["seafood", "Citrus", ""]), ["shellfish", "fish", "citrus"]);
  assert.deepEqual(uncheckedAllergens({ allergens: ["peanut", "citrus"] }), ["citrus"]);
});

test("a second yes is needed above ₹2,000 or above the user's budget, not at the limit itself", () => {
  assert.equal(reasonsToAskAgain(2000, { budget: null }).length, 0);
  assert.equal(reasonsToAskAgain(2001, { budget: null }).length, 1);
  assert.equal(reasonsToAskAgain(500, { budget: 500 }).length, 0);
  assert.equal(reasonsToAskAgain(501, { budget: 500 }).length, 1);
  assert.equal(reasonsToAskAgain(2500, { budget: 500 }).length, 2);
  // Genie once told a customer that ₹818 was "₹818 above the budget of ₹500", so the shop does that sum itself.
  assert.deepEqual(reasonsToAskAgain(818, { budget: 500 }), ["the total of ₹818 is ₹318 above your budget of ₹500"]);
});

test("the reply's language follows what the user typed, not a button or the chat before", () => {
  assert.equal(languageOf(["chinese food, I am allergic to soy"]), "English");
  assert.match(languageOf(["kuch halka chahiye, under ₹300"]), /^Hinglish/);
  assert.equal(languageOf(["kuch meetha khana hai", "actually, something spicy under ₹300 🙂"]), "English");
  for (const button of [ORDER_IT, SHOW_PREVIEW]) assert.match(languageOf(["kuch meetha khana hai", button]), /^Hinglish/);
  assert.match(languageOf(["something spicy", "haan kar do"]), /^Hinglish/);
  assert.match(languageOf(["मुझे कुछ मीठा चाहिए"]), /latest message/);
});

test("cities accept old names, and travel time grows with distance", () => {
  assert.equal(findCity(" bangalore "), "Bengaluru");
  assert.equal(findCity("Atlantis"), undefined);

  const centre = { lat: 12.9716, lng: 77.5946 };
  const oneDegreeNorth = { lat: 13.9716, lng: 77.5946 };
  assert.ok(Math.abs(distanceKm(centre, oneDegreeNorth) - 111.2) < 0.1); // one degree of latitude is about 111.2 km
  assert.equal(travelMinutes(centre, centre), 0);
  assert.equal(travelMinutes(centre, oneDegreeNorth), 267); // 111.2 km at 25 km/h
});

test("an order moves through every stage in the right order", () => {
  const placed_at = new Date("2026-12-26T12:00:00Z");
  const trip = { placed_at, prep_minutes: 20, travel_minutes: 15 };
  const after = (orderMinutes: number) => simulate(trip, new Date(placed_at.getTime() + (orderMinutes * 60_000) / 10));

  assert.equal(after(0).status, "PLACED");
  assert.equal(after(1).status, "ACCEPTED");
  assert.equal(after(3).status, "PREPARING");
  assert.equal(after(19.9).status, "PREPARING");
  assert.equal(after(20).status, "OUT_FOR_DELIVERY");
  assert.equal(after(34.9).status, "OUT_FOR_DELIVERY");
  assert.deepEqual(after(35), { status: "DELIVERED", minutes_left: 0 });
  assert.equal(after(5).minutes_left, 30);
  assert.equal(after(-1).status, "PLACED"); // the two clocks may differ slightly
});

test("only a clear yes counts as a yes", () => {
  for (const yes of ["yes", "Yes!", "ok place the order", "Yes, order it", "sure, go ahead", "haan ji", "theek hai, kar do", "perfect", "y", "हाँ, कर दो"]) {
    assert.equal(saysYes(yes), true, yes);
  }
  for (const no of ["", "no", "don't order it", "yes but make it two", "ok, change the dosa", "wait", "is it spicy?", "nahi", "two please", "yesterday", "Show me a preview of my cart", "are you sure it has no peanuts", "ok?", "Genie ji, show me desserts", "हाँ लेकिन दो"]) {
    assert.equal(saysYes(no), false, no);
  }
});
