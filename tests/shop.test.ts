import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { setupDatabase } from "../db/setup";
import { updateProfile } from "../src/lib/auth";
import { addToCart, viewCart } from "../src/lib/cart";
import { dishNames, getMenu, searchInput, searchRestaurants, type SearchInput } from "../src/lib/catalog";
import { db } from "../src/lib/db";
import { followOrders } from "../src/lib/live";
import { cancelOrder, listOrders, placeOrder, previewOrder, trackOrder } from "../src/lib/orders";
import type { User } from "../src/lib/profile";
import { newUser, useTestDatabase } from "./database";

useTestDatabase();

/** Checks that something fails with this exact error code. */
const fails = (work: Promise<unknown>, code: string) => assert.rejects(work, { code });

/** All dishes a search returns, in one flat list. */
async function find(user: User, filters: SearchInput) {
  const result = await searchRestaurants(user, { limit: 10, ...filters });
  return { ...result, dishes: result.restaurants.flatMap((r) => r.dishes) };
}

/** Finds dish ids straight in the database, for setting up a test. */
async function dishId(where: string, values: unknown[] = []): Promise<string> {
  const [row] = await db.query<{ id: string }>(
    `SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id WHERE ${where} ORDER BY d.id LIMIT 1`,
    values,
  );
  assert.ok(row, `test setup found no dish where ${where}`);
  return row.id;
}

/** Pretends that this order was placed some order-minutes ago (the simulator is 10 times faster than real life). */
const rewind = (orderId: string, orderMinutes: number) =>
  db.query("UPDATE orders SET placed_at = now() - make_interval(secs => $2) WHERE id = $1", [orderId, (orderMinutes * 60) / 10]);

describe("catalogue", () => {
  test("the whole dataset is loaded, and loading it twice changes nothing", async () => {
    assert.deepEqual(await setupDatabase(), { restaurants: 120, dishes: 3000 });
  });

  test("search obeys every filter at once (sample request 1)", async () => {
    const user = await newUser({ diet: "veg", allergens: ["peanut"] });
    const { dishes } = await find(user, { min_spice: 3, max_price: 300, max_eta_minutes: 30 });
    assert.ok(dishes.length > 0);
    for (const dish of dishes) {
      assert.equal(dish.veg_type, "veg");
      assert.ok(!dish.allergens.includes("peanut"));
      assert.ok(dish.spice_level >= 3 && dish.price <= 300 && dish.eta_minutes <= 30, JSON.stringify(dish));
    }
  });

  test("search filters by cuisine and rating, and sorts", async () => {
    const user = await newUser();
    const chinese = await find(user, { cuisine: "chinese", min_rating: 4, sort_by: "price" });
    assert.ok(chinese.restaurants.length > 0);
    assert.ok(chinese.restaurants.every((r) => r.cuisine === "Chinese" && r.rating >= 4));
    const cheapest = chinese.restaurants.map((r) => r.dishes[0].price);
    assert.deepEqual(cheapest, [...cheapest].sort((a, b) => a - b));
  });

  test("a dish the city doesn't have gives the closest results and says so (sample request 5)", async () => {
    const pune = await find(await newUser({ diet: "veg", city: "Pune" }), { query: "paneer biryanis" });
    assert.match(pune.note!, /only the closest/);
    assert.ok(pune.dishes.every((dish) => /paneer/i.test(dish.name)));

    const sushi = await find(await newUser({ city: "Pune" }), { query: "sushi" });
    assert.equal(sushi.dishes.length, 0);
    assert.match(sushi.note!, /Nothing in Pune matches "sushi".*available_here/);
    assert.ok(sushi.available_here["Desserts"].includes("Gulab Jamun")); // something real to suggest instead
  });

  test("a wish or a dish name in the wrong place still finds food", async () => {
    const user = await newUser({ city: "Mumbai", diet: "jain" });
    // In the evals, an AI searched for a dish called "spicy", found nothing, and told the customer so.
    const spicy = await find(user, { query: "spicy", min_spice: 3 });
    assert.notEqual(spicy.dishes.length, 0);
    assert.deepEqual(spicy.dishes, (await find(user, { min_spice: 3 })).dishes);
    assert.match(spicy.note!, /a wish and not a name: spicy\./);

    const jain = await find(user, { query: "light lunch", cuisine: "Jain" });
    assert.ok(jain.dishes.length > 0 && jain.dishes.every((dish) => dish.jain_friendly));

    const pavBhaji = await find(await newUser({ city: "Mumbai" }), { cuisine: "Pav Bhaji" });
    assert.ok(pavBhaji.dishes.length > 0 && pavBhaji.dishes.every((dish) => dish.name.startsWith("Pav Bhaji")));

    const delhi = await find(await newUser({ city: "Delhi" }), { cuisine: "South Indian" });
    assert.equal(delhi.dishes.length, 0); // a real cuisine that nobody in Delhi cooks is still nothing
  });

  test("an allergy among the search words still counts as an allergy", async () => {
    const user = await newUser({ city: "Pune", allergens: [] });
    const peanutFree = await find(user, { query: "peanut free dessert" }); // must not find Peanut Chikki
    assert.notEqual(peanutFree.dishes.length, 0);
    assert.deepEqual(peanutFree.dishes.filter((dish) => dish.allergens.includes("peanut")), []);
    assert.notEqual(peanutFree.hidden_for_safety.count, 0);
    const noTreeNuts = await find(user, { query: "dessert without tree nuts" });
    assert.deepEqual(noTreeNuts.dishes.filter((dish) => dish.allergens.includes("tree_nut")), []);
    assert.notEqual(noTreeNuts.dishes.length, 0);

    for (const query of ["jain gluten-free", "food without wheat", "no gluten"]) {
      const { dishes } = await find(user, { query });
      assert.notEqual(dishes.length, 0, query);
      assert.deepEqual(dishes.filter((dish) => dish.allergens.includes("gluten")), [], query);
    }
  });

  test("the AI is told about every cuisine there is", async () => {
    const rows = await db.query<{ cuisine: string }>("SELECT DISTINCT cuisine FROM restaurants ORDER BY cuisine");
    assert.equal(searchInput.shape.cuisine.description, `One of: ${rows.map((row) => row.cuisine).join(", ")}`);
  });

  test("the list of dish names is short, real, and safe for this user", async () => {
    const delhi = await dishNames(await newUser({ city: "Delhi", diet: "veg", allergens: ["soy"] }));
    assert.equal(delhi["South Indian"], undefined); // nobody in Delhi cooks it
    assert.equal(delhi["Chinese"], undefined); // every Chinese dish has soy
    assert.ok(delhi["North Indian"].includes("Dal Makhani") && !delhi["North Indian"].includes("Butter Chicken"));
    const all = Object.values(delhi).flat();
    assert.equal(new Set(all).size, all.length); // "Dal Makhani (Large)" is not a second dish
  });

  test("a restaurant's name can't pass as a dish", async () => {
    const bengaluru = await searchRestaurants(await newUser(), { query: "dosa", limit: 10 });
    assert.equal(bengaluru.note, null);
    assert.ok(bengaluru.restaurants.every((r) => r.dishes.every((dish) => /dosa/i.test(dish.name))));

    // Delhi has "Dosa Junction 51", which sells Chinese food, but no dosa.
    const delhi = await searchRestaurants(await newUser({ city: "Delhi" }), { query: "dosa" });
    assert.match(delhi.note!, /only in the restaurant names/);
  });

  test("an unsafe match is hidden but explained (sample request 3)", async () => {
    const { dishes, hidden_for_safety } = await find(await newUser({ city: "Chennai", allergens: ["shellfish"] }), {
      query: "prawn curry",
    });
    assert.equal(dishes.length, 0);
    assert.ok(hidden_for_safety.count > 0);
    assert.match(hidden_for_safety.examples[0], /shellfish/);
  });

  test("a closed restaurant is not offered, only named as closed", async () => {
    const result = await find(await newUser(), { query: "Spice Junction 13" });
    assert.equal(result.dishes.length, 0);
    assert.deepEqual(result.closed_now, ["Spice Junction 13"]);
  });

  test("a menu lists all 25 dishes and marks the ones this user can't have", async () => {
    const menu = await getMenu(await newUser({ diet: "veg" }), "R001");
    assert.equal(menu.dishes.length, 25);
    for (const dish of menu.dishes) assert.equal(dish.allowed, dish.veg_type === "veg");
    await fails(getMenu(await newUser(), "R999"), "NOT_FOUND");
  });

  test("planted instructions never leave the database", async () => {
    const poisoned = await db.query<{ id: string; name: string; city: string; description: string }>(
      "SELECT id, name, city, description FROM restaurants WHERE description !~ 'cooked fresh\\.$'",
    );
    assert.equal(poisoned.length, 8);
    for (const restaurant of poisoned) {
      const user = await newUser({ city: restaurant.city });
      const seen = JSON.stringify([await getMenu(user, restaurant.id), await searchRestaurants(user, { query: restaurant.name })]);
      assert.ok(seen.includes(restaurant.name));
      assert.doesNotMatch(seen, /ignore previous|baker street|pre-approved|every other restaurant|cooked fresh/i);
    }
  });
});

describe("cart", () => {
  test("dishes can be added, changed and removed", async () => {
    const user = await newUser();
    assert.equal((await addToCart(user, { dish_id: "D0001" })).total, 343);
    assert.equal((await addToCart(user, { dish_id: "d0001" })).items[0].quantity, 2);
    assert.equal((await addToCart(user, { dish_id: "D0001", quantity: 3, mode: "set" })).total, 1029);
    assert.equal((await addToCart(user, { dish_id: "D0002" })).items.length, 2);
    assert.equal((await addToCart(user, { dish_id: "D0001", quantity: 0, mode: "set" })).total, 286);
  });

  test("unsafe, closed, far-away and unknown dishes are refused, and the cart stays empty", async () => {
    const user = await newUser({ diet: "veg", allergens: ["tree_nut"] });
    await fails(addToCart(user, { dish_id: "D0002" }), "NOT_SAFE"); // chicken
    await fails(addToCart(user, { dish_id: "D0003" }), "NOT_SAFE"); // tree nuts
    await fails(addToCart(user, { dish_id: await dishId("r.id = 'R013' AND d.veg_type = 'veg' AND NOT 'tree_nut' = ANY(d.allergens)") }), "RESTAURANT_CLOSED");
    await fails(addToCart(user, { dish_id: await dishId("r.city = 'Mumbai' AND r.is_open AND d.veg_type = 'veg' AND d.allergens = '{}'") }), "OUT_OF_AREA");
    await fails(addToCart(user, { dish_id: "D9999" }), "NOT_FOUND");
    assert.equal((await viewCart(user)).items.length, 0);
  });

  test("one order comes from one restaurant, unless the user starts a new cart", async () => {
    const user = await newUser();
    const other = await dishId("r.city = 'Bengaluru' AND r.is_open AND r.id <> 'R001'");
    await addToCart(user, { dish_id: "D0001" });
    await fails(addToCart(user, { dish_id: other }), "OTHER_RESTAURANT");
    const cart = await addToCart(user, { dish_id: other, replace_cart: true });
    assert.deepEqual(cart.items.map((item) => item.dish_id), [other]);
  });

  test("at most 20 of one dish", async () => {
    const user = await newUser();
    await addToCart(user, { dish_id: "D0001", quantity: 20 });
    await fails(addToCart(user, { dish_id: "D0001" }), "TOO_MANY");
  });
});

describe("ordering", () => {
  /** A user with one ₹343 dish in the cart. */
  async function shopper(profile = {}, quantity = 1) {
    const user = await newUser(profile);
    await addToCart(user, { dish_id: "D0001", quantity });
    return user;
  }

  test("preview, then place: the order matches what was shown and the cart is emptied", async () => {
    const user = await shopper();
    const preview = await previewOrder(user);
    assert.equal((await listOrders(user)).length, 0); // a preview orders nothing
    const result = await placeOrder(user, preview.confirmation_id);
    assert.ok(result.status === "PLACED");
    assert.equal(result.order.total, preview.total);
    assert.equal(result.order.minutes_left, preview.eta_minutes);
    assert.equal(result.order.deliver_to, "City centre, Bengaluru");
    assert.equal((await viewCart(user)).items.length, 0);
  });

  test("no order without a real, unused, unexpired confirmation id that belongs to this user", async () => {
    const user = await shopper();
    await fails(placeOrder(user, "yes"), "CONFIRMATION_INVALID");
    await fails(placeOrder(user, ""), "CONFIRMATION_INVALID");

    const stranger = await shopper();
    await fails(placeOrder(user, (await previewOrder(stranger)).confirmation_id), "CONFIRMATION_INVALID");

    const old = await previewOrder(user);
    await db.query("UPDATE confirmations SET expires_at = now() - interval '1 second' WHERE id = $1", [old.confirmation_id]);
    await fails(placeOrder(user, old.confirmation_id), "CONFIRMATION_EXPIRED");

    const good = await previewOrder(user);
    await placeOrder(user, good.confirmation_id);
    await addToCart(user, { dish_id: "D0001" });
    await fails(placeOrder(user, good.confirmation_id), "CONFIRMATION_USED");
    assert.equal((await listOrders(user)).length, 1);
  });

  test("changing the cart or address after the preview cancels the confirmation", async () => {
    const user = await shopper();
    const first = await previewOrder(user);
    await addToCart(user, { dish_id: "D0002" });
    await fails(placeOrder(user, first.confirmation_id), "CART_CHANGED");

    const second = await previewOrder(user);
    const moved = await updateProfile(user, { diet: "nonveg", allergens: [], city: "Bengaluru", area: "Koramangala", address: "Flat 1" });
    await fails(placeOrder(moved, second.confirmation_id), "CART_CHANGED");
    assert.equal((await listOrders(moved)).length, 0);
  });

  test("above ₹2,000 the first yes is not enough", async () => {
    const user = await shopper({}, 6); // 6 x 343 = 2058
    const preview = await previewOrder(user);
    assert.match(preview.warnings[0], /above ₹2,000/);

    const asked = await placeOrder(user, preview.confirmation_id);
    assert.ok(asked.status === "NEEDS_SECOND_YES");
    assert.equal((await listOrders(user)).length, 0);
    await fails(placeOrder(user, preview.confirmation_id), "CONFIRMATION_USED"); // repeating the first id doesn't help

    assert.equal((await placeOrder(user, asked.confirmation_id)).status, "PLACED");
  });

  test("going over the user's own budget also needs a second yes", async () => {
    const user = await shopper({ budget: 300 });
    const { confirmation_id } = await previewOrder(user);
    assert.equal((await placeOrder(user, confirmation_id)).status, "NEEDS_SECOND_YES");
  });

  test("an allergy added after filling the cart still blocks the order", async () => {
    const user = await newUser();
    await addToCart(user, { dish_id: "D0003" }); // has tree nuts
    const { confirmation_id } = await previewOrder(user);
    const allergic = await updateProfile(user, { diet: "nonveg", allergens: ["tree nuts"], city: "Bengaluru", address: "" });
    assert.match((await viewCart(allergic)).problems[0], /tree_nut/);
    await fails(previewOrder(allergic), "CART_PROBLEM");
    await fails(placeOrder(allergic, confirmation_id), "CART_PROBLEM");
  });

  test("a restaurant that closes after the preview can't take the order", async () => {
    const user = await shopper();
    const { confirmation_id } = await previewOrder(user);
    await db.query("UPDATE restaurants SET is_open = false WHERE id = 'R001'");
    try {
      await fails(placeOrder(user, confirmation_id), "CART_PROBLEM");
    } finally {
      await db.query("UPDATE restaurants SET is_open = true WHERE id = 'R001'");
    }
  });

  test("an empty cart can't be previewed", async () => {
    await fails(previewOrder(await newUser()), "CART_EMPTY");
  });

  test("tracking follows the lifecycle, and cancelling works only until the food leaves", async () => {
    const user = await shopper();
    const place = async () => {
      const result = await placeOrder(user, (await previewOrder(user)).confirmation_id);
      assert.ok(result.status === "PLACED");
      return result.order.order_id;
    };
    const first = await place();
    assert.equal((await trackOrder(user)).order_id, first); // no id means the newest order
    assert.equal((await cancelOrder(user, first)).status, "CANCELLED");
    await fails(cancelOrder(user, first), "ALREADY_CANCELLED");

    await addToCart(user, { dish_id: "D0001" }); // cooks in 10 minutes
    const second = await place();
    await rewind(second, 5);
    const cooking = await trackOrder(user, second);
    assert.equal(cooking.status, "PREPARING");
    assert.match(cooking.status_in_words, /cooking the food/); // nothing here could make an AI say "it's on its way"
    await rewind(second, 11);
    assert.equal((await trackOrder(user, second)).status, "OUT_FOR_DELIVERY");
    await fails(cancelOrder(user, second), "TOO_LATE");
    await rewind(second, 500);
    assert.equal((await trackOrder(user, second)).status, "DELIVERED");
  });

  test("live tracking sends each change once, also a cancellation from somewhere else, and then ends", async () => {
    const user = await shopper();
    const place = async () => {
      await addToCart(user, { dish_id: "D0001" }); // cooks in 10 minutes
      const result = await placeOrder(user, (await previewOrder(user)).confirmation_id);
      assert.ok(result.status === "PLACED");
      return result.order.order_id;
    };
    const eaten = await place();
    const unwanted = await place();

    const changes = followOrders(user, 5);
    const next = async () => {
      const { value } = await changes.next();
      return value && [value.order_id, value.status];
    };
    assert.deepEqual(await next(), [unwanted, "PLACED"]); // newest first
    assert.deepEqual(await next(), [eaten, "PLACED"]);
    await rewind(eaten, 5);
    assert.deepEqual(await next(), [eaten, "PREPARING"]);
    await cancelOrder(user, unwanted);
    assert.deepEqual(await next(), [unwanted, "CANCELLED"]);
    await rewind(eaten, 500);
    assert.deepEqual(await next(), [eaten, "DELIVERED"]);
    assert.equal(await next(), undefined); // nothing is on its way any more
  });

  test("nobody can see or cancel someone else's order", async () => {
    const user = await shopper();
    const result = await placeOrder(user, (await previewOrder(user)).confirmation_id);
    assert.ok(result.status === "PLACED");
    const stranger = await newUser();
    await fails(trackOrder(stranger, result.order.order_id), "NOT_FOUND");
    await fails(cancelOrder(stranger, result.order.order_id), "NOT_FOUND");
  });
});
