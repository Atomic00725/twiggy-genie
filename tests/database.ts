import { after, before } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { setupDatabase } from "../db/setup";
import { createTestUser } from "../src/lib/auth";
import { closeDb } from "../src/lib/db";
import { profileInput, type User } from "../src/lib/profile";

/**
 * Starts a private in-memory Postgres for one test file and loads the real dataset into it.
 * The app connects to it exactly as it connects to Neon, so the tests run the real database code.
 */
export function useTestDatabase(): void {
  let postgres: PGlite;
  let server: PGLiteSocketServer;

  before(async () => {
    postgres = await PGlite.create();
    server = new PGLiteSocketServer({ db: postgres, port: 0 });
    await server.start();
    process.env.DATABASE_URL = `postgresql://postgres:postgres@${server.getServerConn()}/postgres`;
    process.env.DATABASE_POOL_MAX = "1";
    await setupDatabase();
  });
  after(async () => {
    await closeDb();
    await server.stop();
    await postgres.close();
  });
}

/** A fresh user, made the same way the contest's own tests make one. */
export const newUser = (profile: Record<string, unknown> = {}): Promise<User> =>
  createTestUser(profileInput.parse({ diet: "nonveg", allergens: [], city: "Bengaluru", ...profile }));
