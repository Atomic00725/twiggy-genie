import { z } from "zod";
import { AppError } from "./errors";
import { CITIES, findCity, locate, type City } from "./geo";

export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

/** The allergens our menu data can check. */
export const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"];

/** What people say, mapped to the dataset's words. "nuts" could mean either kind, so it blocks both. */
const EVERYDAY_WORDS = new Map([
  ["milk", ["dairy"]],
  ["lactose", ["dairy"]],
  ["wheat", ["gluten"]],
  ["soya", ["soy"]],
  ["groundnut", ["peanut"]],
  ["nut", ["peanut", "tree_nut"]],
  ["cashew", ["tree_nut"]],
  ["almond", ["tree_nut"]],
  ["prawn", ["shellfish"]],
  ["shrimp", ["shellfish"]],
  ["crab", ["shellfish"]],
  ["seafood", ["shellfish", "fish"]],
]);

/** Turns "Peanuts", "tree nuts" or "milk" into "peanut", "tree_nut" and "dairy". Unknown words stay as they are. */
export function normaliseAllergens(words: string[]): string[] {
  const known = words.flatMap((word) => {
    const clean = word.trim().toLowerCase().replace(/[\s-]+/g, "_");
    const singular = clean.replace(/s$/, "");
    if (ALLERGENS.includes(singular)) return [singular];
    return EVERYDAY_WORDS.get(singular) ?? (clean ? [clean] : []);
  });
  return [...new Set(known)];
}

/** What a client may send for a profile. /api/eval/token and the sign-up form both use this. */
export const profileInput = z.object({
  diet: z.enum(DIETS),
  allergens: z.array(z.string().max(40)).max(20).default([]),
  city: z.string().max(40),
  area: z.string().max(60).nullish(),
  address: z.string().trim().max(200).default(""),
  budget: z.number().int().positive().max(100_000).nullish(),
});

export interface Profile {
  diet: Diet;
  allergens: string[];
  budget: number | null;
  city: City;
  area: string | null;
  address: string;
  lat: number;
  lng: number;
}

export interface User extends Profile {
  id: string;
  email: string | null;
  name: string;
}

/** Checks the city and area, looks up their location, and tidies the allergens. */
export function toProfile(input: z.infer<typeof profileInput>): Profile {
  const city = findCity(input.city);
  if (!city) throw new AppError("UNKNOWN_CITY", `Twiggy delivers in ${Object.keys(CITIES).join(", ")}.`);

  const area = input.area || null;
  const point = locate(city, area ?? undefined);
  if (!point) {
    throw new AppError("UNKNOWN_AREA", `In ${city}, choose one of: ${Object.keys(CITIES[city].areas).join(", ")}.`);
  }
  return {
    diet: input.diet,
    allergens: normaliseAllergens(input.allergens),
    budget: input.budget ?? null,
    city,
    area,
    address: input.address,
    ...point,
  };
}

/** One line for the rider, e.g. "Flat 4B, Koramangala, Bengaluru". Always built from the saved profile. */
export function deliveryAddress(user: Profile): string {
  return [user.address, user.area ?? "City centre", user.city].filter(Boolean).join(", ");
}
