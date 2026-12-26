import { createToken } from "@/lib/auth";
import { websiteRoute } from "@/lib/http";

/** Gives the logged-in user a token to connect their AI assistant. We only store its hash, so it is shown once. */
export const POST = websiteRoute(async (user) => ({ token: await createToken(user.id, "mcp") }));
