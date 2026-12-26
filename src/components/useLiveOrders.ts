import { useEffect, useState } from "react";
import type { Order } from "./turns";

/**
 * This person's orders, always up to date. While food is on its way, the server sends every change
 * over one open connection (server-sent events), so the page never has to ask.
 */
export function useLiveOrders(savedOrders: Order[]) {
  const [orders, setOrders] = useState(savedOrders);
  const update = (order: Order) => setOrders((old) => [order, ...old.filter((other) => other.order_id !== order.order_id)]);
  const waiting = orders.some((order) => order.minutes_left > 0);

  useEffect(() => {
    if (!waiting) return;
    const connection = new EventSource("/api/orders/live"); // connects again by itself if the line breaks
    connection.onmessage = ({ data }) => update(JSON.parse(data));
    return () => connection.close();
  }, [waiting]);

  return [orders, update] as const;
}
