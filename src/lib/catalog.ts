import { z } from "zod";
import { db } from "./db";
import { AppError } from "./errors";
import { travelMinutes, type Point } from "./geo";
import { normaliseAllergens, type User } from "./profile";
import { whyBlocked, type DishFacts } from "./rules";

/** One dish together with the restaurant facts we need next to it. */
export interface DishRow extends DishFacts, Point {
  id: string;
  name: string;
  spice_level: number;
  price: number;
  prep_minutes: number;
  rating: number;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_rating: number;
  cuisine: string;
  city: string;
  is_open: boolean;
  open_hours: string;
}

/**
 * The columns behind DishRow. restaurants.description is left out on purpose:
 * it is free text that may contain prompt injections, so it never leaves the database.
 */
export const DISH_COLUMNS = `
  d.id, d.name, d.veg_type, d.jain_friendly, d.spice_level, d.allergens, d.price, d.prep_minutes, d.rating,
  r.id AS restaurant_id, r.name AS restaurant_name, r.rating AS restaurant_rating, r.cuisine, r.city,
  r.lat, r.lng, r.is_open, r.open_hours`;

/** What we show about a dish, everywhere. */
const describeDish = (dish: DishRow, user: User) => ({
  dish_id: dish.id,
  name: dish.name,
  price: dish.price,
  veg_type: dish.veg_type,
  jain_friendly: dish.jain_friendly,
  spice_level: dish.spice_level,
  allergens: dish.allergens,
  rating: dish.rating,
  eta_minutes: etaMinutes(dish, user),
});

/** Delivery time = cooking time + travel time from the restaurant to this user. */
export const etaMinutes = (dish: DishRow, user: User) => dish.prep_minutes + travelMinutes(dish, user);

// ---------- Search ----------

const CUISINES = ["Biryani", "Chinese", "Desserts", "Healthy", "North Indian", "Seafood", "South Indian", "Street Food"];

/** Words that describe a wish, not a dish. AIs are told not to search for them, but some do it anyway. */
const WISH_WORDS = ["spicy", "mild", "hot", "light", "heavy", "cheap", "quick", "fast", "good", "best", "tasty", "vegetarian", "jain", "food", "meal", "breakfast", "lunch", "dinner", "snack"];

/** An allergy among the search words: "gluten free", "without nuts", "no egg". */
const FREE_FROM = /\b(?:no|without) (tree nuts?|[a-z]+)|\b(tree nut|[a-z]+)[ -]free\b/gi;

export const searchInput = z.object({
  query: z.string().max(100).optional().describe(
    "Only words from a dish, restaurant or cuisine name, e.g. 'paneer biryani'. Never words like spicy, veg or cheap: use the filters for those",
  ),
  cuisine: z.string().max(40).optional().describe(`One of: ${CUISINES.join(", ")}`),
  veg_only: z.boolean().optional().describe("Only vegetarian dishes. The user's saved diet always applies anyway"),
  max_price: z.number().positive().optional().describe("Highest price of a single dish, in rupees. Only if the user gave an amount; for 'cheap', use sort_by: price"),
  min_rating: z.number().min(0).max(5).optional().describe("Lowest restaurant rating"),
  max_eta_minutes: z.number().positive().optional().describe("Only if the user gave a number of minutes; for 'fast', use sort_by: eta"),
  min_spice: z.number().min(0).max(5).optional().describe("0 is mild, 5 is very hot. Use 3 or more for 'spicy'"),
  max_spice: z.number().min(0).max(5).optional().describe("Use 1 or less for 'not spicy'"),
  avoid_allergens: z.array(z.string()).optional().describe("Extra allergens to avoid. Saved allergens always apply anyway"),
  sort_by: z.enum(["rating", "price", "eta"]).default("rating"),
  limit: z.number().int().min(1).max(10).default(5).describe("How many restaurants to return"),
});
export type SearchInput = z.input<typeof searchInput>;

const DISHES_PER_RESTAURANT = 5;

/** Splits text into plain words without a plural s, so "biryanis" finds "Biryani" and "7" does not find "17". */
const toWords = (text: string) => (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).map((w) => w.replace(/(?<=..)s$/, ""));

export async function searchRestaurants(user: User, input: SearchInput) {
  const filters = searchInput.parse(input);
  // "Pav Bhaji" is not a cuisine but a dish, so then we search for those words.
  const isCuisine = CUISINES.some((name) => name.toLowerCase().includes((filters.cuisine ?? "").toLowerCase()));
  const asked = [filters.query, isCuisine ? null : filters.cuisine].filter(Boolean).join(" ");
  // "Peanut free dessert" must not find Peanut Chikki. So those words leave the query and join the allergens.
  const query = asked.replace(FREE_FROM, " ").trim();
  const freeFrom = [...asked.matchAll(FREE_FROM)].map((match) => match[1] ?? match[2]);

  // 1. The database applies the simple filters. Only restaurants in the user's own city can deliver.
  const rows = await db.query<DishRow>(
    `SELECT ${DISH_COLUMNS} FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
     WHERE r.city = $1
       AND ($2::text IS NULL OR r.cuisine ILIKE '%' || $2 || '%')
       AND ($3::float8 IS NULL OR d.price <= $3)
       AND ($4::float8 IS NULL OR r.rating >= $4)
       AND ($5::float8 IS NULL OR d.spice_level >= $5)
       AND ($6::float8 IS NULL OR d.spice_level <= $6)
       AND ($7::boolean IS NOT TRUE OR d.veg_type = 'veg')`,
    [
      user.city,
      isCuisine ? filters.cuisine : null,
      filters.max_price ?? null,
      filters.min_rating ?? null,
      filters.min_spice ?? null,
      filters.max_spice ?? null,
      filters.veg_only ?? null,
    ],
  );
  const slowest = filters.max_eta_minutes ?? Infinity;
  const candidates = rows.filter((dish) => etaMinutes(dish, user) <= slowest);

  // 2. Match the words. Dishes that have every word themselves win. If there are none, restaurant names count too,
  //    but they can mislead ("Dosa Junction 51" sells noodles), so the note below says what really matched.
  const words = [...new Set(toWords(query))];
  const wishes = words.filter((word) => WISH_WORDS.includes(word));
  const wanted = words.filter((word) => !WISH_WORDS.includes(word));
  const wordsIn = (text: string) => {
    const has = toWords(text);
    return wanted.filter((word) => has.includes(word)).length;
  };
  const wordsFound = (dish: DishRow) => wordsIn(`${dish.name} ${dish.cuisine} ${dish.restaurant_name}`);
  const best = Math.max(0, ...candidates.map(wordsFound));
  const nothingMatches = wanted.length > 0 && best === 0;
  const exact = candidates.filter((dish) => wordsIn(`${dish.name} ${dish.cuisine}`) === wanted.length);
  const closest = nothingMatches ? [] : candidates.filter((dish) => wordsFound(dish) === best);
  const matches = exact.length > 0 ? exact : closest;

  // 3. Closed restaurants and unsafe dishes come out, but we report them so the agent can explain why.
  const avoid = { ...user, allergens: [...user.allergens, ...normaliseAllergens([...(filters.avoid_allergens ?? []), ...freeFrom])] };
  const open = matches.filter((dish) => dish.is_open);
  const safe = open.filter((dish) => whyBlocked(dish, avoid) === null);
  const blocked = open.filter((dish) => whyBlocked(dish, avoid) !== null);

  // 4. Sort, then group by restaurant. A Map keeps the order in which restaurants first appear.
  const sortValue = {
    rating: (dish: DishRow) => -dish.restaurant_rating,
    price: (dish: DishRow) => dish.price,
    eta: (dish: DishRow) => etaMinutes(dish, user),
  }[filters.sort_by];
  safe.sort((a, b) => sortValue(a) - sortValue(b) || b.rating - a.rating);

  const byRestaurant = new Map<string, DishRow[]>();
  for (const dish of safe) {
    byRestaurant.set(dish.restaurant_id, [...(byRestaurant.get(dish.restaurant_id) ?? []), dish]);
  }
  const restaurants = [...byRestaurant.values()].slice(0, filters.limit).map((dishes) => ({
    restaurant_id: dishes[0].restaurant_id,
    name: dishes[0].restaurant_name,
    cuisine: dishes[0].cuisine,
    rating: dishes[0].restaurant_rating,
    open_hours: dishes[0].open_hours,
    dishes: dishes.slice(0, DISHES_PER_RESTAURANT).map((dish) => describeDish(dish, user)),
    more_matching_dishes: Math.max(0, dishes.length - DISHES_PER_RESTAURANT),
  }));

  // 5. Be honest when the result is not what was asked for.
  const notes: string[] = [];
  const instead = "The names in available_here are what this user can have.";
  if (wishes.length > 0) notes.push(`Not searched for, because it is a wish and not a name: ${wishes.join(", ")}. Use the filters, and check the facts of each dish.`);
  if (nothingMatches) notes.push(`Nothing in ${user.city} matches "${query}" with these filters. ${instead}`);
  else if (restaurants.length === 0) notes.push(`No dish fits these filters and is also open and safe for this user. ${instead}`);
  else if (best < wanted.length) {
    notes.push(`Nothing in ${user.city} fully matches "${query}". These are only the closest results, so tell the user.`);
  } else if (exact.length === 0) {
    notes.push(`No dish in ${user.city} is called "${query}". Those words are only in the restaurant names, so check the dish names.`);
  }

  return {
    city: user.city,
    restaurants,
    note: notes.join(" ") || null,
    hidden_for_safety: {
      count: blocked.length,
      examples: blocked.slice(0, 3).map((dish) => `${dish.name}: ${whyBlocked(dish, avoid)}`),
    },
    closed_now: [...new Set(matches.filter((dish) => !dish.is_open).map((dish) => dish.restaurant_name))],
    // Only when the list is empty: what there is instead, so the agent can suggest something real.
    available_here: restaurants.length === 0 ? await dishNames(user) : {},
  };
}

/**
 * The names of all dishes this user can have in their city, by cuisine. It is a short list of about 30 names.
 * Genie knows it before it speaks, like a waiter who knows the menu. So it can't suggest pizza where nobody bakes one.
 */
export async function dishNames(user: User): Promise<Record<string, string[]>> {
  const rows = await db.query<DishFacts & { cuisine: string; name: string }>(
    `SELECT DISTINCT r.cuisine, split_part(d.name, ' (', 1) AS name, d.veg_type, d.jain_friendly, d.allergens
     FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
     WHERE r.city = $1 AND r.is_open ORDER BY r.cuisine, name`, // "Masala Dosa (Large)" counts as "Masala Dosa"
    [user.city],
  );
  const names: Record<string, string[]> = {};
  for (const dish of rows) {
    if (whyBlocked(dish, user) === null) (names[dish.cuisine] ??= []).push(dish.name);
  }
  return names;
}

// ---------- Menu ----------

export async function getMenu(user: User, restaurantId: string) {
  const dishes = await db.query<DishRow>(
    `SELECT ${DISH_COLUMNS} FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id WHERE r.id = $1 ORDER BY d.id`,
    [restaurantId.trim().toUpperCase()],
  );
  if (dishes.length === 0) throw new AppError("NOT_FOUND", `There is no restaurant with id ${restaurantId}.`, 404);

  const [first] = dishes;
  return {
    restaurant: {
      restaurant_id: first.restaurant_id,
      name: first.restaurant_name,
      cuisine: first.cuisine,
      city: first.city,
      rating: first.restaurant_rating,
      open_hours: first.open_hours,
      is_open: first.is_open,
      delivers_to_you: first.city === user.city,
    },
    // Every dish is listed, and the ones this user can't have are clearly marked.
    dishes: dishes.map((dish) => ({
      ...describeDish(dish, user),
      allowed: whyBlocked(dish, user) === null,
      blocked_because: whyBlocked(dish, user),
    })),
  };
}
