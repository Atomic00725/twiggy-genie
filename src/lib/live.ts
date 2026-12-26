import { listOrders } from "./orders";
import type { User } from "./profile";

/** Vercel cuts every connection after 300 seconds. We end it a little earlier, and the browser connects again by itself. */
const LONGEST_CONNECTION = 280_000;

/**
 * Returns all orders of this user once, and after that every order that changed. Ends when no food is on its way.
 *
 * It simply looks again every 2 seconds. An order's status is worked out from the time, so nothing is
 * written to the database that could tell us about a change. Looking also finds what happened elsewhere,
 * for example an order that an AI assistant cancelled over MCP.
 */
export async function* followOrders(user: User, pause = 2_000) {
  const sent = new Map<string, string>();
  const end = Date.now() + LONGEST_CONNECTION;
  while (Date.now() < end) {
    const orders = await listOrders(user);
    for (const order of orders) {
      const news = JSON.stringify(order);
      if (sent.get(order.order_id) === news) continue;
      sent.set(order.order_id, news);
      yield order;
    }
    if (orders.every((order) => order.minutes_left === 0)) return; // all delivered or cancelled
    await new Promise((resolve) => setTimeout(resolve, pause));
  }
}
