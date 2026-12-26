import { readFile } from "node:fs/promises";
import { db, transaction } from "../src/lib/db";

const read = (path: string) => readFile(new URL(path, import.meta.url), "utf8");

/** Creates the tables and loads the dataset. Safe to run again: rows that already exist are left alone. */
export async function setupDatabase() {
  await db.query(await read("./schema.sql"));

  // Postgres unpacks the whole JSON file itself, so 3,000 dishes need one statement instead of 3,000.
  await transaction(async (tx) => {
    await tx.query(
      `INSERT INTO restaurants (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
       SELECT id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band
       FROM jsonb_to_recordset($1::jsonb) AS r (
         id text, name text, city text, cuisine text, description text, lat float8, lng float8,
         rating float8, open_hours text, is_open boolean, price_band integer)
       ON CONFLICT (id) DO NOTHING`,
      [await read("../data/restaurants.json")],
    );
    await tx.query(
      `INSERT INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating)
       SELECT id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating
       FROM jsonb_to_recordset($1::jsonb) AS d (
         id text, restaurant_id text, name text, veg_type text, jain_friendly boolean, spice_level integer,
         allergens text[], price integer, prep_minutes integer, rating float8)
       ON CONFLICT (id) DO NOTHING`,
      [await read("../data/dishes.json")],
    );
  });

  const [counts] = await db.query<{ restaurants: number; dishes: number }>(
    "SELECT (SELECT count(*)::int FROM restaurants) AS restaurants, (SELECT count(*)::int FROM dishes) AS dishes",
  );
  return counts;
}
