import { getMenu } from "@/lib/catalog";
import { userRoute } from "@/lib/http";

export const GET = userRoute((user, _req, { id }) => getMenu(user, id));
