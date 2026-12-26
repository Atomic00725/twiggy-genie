import { createTestUser } from "@/lib/auth";
import { publicRoute, startSession } from "@/lib/http";
import type { Diet } from "@/lib/profile";

const EXAMPLE = {
  diet: "veg" as Diet,
  allergens: ["peanut"],
  city: "Bengaluru",
  area: "Koramangala",
  address: "12, 5th Block",
  budget: 500,
};

/** "Try it without an account": logs you in as a new guest, so no two visitors share a cart. */
export const POST = publicRoute(async () => startSession(await createTestUser(EXAMPLE, "Guest")));
