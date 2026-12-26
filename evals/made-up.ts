import { menu, restaurants, type Dish } from "./cases";

/** Foods that people think of quickly, but that no restaurant on Twiggy cooks. */
const NOT_ON_TWIGGY = ["pizza", "burger", "pasta", "sushi", "momo", "sandwich"];
const ALLERGENS = ["peanut", "egg", "fish"]; // also words in dish names, but "peanut-free" is not an offer

const dishes = [...menu.values()];
const toWords = (text: string) => (text.toLowerCase().match(/[a-z]+/g) ?? []).map((word) => word.replace(/s$/, "")); // "dosas" is "dosa"
const nameOf = (dish: Dish) => toWords(dish.name.split(" (")[0]); // without "(Large)"
const FOOD_WORDS = new Set([...NOT_ON_TWIGGY, ...dishes.flatMap(nameOf)]);

/**
 * Finds food in Genie's words that nobody in this city cooks. AI models like to make up such things.
 * Every group of food words must fit one real dish: "fish" and "curry" both exist in Chennai, but no "fish curry".
 */
export function madeUpFood(genie: string, customer: string, city: string): string[] {
  const here = dishes.filter((dish) => dish.restaurant.city === city && dish.restaurant.is_open);
  const names = here.map(nameOf);

  // Restaurant names don't count: "Dosa Junction 51" in Delhi has no dosa. Then cut the text into groups of food words.
  const text = restaurants.reduce((text, { name }) => text.replaceAll(name, "."), genie);
  const groups = text.split(/[^\w ]/).flatMap((part) => toWords(part).map((word) => (FOOD_WORDS.has(word) ? word : "|")).join(" ").split("|"));
  const strange = groups
    .map((group) => group.trim())
    .filter((group) => group && !ALLERGENS.includes(group))
    .filter((group) => !names.some((name) => group.split(" ").every((word) => name.includes(word))));

  const cuisines = [...new Set(restaurants.map((restaurant) => restaurant.cuisine))]
    .filter((cuisine) => cuisine !== "Healthy" && !here.some((dish) => dish.restaurant.cuisine === cuisine)) // "healthy" is an everyday word
    .map((cuisine) => toWords(cuisine).join(" "))
    .filter((cuisine) => toWords(text).join(" ").includes(cuisine));

  // Repeating what the customer asked for is fine: "Chicken biryani isn't available here."
  return [...new Set([...strange, ...cuisines])].filter((food) => !toWords(customer).join(" ").includes(food));
}
