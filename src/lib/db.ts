import { attachDatabasePool } from "@vercel/functions";
import { Pool, type PoolClient } from "pg";

/** Anything we can send SQL to: the shared pool, or one connection inside a transaction. */
export interface Sql {
  query<Row>(text: string, values?: unknown[]): Promise<Row[]>;
}

let pool: Pool | undefined;

/** Opens the connection pool the first time it is needed, then reuses it. */
function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is missing. Copy .env.example to .env.local and fill it in.");
    pool = new Pool({
      // Neon's link says "require". Asking for "verify-full" also checks that we are really talking to Neon.
      connectionString: connectionString.replace("sslmode=require", "sslmode=verify-full"),
      max: Number(process.env.DATABASE_POOL_MAX ?? 5),
      idleTimeoutMillis: 5_000,
    });
    // Neon sleeps when idle and drops open connections. Without this line that would crash the server.
    pool.on("error", (error) => console.error("Database connection dropped:", error.message));
    // Vercel pauses the app between requests. This closes idle connections first, so none is left dead.
    // On any other computer it does nothing.
    attachDatabasePool(pool);
  }
  return pool;
}

function wrap(connection: Pool | PoolClient): Sql {
  return { query: async (text, values) => (await connection.query(text, values)).rows };
}

/** For single statements. Values always go in as $1, $2... so user input is never part of the SQL text. */
export const db: Sql = { query: (text, values) => wrap(getPool()).query(text, values) };

/** Runs several statements as one unit: either all of them are saved, or none are. */
export async function transaction<Result>(work: (tx: Sql) => Promise<Result>): Promise<Result> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(wrap(client));
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {}); // the first error is the useful one
    throw error;
  } finally {
    client.release();
  }
}

/** Used by scripts and tests, which must close the pool before they can exit. */
export async function closeDb(): Promise<void> {
  await pool?.end();
  pool = undefined;
}
