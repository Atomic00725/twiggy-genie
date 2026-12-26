import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { db } from "./db";
import { AppError } from "./errors";
import { profileInput, toProfile, type Profile, type User } from "./profile";

/** A session token logs you in to the website. An MCP token connects an AI assistant. One can't be used as the other. */
export type TokenKind = "session" | "mcp";

const DAYS_VALID: Record<TokenKind, number> = { session: 7, mcp: 60 };
const MAX_FAILED_LOGINS = 5;

// Never includes password_hash, so it can't leak into a response by accident.
const USER_COLUMNS = "u.id, u.email, u.name, u.diet, u.allergens, u.budget, u.city, u.area, u.address, u.lat, u.lng";

// ---------- Passwords ----------

const scryptAsync = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;

/** scrypt is slow on purpose, so stolen hashes are expensive to guess. The random salt makes equal passwords look different. */
async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await scryptAsync(password, salt, 64)).toString("hex")}`;
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(await scryptAsync(password, salt, 64), Buffer.from(hash, "hex"));
}

// ---------- Tokens ----------

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** Makes a random token. The caller gets the token itself; the database only gets its hash. */
export async function createToken(userId: string, kind: TokenKind): Promise<string> {
  const token = `twg_${kind}_${randomBytes(32).toString("base64url")}`;
  await db.query(
    `INSERT INTO tokens (token_hash, user_id, kind, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(days => $4))`,
    [sha256(token), userId, kind, DAYS_VALID[kind]],
  );
  return token;
}

/** Finds who a token belongs to. Wrong, expired and wrong-kind tokens all return undefined. */
export async function userFromToken(token: string, kind: TokenKind): Promise<User | undefined> {
  const [user] = await db.query<User>(
    `SELECT ${USER_COLUMNS} FROM tokens t JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = $1 AND t.kind = $2 AND t.expires_at > now()`,
    [sha256(token), kind],
  );
  return user;
}

export async function deleteToken(token: string): Promise<void> {
  await db.query("DELETE FROM tokens WHERE token_hash = $1", [sha256(token)]);
}

// ---------- Accounts ----------

const email = z.email().max(200).transform((value) => value.toLowerCase());

export const signUpInput = profileInput.extend({
  name: z.string().trim().min(1).max(80),
  email,
  password: z.string().min(8, "Use at least 8 characters").max(200),
});

export const logInInput = z.object({ email, password: z.string().max(200) });

const profileValues = (p: Profile) => [p.diet, p.allergens, p.budget, p.city, p.area, p.address, p.lat, p.lng];

export async function signUp(input: z.infer<typeof signUpInput>): Promise<User> {
  const [user] = await db.query<User>(
    `INSERT INTO users AS u (name, email, password_hash, diet, allergens, budget, city, area, address, lat, lng)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (email) DO NOTHING
     RETURNING ${USER_COLUMNS}`,
    [input.name, input.email, await hashPassword(input.password), ...profileValues(toProfile(input))],
  );
  if (!user) throw new AppError("EMAIL_TAKEN", "There is already an account with this email. Log in instead.", 409);
  return user;
}

/** Checks an email and password. The message never says which of the two was wrong. */
export async function logIn(input: z.infer<typeof logInInput>): Promise<User> {
  const wrong = new AppError("WRONG_LOGIN", "Wrong email or password.", 401);
  const [account] = await db.query<User & { password_hash: string; locked: boolean }>(
    `SELECT ${USER_COLUMNS}, u.password_hash, coalesce(u.locked_until > now(), false) AS locked
     FROM users u WHERE u.email = $1`,
    [input.email],
  );
  if (!account) throw wrong;
  if (account.locked) throw new AppError("LOCKED", "Too many wrong passwords. Try again in 15 minutes.", 429);

  if (!(await passwordMatches(input.password, account.password_hash))) {
    await db.query(
      `UPDATE users SET failed_logins = failed_logins + 1,
         locked_until = CASE WHEN failed_logins + 1 >= $2 THEN now() + interval '15 minutes' END
       WHERE id = $1`,
      [account.id, MAX_FAILED_LOGINS],
    );
    throw wrong;
  }
  await db.query("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = $1", [account.id]);
  const { password_hash: _hash, locked: _locked, ...user } = account;
  return user;
}

export async function updateProfile(user: User, input: z.infer<typeof profileInput>): Promise<User> {
  const [updated] = await db.query<User>(
    `UPDATE users AS u SET diet = $2, allergens = $3, budget = $4, city = $5, area = $6, address = $7, lat = $8, lng = $9
     WHERE u.id = $1 RETURNING ${USER_COLUMNS}`,
    [user.id, ...profileValues(toProfile(input))],
  );
  return updated;
}

/** A fresh throwaway user, for the evals and for "Try it without an account". Those older than a week are cleared out. */
export async function createTestUser(input: z.infer<typeof profileInput>, name = "Test user"): Promise<User> {
  await db.query("DELETE FROM users WHERE is_test AND created_at < now() - interval '7 days'");
  const [user] = await db.query<User>(
    `INSERT INTO users AS u (name, is_test, diet, allergens, budget, city, area, address, lat, lng)
     VALUES ($1, true, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING ${USER_COLUMNS}`,
    [name, ...profileValues(toProfile(input))],
  );
  return user;
}
