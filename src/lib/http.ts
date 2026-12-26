import { createToken, deleteToken, userFromToken } from "./auth";
import { AppError, publicError } from "./errors";
import type { User } from "./profile";

type Params = Record<string, string>;
type Context = { params: Promise<Params> };

/** Wraps an API route: sends the result as JSON and turns errors into clear messages. */
export function publicRoute(handler: (req: Request, params: Params) => Promise<unknown>) {
  return async (req: Request, context: Context): Promise<Response> => {
    try {
      const result = await handler(req, await context.params);
      return result instanceof Response ? result : Response.json(result);
    } catch (error) {
      const { code, message, status } = publicError(error);
      return Response.json({ error: { code, message } }, { status });
    }
  };
}

/** For shopping. The user comes from the website's cookie or an MCP token, never from the request body. */
export function userRoute(handler: (user: User, req: Request, params: Params) => Promise<unknown>) {
  return publicRoute(async (req, params) => {
    const user = (await cookieUser(req)) ?? (await bearerUser(req));
    if (!user) throw new AppError("NOT_LOGGED_IN", "Please log in first.", 401);
    return handler(user, req, params);
  });
}

/** For account settings. Cookie only: an AI assistant's token must not be able to change someone's allergies. */
export function websiteRoute(handler: (user: User, req: Request, params: Params) => Promise<unknown>) {
  return publicRoute(async (req, params) => {
    const user = await cookieUser(req);
    if (!user) throw new AppError("NOT_LOGGED_IN", "Please log in on the website first.", 401);
    return handler(user, req, params);
  });
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError("BAD_INPUT", "Send a JSON body.");
  }
}

// ---------- Who is calling? ----------

export const COOKIE = "twiggy_session";
const WEEK_IN_SECONDS = 7 * 24 * 60 * 60;

const cookieToken = (req: Request) => req.headers.get("cookie")?.match(/(?:^|;\s*)twiggy_session=([^;]+)/)?.[1];

async function cookieUser(req: Request): Promise<User | undefined> {
  const token = cookieToken(req);
  return token ? userFromToken(token, "session") : undefined;
}

export async function bearerUser(req: Request): Promise<User | undefined> {
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  return token ? userFromToken(token, "mcp") : undefined;
}

/** HttpOnly hides the cookie from page scripts. SameSite stops other websites from using it. */
function sessionCookie(token: string, seconds: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure}`;
}

export async function startSession(user: User): Promise<Response> {
  const token = await createToken(user.id, "session");
  return Response.json({ user }, { headers: { "set-cookie": sessionCookie(token, WEEK_IN_SECONDS) } });
}

export async function endSession(req: Request): Promise<Response> {
  const token = cookieToken(req);
  if (token) await deleteToken(token); // the token stops working everywhere, not just in this browser
  return Response.json({ ok: true }, { headers: { "set-cookie": sessionCookie("", 0) } });
}
