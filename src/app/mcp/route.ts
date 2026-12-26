import { createMcpHandler } from "@modelcontextprotocol/server";
import { bearerUser, publicRoute } from "@/lib/http";
import { buildMcpServer } from "@/lib/mcp";

/**
 * The MCP endpoint. Every request brings a token and gets a fresh server that only knows the token's owner.
 * Nothing is kept in memory between requests, so it doesn't matter which copy of our app answers.
 */
const serveMcp = publicRoute(async (req) => {
  const user = await bearerUser(req); // only MCP tokens work here, never the website's cookie
  if (!user) {
    return Response.json(
      { error: { code: "NOT_LOGGED_IN", message: "Send a valid token in the Authorization header: Bearer <token>" } },
      { status: 401, headers: { "www-authenticate": 'Bearer realm="twiggy"' } },
    );
  }
  return createMcpHandler(() => buildMcpServer(user)).fetch(req);
});

export { serveMcp as GET, serveMcp as POST, serveMcp as DELETE };
