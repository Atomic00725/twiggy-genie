import type { getMenu, searchRestaurants } from "@/lib/catalog";
import type { Cart } from "@/lib/cart";
import type { ChatEvent } from "@/lib/chat";
import type { placeOrder, previewOrder, trackOrder } from "@/lib/orders";
import { rupees } from "@/lib/rupees";

type Result<Tool extends (...input: never[]) => Promise<unknown>> = Awaited<ReturnType<Tool>>;
export type Preview = Result<typeof previewOrder>;
export type Placed = Result<typeof placeOrder>;
export type Order = Result<typeof trackOrder>;

/** One tool call. Without a result or an error, it is still running. */
export interface ToolStep {
  id: string;
  name: string;
  input: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: string;
}

/** One message from the user, and everything Genie did and said about it. */
export interface Turn {
  question: string;
  steps: ToolStep[];
  text: string;
  error?: string;
}

/** The page is a picture of the event list: this turns the events, saved or live, into what is drawn. */
export function toTurns(events: ChatEvent[]): Turn[] {
  const turns: Turn[] = [];
  for (const event of events) {
    if (event.type === "user") turns.push({ question: event.text, steps: [], text: "" });
    const turn = turns.at(-1);
    if (!turn) continue;
    if (event.type === "text") turn.text += event.text;
    if (event.type === "error") turn.error = event.message;
    if (event.type === "tool_start") {
      turn.steps.push({ id: event.id, name: event.name, input: event.input });
      if (turn.text) turn.text += "\n"; // words before and after a tool call are separate paragraphs
    }
    if (event.type === "tool_end") {
      const step = turn.steps.find((step) => step.id === event.id);
      if (step) Object.assign(step, { result: event.result, error: event.error });
    }
  }
  return turns;
}

const WORKING: Record<string, string> = {
  search_restaurants: "Searching the menus",
  get_menu: "Reading the menu",
  add_to_cart: "Updating your cart",
  view_cart: "Checking your cart",
  preview_order: "Adding it all up",
  place_order: "Placing your order",
  track_order: "Checking your order",
  cancel_order: "Cancelling your order",
};

/** Says in plain words what a tool call did, for people who don't read JSON. */
export function describeStep({ name, input, result, error }: ToolStep): string {
  if (error?.startsWith("ASK_FIRST")) return "Stopped, because you haven’t said yes to this order";
  if (error) return `Stopped: ${error.replace(/^[A-Z_]+: /, "").split(". ")[0]}`;
  if (!result) return WORKING[name] ?? "Working";

  switch (name) {
    case "search_restaurants": {
      const { restaurants, hidden_for_safety } = result as Result<typeof searchRestaurants>;
      const found = restaurants.length === 0 ? "Found nothing that fits" : `Found dishes at ${count(restaurants.length, "restaurant")}`;
      return hidden_for_safety.count > 0 ? `${found}, hid ${count(hidden_for_safety.count, "dish", "dishes")} you can’t have` : found;
    }
    case "get_menu":
      return `Read the menu of ${(result as Result<typeof getMenu>).restaurant.name}`;
    case "add_to_cart": {
      const item = (result as Cart).items.find((item) => item.dish_id === input.dish_id);
      return item ? `Your cart now has ${item.quantity} × ${item.name}` : "Took a dish out of your cart";
    }
    case "view_cart":
      return "Checked your cart";
    case "preview_order":
      return `Made a preview for ${rupees((result as Preview).total)}`;
    case "place_order":
      return (result as Placed).status === "PLACED" ? "Placed your order" : "Stopped to ask you a second time";
    case "cancel_order":
      return "Cancelled the order";
    default:
      return "Checked your order";
  }
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const HAS_CARD = ["preview_order", "place_order", "track_order", "cancel_order"];

/** The newest tool call in this turn that deserves a card: a preview, a second question, or an order. */
export const cardOf = (turn?: Turn) => turn?.steps.findLast((step) => step.result && HAS_CARD.includes(step.name));

/** The order inside a tool's answer, if there is one. place_order wraps it, track_order and cancel_order don't. */
export const orderIn = (result?: Record<string, unknown>) => (result?.order_id ? result : result?.order) as Order | undefined;

/** Is this card still waiting for a yes? Not after the order is placed, and not if the cart changed or has a problem. */
export function waitsForYes(card: ToolStep | undefined, cart: Cart): boolean {
  if (card?.name !== "preview_order" && card?.name !== "place_order") return false;
  return card.result?.status !== "PLACED" && card.result?.total === cart.total && cart.problems.length === 0;
}
