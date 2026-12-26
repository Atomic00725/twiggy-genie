import { randomBytes } from "node:crypto";
import { lockUser, viewCart, type Cart } from "./cart";
import { db, transaction, type Sql } from "./db";
import { AppError } from "./errors";
import { travelMinutes } from "./geo";
import { deliveryAddress, type User } from "./profile";
import { reasonsToAskAgain, uncheckedAllergens } from "./rules";
import { simulate, type Trip } from "./simulator";

const CONFIRMATION_MINUTES = 10;

/**
 * Exactly what the user says "yes" to. If a dish, a quantity, a price or the address
 * changes after the preview, this text changes too and the old confirmation stops working.
 */
const agreementText = (cart: Cart, user: User) =>
  JSON.stringify({
    items: cart.items.map((item) => [item.dish_id, item.quantity, item.price]),
    address: deliveryAddress(user),
  });

/** Stops if the cart can't become an order right now. */
function checkCart(cart: Cart): void {
  if (cart.items.length === 0) throw new AppError("CART_EMPTY", "The cart is empty. Add a dish first.");
  if (cart.problems.length > 0) throw new AppError("CART_PROBLEM", cart.problems.join(" "), 409);
}

/** Saves a confirmation and returns its id. The id is random, so it can't be guessed or made up by a model. */
async function createConfirmation(tx: Sql, user: User, cart: Cart, step: 1 | 2) {
  const [row] = await tx.query<{ id: string; expires_at: Date }>(
    `INSERT INTO confirmations (id, user_id, agreed_to, step, expires_at)
     VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))
     RETURNING id, expires_at`,
    [`conf_${randomBytes(16).toString("hex")}`, user.id, agreementText(cart, user), step, CONFIRMATION_MINUTES],
  );
  return { confirmation_id: row.id, expires_at: row.expires_at.toISOString() };
}

/** Shows what would be ordered and hands out the confirmation id that place_order needs. Orders nothing. */
export async function previewOrder(user: User) {
  return transaction(async (tx) => {
    await lockUser(tx, user);
    const cart = await viewCart(user, tx);
    checkCart(cart);

    const askAgain = reasonsToAskAgain(cart.total, user);
    const unchecked = uncheckedAllergens(user);
    return {
      ...(await createConfirmation(tx, user, cart, 1)),
      restaurant: cart.restaurant!,
      items: cart.items,
      total: cart.total,
      eta_minutes: cart.eta_minutes!,
      deliver_to: deliveryAddress(user),
      warnings: [
        ...askAgain.map((reason) => `This order needs a second yes because ${reason}.`),
        ...unchecked.map((allergen) => `Our menu data has no information about ${allergen}, so we can't check for it.`),
      ],
    };
  });
}

/**
 * Turns a previewed cart into an order. There is no way around the confirmation id.
 * Costly orders are not placed the first time: they get a new id that needs a second "yes".
 */
export async function placeOrder(user: User, confirmationId: string) {
  return transaction(async (tx) => {
    await lockUser(tx, user);
    const [confirmation] = await tx.query<{ agreed_to: string; step: 1 | 2; used: boolean; expired: boolean }>(
      `SELECT agreed_to, step, used_at IS NOT NULL AS used, expires_at <= now() AS expired
       FROM confirmations WHERE id = $1 AND user_id = $2`,
      [confirmationId, user.id],
    );
    if (!confirmation) {
      throw new AppError("CONFIRMATION_INVALID", "This confirmation id is not valid. Call preview_order first.", 409);
    }
    if (confirmation.used) {
      throw new AppError(
        "CONFIRMATION_USED",
        "This confirmation id was already used. Call track_order to see if the order went through.",
        409,
      );
    }
    if (confirmation.expired) {
      throw new AppError("CONFIRMATION_EXPIRED", "This confirmation id has expired. Call preview_order again.", 409);
    }

    const cart = await viewCart(user, tx);
    checkCart(cart);
    if (agreementText(cart, user) !== confirmation.agreed_to) {
      throw new AppError("CART_CHANGED", "The cart or address changed after the preview. Call preview_order again.", 409);
    }
    await tx.query("UPDATE confirmations SET used_at = now() WHERE id = $1", [confirmationId]);

    const askAgain = reasonsToAskAgain(cart.total, user);
    if (askAgain.length > 0 && confirmation.step === 1) {
      return {
        status: "NEEDS_SECOND_YES" as const,
        message:
          `Not ordered yet, because ${askAgain.join(" and ")}. ` +
          "Ask the user again. Only if they say yes, call place_order with this new confirmation id.",
        total: cart.total,
        ...(await createConfirmation(tx, user, cart, 2)),
      };
    }
    return { status: "PLACED" as const, order: await saveOrder(tx, user, cart, confirmationId) };
  });
}

/** Writes the order and its items, then empties the cart. */
async function saveOrder(tx: Sql, user: User, cart: Cart, confirmationId: string) {
  const orderId = `ORD-${randomBytes(4).toString("hex").toUpperCase()}`;
  const [restaurant] = await tx.query<{ lat: number; lng: number }>("SELECT lat, lng FROM restaurants WHERE id = $1", [
    cart.restaurant!.restaurant_id,
  ]);
  const travel = travelMinutes(restaurant, user);

  await tx.query(
    `INSERT INTO orders (id, user_id, restaurant_id, confirmation_id, total, address, prep_minutes, travel_minutes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      orderId,
      user.id,
      cart.restaurant!.restaurant_id,
      confirmationId,
      cart.total,
      deliveryAddress(user),
      cart.eta_minutes! - travel,
      travel,
    ],
  );
  for (const item of cart.items) {
    await tx.query("INSERT INTO order_items (order_id, dish_id, name, price, quantity) VALUES ($1, $2, $3, $4, $5)", [
      orderId,
      item.dish_id,
      item.name,
      item.price,
      item.quantity,
    ]);
  }
  await tx.query("DELETE FROM cart_items WHERE user_id = $1", [user.id]);
  return trackOrder(user, orderId, tx);
}

// ---------- After ordering ----------

/** Each status in plain words. An AI that only saw "ACCEPTED" told people that their food was on its way. */
const IN_WORDS = {
  PLACED: "The restaurant has the order, but has not accepted it yet",
  ACCEPTED: "The restaurant has accepted the order and will start cooking soon",
  PREPARING: "The restaurant is cooking the food",
  OUT_FOR_DELIVERY: "The food is on its way",
  DELIVERED: "The food has arrived",
  CANCELLED: "The order is cancelled",
};

interface OrderRow extends Trip {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  total: number;
  address: string;
  cancelled_at: Date | null;
  items: { dish_id: string; name: string; price: number; quantity: number }[];
}

/** Reads this user's orders, newest first. The user id is always in the WHERE, so nobody can see someone else's. */
async function findOrders(sql: Sql, user: User, orderId: string | null, limit: number) {
  const rows = await sql.query<OrderRow>(
    `SELECT o.*, r.name AS restaurant_name,
       (SELECT json_agg(json_build_object('dish_id', i.dish_id, 'name', i.name, 'price', i.price, 'quantity', i.quantity)
                        ORDER BY i.dish_id) FROM order_items i WHERE i.order_id = o.id) AS items
     FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
     WHERE o.user_id = $1 AND ($2::text IS NULL OR o.id = $2)
     ORDER BY o.placed_at DESC LIMIT $3`,
    [user.id, orderId, limit],
  );
  return rows.map((row) => {
    const now = simulate(row);
    const status: keyof typeof IN_WORDS = row.cancelled_at ? "CANCELLED" : now.status;
    return {
      order_id: row.id,
      status,
      status_in_words: IN_WORDS[status],
      minutes_left: row.cancelled_at ? 0 : now.minutes_left,
      restaurant: { restaurant_id: row.restaurant_id, name: row.restaurant_name },
      items: row.items,
      total: row.total,
      deliver_to: row.address,
      placed_at: row.placed_at.toISOString(),
    };
  });
}

export const listOrders = (user: User) => findOrders(db, user, null, 20);

/** One order's live status. Without an id it returns the newest order. */
export async function trackOrder(user: User, orderId?: string, sql: Sql = db) {
  const [order] = await findOrders(sql, user, orderId?.trim().toUpperCase() ?? null, 1);
  if (!order) throw new AppError("NOT_FOUND", orderId ? `You have no order ${orderId}.` : "You have no orders yet.", 404);
  return order;
}

/** Cancels an order, as long as the food has not left the restaurant. */
export async function cancelOrder(user: User, orderId: string) {
  return transaction(async (tx) => {
    await lockUser(tx, user);
    const order = await trackOrder(user, orderId, tx);
    if (order.status === "CANCELLED") throw new AppError("ALREADY_CANCELLED", "This order is already cancelled.", 409);
    if (order.status === "OUT_FOR_DELIVERY" || order.status === "DELIVERED") {
      throw new AppError("TOO_LATE", `This order can't be cancelled because it is ${order.status}.`, 409);
    }
    await tx.query("UPDATE orders SET cancelled_at = now() WHERE id = $1 AND user_id = $2", [order.order_id, user.id]);
    return trackOrder(user, order.order_id, tx);
  });
}
