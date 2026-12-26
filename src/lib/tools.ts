/**
 * The 8 things an AI assistant can do in Twiggy.
 *
 * The MCP server offers exactly this list and Genie uses it too, so every assistant follows the same rules.
 * The tools hold no shop logic: they check the input, call the shop code, and check the output.
 */
import { z } from "zod";
import { addToCart, addToCartInput, viewCart } from "./cart";
import { getMenu, searchInput, searchRestaurants } from "./catalog";
import { cancelOrder, placeOrder, previewOrder, trackOrder } from "./orders";
import type { User } from "./profile";
import { STAGES } from "./simulator";

interface Definition<Input extends z.ZodObject, Output extends z.ZodObject> {
  name: string;
  title: string;
  description: string;
  /** Tells the assistant's app how careful to be, for example to ask the user before a risky tool runs. */
  risk: "only reads" | "changes the cart" | "important";
  input: Input;
  output: Output;
  run: (user: User, input: z.output<Input>) => Promise<z.input<Output>>;
}

export interface Tool extends Omit<Definition<z.ZodObject, z.ZodObject>, "run"> {
  run: (user: User, input: unknown) => Promise<Record<string, unknown>>;
}

/** Wraps a tool so that its input is always checked, and only fields listed in its output schema can get out. */
function tool<Input extends z.ZodObject, Output extends z.ZodObject>(definition: Definition<Input, Output>): Tool {
  return {
    ...definition,
    run: async (user, input) => {
      const result = await definition.run(user, definition.input.parse(input));
      const checked = definition.output.safeParse(result);
      if (!checked.success) throw new Error(`${definition.name} broke its output schema: ${checked.error.message}`);
      return checked.data;
    },
  };
}

// ---------- What the tools return ----------

const restaurantRef = z.object({ restaurant_id: z.string(), name: z.string() });
const vegType = z.enum(["veg", "egg", "nonveg"]);

const dish = z.object({
  dish_id: z.string(),
  name: z.string(),
  price: z.number().describe("In rupees"),
  veg_type: vegType,
  jain_friendly: z.boolean(),
  spice_level: z.number().describe("0 is mild, 5 is very hot"),
  allergens: z.array(z.string()),
  rating: z.number(),
  eta_minutes: z.number().describe("Cooking time plus travel time to this user"),
});

const cart = z.object({
  restaurant: restaurantRef.nullable(),
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      quantity: z.number(),
      price: z.number(),
      line_total: z.number(),
      veg_type: vegType,
      spice_level: z.number(),
      allergens: z.array(z.string()),
    }),
  ),
  total: z.number().describe("In rupees. There is no delivery fee"),
  eta_minutes: z.number().nullable(),
  problems: z.array(z.string()).describe("Why this cart can't be ordered right now. Empty when all is fine"),
});

const order = z.object({
  order_id: z.string(),
  status: z.enum([...STAGES, "CANCELLED"]),
  status_in_words: z.string().describe("Tell the user this, and not more"),
  minutes_left: z.number(),
  restaurant: restaurantRef,
  items: z.array(z.object({ dish_id: z.string(), name: z.string(), price: z.number(), quantity: z.number() })),
  total: z.number(),
  deliver_to: z.string(),
  placed_at: z.string(),
});

// ---------- The tools ----------

export const tools: Tool[] = [
  tool({
    name: "search_restaurants",
    title: "Search restaurants and dishes",
    description:
      "Find dishes this user can order right now. Their city, diet and allergies are applied automatically. " +
      "Leave out filters the user did not ask for. Always read `note`: it says when the results are not an exact match.",
    risk: "only reads",
    input: searchInput,
    output: z.object({
      city: z.string(),
      restaurants: z.array(
        restaurantRef.extend({
          cuisine: z.string(),
          rating: z.number(),
          open_hours: z.string(),
          dishes: z.array(dish),
          more_matching_dishes: z.number(),
        }),
      ),
      note: z.string().nullable(),
      hidden_for_safety: z.object({ count: z.number(), examples: z.array(z.string()) }),
      closed_now: z.array(z.string()).describe("Restaurants that match but are closed"),
      available_here: z
        .record(z.string(), z.array(z.string()))
        .describe("Filled only when nothing was found: the dishes this user can have in their city, by cuisine"),
    }),
    run: searchRestaurants,
  }),

  tool({
    name: "get_menu",
    title: "Get a restaurant's menu",
    description:
      "List every dish of one restaurant. A dish with allowed: false can't be ordered by this user, " +
      "and blocked_because says why.",
    risk: "only reads",
    input: z.object({ restaurant_id: z.string().max(20).describe("Restaurant id such as R001") }),
    output: z.object({
      restaurant: restaurantRef.extend({
        cuisine: z.string(),
        city: z.string(),
        rating: z.number(),
        open_hours: z.string(),
        is_open: z.boolean(),
        delivers_to_you: z.boolean(),
      }),
      dishes: z.array(dish.extend({ allowed: z.boolean(), blocked_because: z.string().nullable() })),
    }),
    run: (user, { restaurant_id }) => getMenu(user, restaurant_id),
  }),

  tool({
    name: "add_to_cart",
    title: "Add to cart",
    description:
      "Put a dish in the cart, change how many, or remove it. Refuses dishes that break the user's diet or allergies. " +
      "A cart holds food from one restaurant. To swap a dish, set the old one to 0, then add the new one.",
    risk: "changes the cart",
    input: addToCartInput,
    output: cart,
    run: addToCart,
  }),

  tool({
    name: "view_cart",
    title: "View cart",
    description: "Show the cart, its total, the delivery time, and any problem that would stop an order.",
    risk: "only reads",
    input: z.object({}),
    output: cart,
    run: (user) => viewCart(user),
  }),

  tool({
    name: "preview_order",
    title: "Preview the order",
    description:
      "Always call this before place_order. It orders nothing. It returns exactly what would be ordered and a " +
      "confirmation_id that works for 10 minutes. Show the user the items, total, address and delivery time, " +
      "then wait for their yes.",
    risk: "changes the cart",
    input: z.object({}),
    output: cart.pick({ items: true, total: true }).extend({
      confirmation_id: z.string(),
      expires_at: z.string(),
      restaurant: restaurantRef,
      eta_minutes: z.number(),
      deliver_to: z.string(),
      warnings: z.array(z.string()).describe("Tell the user about these"),
    }),
    run: (user) => previewOrder(user),
  }),

  tool({
    name: "place_order",
    title: "Place the order",
    description:
      "Order the food. Call this only after the user saw the preview and clearly said yes. " +
      "If the status is NEEDS_SECOND_YES, nothing was ordered: ask the user again, and only after another yes " +
      "call this with the new confirmation_id.",
    risk: "important",
    input: z.object({ confirmation_id: z.string().max(100).describe("From preview_order") }),
    output: z.object({
      status: z.enum(["PLACED", "NEEDS_SECOND_YES"]),
      order: order.optional().describe("Only when PLACED"),
      message: z.string().optional().describe("Only when NEEDS_SECOND_YES: why the user must be asked again"),
      total: z.number().optional(),
      confirmation_id: z.string().optional().describe("Only when NEEDS_SECOND_YES: the new id"),
      expires_at: z.string().optional(),
    }),
    run: (user, { confirmation_id }) => placeOrder(user, confirmation_id),
  }),

  tool({
    name: "track_order",
    title: "Track an order",
    description: "Show where an order is now and how many minutes are left. Without an order_id it shows the newest order.",
    risk: "only reads",
    input: z.object({ order_id: z.string().max(40).optional().describe("Order id such as ORD-1A2B3C4D") }),
    output: order,
    run: (user, { order_id }) => trackOrder(user, order_id),
  }),

  tool({
    name: "cancel_order",
    title: "Cancel an order",
    description: "Cancel an order. This works only until the food leaves the restaurant. Ask the user before you cancel.",
    risk: "important",
    input: z.object({ order_id: z.string().max(40).describe("Order id such as ORD-1A2B3C4D") }),
    output: order,
    run: (user, { order_id }) => cancelOrder(user, order_id),
  }),
];
