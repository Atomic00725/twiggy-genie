import { SPEED, STAGES } from "@/lib/simulator";
import { Bill } from "./Bill";
import styles from "./OrderCard.module.css";
import { count, type Order } from "./turns";

const NAMES = {
  PLACED: "Ordered",
  ACCEPTED: "Accepted",
  PREPARING: "Cooking",
  OUT_FOR_DELIVERY: "On its way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

/** The bill of a placed order. Until the food arrives, the stamp, the stages and the minutes change by themselves. */
export function OrderCard({ order }: { order: Order }) {
  const waiting = order.minutes_left > 0;
  const current = order.status === "DELIVERED" ? STAGES.length : STAGES.findIndex((stage) => stage === order.status);
  return (
    <Bill restaurant={order.restaurant.name} items={order.items} total={order.total} stamp={NAMES[order.status]}>
      {order.status !== "CANCELLED" && (
        <ol className={styles.stages}>
          {STAGES.map((stage, i) => (
            <li key={stage} data-state={i < current ? "done" : i === current ? "now" : "later"} aria-current={i === current ? "step" : undefined}>
              {NAMES[stage]}
            </li>
          ))}
        </ol>
      )}
      {/* A screen reader reads out each new stamp. Hearing every minute as well would be too much. */}
      <p aria-live="off">
        {waiting ? `Arrives in about ${count(order.minutes_left, "minute")} at` : "Address:"} {order.deliver_to}
      </p>
      <p>Order number {order.order_id}</p>
      {waiting && <p className={styles.note}>The kitchen and the rider are simulated, {SPEED} times faster than in real life.</p>}
    </Bill>
  );
}
