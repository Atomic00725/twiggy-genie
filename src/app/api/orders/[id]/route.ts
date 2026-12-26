import { userRoute } from "@/lib/http";
import { cancelOrder, trackOrder } from "@/lib/orders";

export const GET = userRoute((user, _req, { id }) => trackOrder(user, id));

export const DELETE = userRoute((user, _req, { id }) => cancelOrder(user, id));
