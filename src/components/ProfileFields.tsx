import { useState } from "react";
import { CITIES, type City } from "@/lib/geo";
import type { Diet, User } from "@/lib/profile";
import { DietMark } from "./DietMark";
import styles from "./Form.module.css";

const DIETS: Record<Diet, string> = { veg: "Vegetarian", jain: "Jain", eggetarian: "Veg and egg", nonveg: "Everything" };
const MARK = { veg: "veg", jain: "veg", eggetarian: "egg", nonveg: "nonveg" } as const;
const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"];

/** What you eat, and where to deliver. The sign-up form and the profile dialog share these fields. */
export function ProfileFields({ saved }: { saved?: User }) {
  const [city, setCity] = useState<City>(saved?.city ?? "Bengaluru");
  // An assistant may have saved a word we don't list, such as "mustard". Showing it here means saving can't lose it.
  const allergens = [...new Set([...ALLERGENS, ...(saved?.allergens ?? [])])];

  return (
    <>
      <fieldset className={styles.chips}>
        <legend>I eat</legend>
        {(Object.keys(DIETS) as Diet[]).map((diet) => (
          <label key={diet}>
            <input type="radio" name="diet" value={diet} defaultChecked={diet === (saved?.diet ?? "veg")} />
            <span aria-hidden="true">
              <DietMark type={MARK[diet]} />
            </span>
            {DIETS[diet]}
          </label>
        ))}
      </fieldset>
      <fieldset className={`${styles.chips} ${styles.avoid}`}>
        <legend>I can’t have</legend>
        {allergens.map((allergen) => (
          <label key={allergen}>
            <input type="checkbox" name="allergens" value={allergen} defaultChecked={saved?.allergens.includes(allergen)} />
            {allergen[0].toUpperCase() + allergen.slice(1).replace("_", " ")}
          </label>
        ))}
      </fieldset>
      <div className={styles.pair}>
        <label>
          City
          <select name="city" value={city} onChange={(e) => setCity(e.target.value as City)}>
            {Object.keys(CITIES).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Area
          <select key={city} name="area" defaultValue={saved?.area ?? undefined}>
            {Object.keys(CITIES[city].areas).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Flat, building and street
        <input name="address" required maxLength={200} defaultValue={saved?.address} autoComplete="street-address" />
      </label>
      <label>
        Usual budget for one order, in ₹ (optional)
        <input name="budget" type="number" min={1} max={100000} defaultValue={saved?.budget ?? ""} inputMode="numeric" />
      </label>
    </>
  );
}

/** Reads these fields back in the shape that the API wants. */
export function readProfile(form: FormData) {
  return {
    diet: form.get("diet"),
    allergens: form.getAll("allergens"),
    city: form.get("city"),
    area: form.get("area"),
    address: form.get("address"),
    budget: Number(form.get("budget")) || null,
  };
}
