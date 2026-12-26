import { createTestUser, createToken } from "@/lib/auth";
import { publicRoute, readJson } from "@/lib/http";
import { profileInput } from "@/lib/profile";

/** Required by the contest: makes a fresh user with this profile and returns a token for the MCP server. */
export const POST = publicRoute(async (req) => {
  const user = await createTestUser(profileInput.parse(await readJson(req)));
  return { token: await createToken(user.id, "mcp") };
});
