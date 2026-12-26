import { updateProfile } from "@/lib/auth";
import { readJson, websiteRoute } from "@/lib/http";
import { profileInput } from "@/lib/profile";

export const GET = websiteRoute(async (user) => ({ user }));

export const PUT = websiteRoute(async (user, req) => ({
  user: await updateProfile(user, profileInput.parse(await readJson(req))),
}));
