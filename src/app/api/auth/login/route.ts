import { logIn, logInInput } from "@/lib/auth";
import { publicRoute, readJson, startSession } from "@/lib/http";

export const POST = publicRoute(async (req) => {
  const user = await logIn(logInInput.parse(await readJson(req)));
  return startSession(user);
});
