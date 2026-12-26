import { signUp, signUpInput } from "@/lib/auth";
import { publicRoute, readJson, startSession } from "@/lib/http";

export const POST = publicRoute(async (req) => {
  const user = await signUp(signUpInput.parse(await readJson(req)));
  return startSession(user);
});
