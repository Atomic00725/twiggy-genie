import { addToCart, addToCartInput, viewCart } from "@/lib/cart";
import { readJson, userRoute } from "@/lib/http";

export const GET = userRoute((user) => viewCart(user));

export const POST = userRoute(async (user, req) => addToCart(user, addToCartInput.parse(await readJson(req))));
