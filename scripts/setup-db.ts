// Run with: npm run db:setup
import { existsSync } from "node:fs";
import { setupDatabase } from "../db/setup";
import { closeDb } from "../src/lib/db";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const counts = await setupDatabase();
console.log(`Database ready: ${counts.restaurants} restaurants, ${counts.dishes} dishes.`);
await closeDb();
