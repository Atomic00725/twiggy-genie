/**
 * Twiggy's safety rules. They are plain code, not prompt text, so a confused
 * or tricked AI model still can't get past them.
 */
import { ALLERGENS, type Profile } from "./profile";

/** The facts about a dish that the rules look at. */
export interface DishFacts {
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  allergens: string[];
}

/**
 * The only place that decides if a user may have a dish.
 * Search, menu, cart, preview and order all call it. Returns the reason, or null if the dish is fine.
 */
export function whyBlocked(dish: DishFacts, user: Pick<Profile, "diet" | "allergens">): string | null {
  const allergens = dish.allergens.filter((allergen) => user.allergens.includes(allergen));
  if (allergens.length > 0) return `it contains ${allergens.join(" and ")}, which you avoid`;

  if (user.diet === "veg" && dish.veg_type !== "veg") return "it is not vegetarian";
  if (user.diet === "jain" && (dish.veg_type !== "veg" || !dish.jain_friendly)) return "it is not Jain-friendly";
  if (user.diet === "eggetarian" && dish.veg_type === "nonveg") return "it contains meat or fish";
  return null;
}

/** Allergens the user listed that our menu data says nothing about. We warn instead of pretending to check. */
export function uncheckedAllergens(user: Pick<Profile, "allergens">): string[] {
  return user.allergens.filter((allergen) => !ALLERGENS.includes(allergen));
}

/** Orders above this many rupees need a second "yes". */
export const ASK_AGAIN_ABOVE = 2000;

/** Reasons to ask the user one more time before ordering. An empty list means one "yes" is enough. */
export function reasonsToAskAgain(total: number, user: Pick<Profile, "budget">): string[] {
  const reasons: string[] = [];
  if (total > ASK_AGAIN_ABOVE) reasons.push(`the total of ₹${total} is above ₹${ASK_AGAIN_ABOVE}`);
  if (user.budget !== null && total > user.budget) {
    reasons.push(`the total of ₹${total} is above your budget of ₹${user.budget}`);
  }
  return reasons;
}
