import { z } from "zod";
import { DISH_COLUMNS, etaMinutes, type DishRow } from "./catalog";
import { db, transaction, type Sql } from "./db";
import { AppError } from "./errors";
import type { User } from "./profile";
import { whyBlocked } from "./rules";

const MAX_OF_ONE_DISH = 20;

export const addToCartInput = z.object({
  dish_id: z.string().max(20).describe("Dish id such as D0001, from search_restaurants or get_menu"),
  quantity: z.number().int().min(0).max(MAX_OF_ONE_DISH).default(1),
  mode: z
    .enum(["add", "set"])
    .default("add")
    .describe("add: put this many more in the cart. set: make the quantity exactly this; 0 removes the dish"),
  replace_cart: z
    .boolean()
    .default(false)
    .describe("true: first empty a cart that holds food from another restaurant. Ask the user before doing this"),
});

export type Cart = Awaited<ReturnType<typeof viewCart>>;

/** The user's cart with fresh prices, delivery time, and anything that would stop an order. */
export async function viewCart(user: User, sql: Sql = db) {
  const dishes = await sql.query<DishRow & { quantity: number }>(
    `SELECT ${DISH_COLUMNS}, c.quantity
     FROM cart_items c JOIN dishes d ON d.id = c.dish_id JOIN restaurants r ON r.id = d.restaurant_id
     WHERE c.user_id = $1 ORDER BY d.id`,
    [user.id],
  );
  const first = dishes.at(0);

  // Checked again here because a restaurant can close, or the user can add an allergy, after filling the cart.
  const problems = dishes.flatMap((dish) => {
    const reason = whyBlocked(dish, user);
    return reason ? [`${dish.name} can't be ordered: ${reason}.`] : [];
  });
  if (first && !first.is_open) problems.push(`${first.restaurant_name} is closed right now.`);
  if (first && first.city !== user.city) problems.push(`${first.restaurant_name} does not deliver to ${user.city}.`);

  return {
    restaurant: first ? { restaurant_id: first.restaurant_id, name: first.restaurant_name } : null,
    items: dishes.map((dish) => ({
      dish_id: dish.id,
      name: dish.name,
      quantity: dish.quantity,
      price: dish.price,
      line_total: dish.price * dish.quantity,
      veg_type: dish.veg_type,
      spice_level: dish.spice_level,
      allergens: dish.allergens,
    })),
    // Twiggy adds no delivery fee or tax, so the total is exactly the menu prices added up.
    total: dishes.reduce((sum, dish) => sum + dish.price * dish.quantity, 0),
    // The kitchen cooks the dishes side by side, so the slowest dish decides the wait.
    eta_minutes: first ? Math.max(...dishes.map((dish) => etaMinutes(dish, user))) : null,
    problems,
  };
}

/** Makes one user's cart and order changes happen one at a time, even if two requests arrive together. */
export async function lockUser(tx: Sql, user: User): Promise<void> {
  await tx.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [user.id]);
}

/** Adds a dish, changes its quantity, or removes it. Refuses anything the user must not have. */
export async function addToCart(user: User, input: z.input<typeof addToCartInput>): Promise<Cart> {
  const { quantity, mode, replace_cart, dish_id } = addToCartInput.parse(input);

  return transaction(async (tx) => {
    await lockUser(tx, user);
    const [dish] = await tx.query<DishRow>(
      `SELECT ${DISH_COLUMNS} FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id WHERE d.id = $1`,
      [dish_id.trim().toUpperCase()],
    );
    if (!dish) throw new AppError("NOT_FOUND", `There is no dish with id ${dish_id}.`, 404);

    const cart = await viewCart(user, tx);
    const alreadyIn = cart.items.find((item) => item.dish_id === dish.id)?.quantity ?? 0;
    const newQuantity = mode === "set" ? quantity : alreadyIn + quantity;

    // Taking a dish out is always allowed.
    if (newQuantity === 0) {
      await tx.query("DELETE FROM cart_items WHERE user_id = $1 AND dish_id = $2", [user.id, dish.id]);
      return viewCart(user, tx);
    }

    checkCanOrder(dish, user);
    if (newQuantity > MAX_OF_ONE_DISH) {
      throw new AppError("TOO_MANY", `You can order at most ${MAX_OF_ONE_DISH} of one dish.`);
    }
    if (cart.restaurant && cart.restaurant.restaurant_id !== dish.restaurant_id) {
      if (!replace_cart) {
        throw new AppError(
          "OTHER_RESTAURANT",
          `The cart holds food from ${cart.restaurant.name}. One order can only come from one restaurant. ` +
            "Ask the user if they want to start a new cart, then send replace_cart: true.",
          409,
        );
      }
      await tx.query("DELETE FROM cart_items WHERE user_id = $1", [user.id]);
    }

    await tx.query(
      `INSERT INTO cart_items (user_id, dish_id, quantity) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, dish_id) DO UPDATE SET quantity = $3`,
      [user.id, dish.id, newQuantity],
    );
    return viewCart(user, tx);
  });
}

function checkCanOrder(dish: DishRow, user: User): void {
  const reason = whyBlocked(dish, user);
  if (reason) throw new AppError("NOT_SAFE", `${dish.name} can't be added: ${reason}.`, 422);
  if (!dish.is_open) throw new AppError("RESTAURANT_CLOSED", `${dish.restaurant_name} is closed and can't take orders.`, 409);
  if (dish.city !== user.city) {
    throw new AppError("OUT_OF_AREA", `${dish.restaurant_name} is in ${dish.city} and can't deliver to ${user.city}.`, 422);
  }
}
