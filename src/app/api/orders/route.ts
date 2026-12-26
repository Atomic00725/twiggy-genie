import { z } from "zod";
import { readJson, userRoute } from "@/lib/http";
import { listOrders, placeOrder } from "@/lib/orders";

const placeOrderInput = z.object({ confirmation_id: z.string() });

export const GET = userRoute(async (user) => ({ orders: await listOrders(user) }));

export const POST = userRoute(async (user, req) => {
  const { confirmation_id } = placeOrderInput.parse(await readJson(req));
  return placeOrder(user, confirmation_id);
});
