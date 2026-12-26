"use client";

import { useRef, useState } from "react";
import { SHOW_PREVIEW } from "@/lib/buttons";
import type { Cart } from "@/lib/cart";
import type { ChatEvent } from "@/lib/chat";
import { readLines } from "@/lib/lines";
import type { Diet, User } from "@/lib/profile";
import { rupees } from "@/lib/rupees";
import { api } from "./api";
import { Bill } from "./Bill";
import styles from "./Chat.module.css";
import { Composer } from "./Composer";
import { SideDishes } from "./LeafMeal";
import { Logo, Wisp } from "./Logo";
import { ProfileDialog } from "./ProfileDialog";
import { TurnView } from "./Turn";
import { cardOf, orderIn, toTurns, waitsForYes, type Order } from "./turns";
import { useLiveOrders } from "./useLiveOrders";
import { speak, stopSpeaking } from "./voice";

interface Props {
  user: User;
  savedEvents: ChatEvent[];
  savedCart: Cart;
  savedOrders: Order[];
}

/** The chat with Genie, next to the live cart. */
export function Chat({ user, savedEvents, savedCart, savedOrders }: Props) {
  const [events, setEvents] = useState(savedEvents);
  const [cart, setCart] = useState(savedCart);
  const [orders, updateOrder] = useLiveOrders(savedOrders);
  const [cartError, setCartError] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const cartSheet = useRef<HTMLDialogElement>(null);

  const turns = toTurns(events);
  const canAnswer = !busy && waitsForYes(cardOf(turns.at(-1)), cart);
  const dishes = cart.items.reduce((sum, item) => sum + item.quantity, 0);

  /** Sends a message, then shows every event the moment it arrives. Who speaks to Genie also hears the answer. */
  async function send(message: string, spoken = false) {
    if (sending.current) return; // a button was pressed while the microphone was still listening
    sending.current = true;
    let finished = false;
    const newEvents: ChatEvent[] = [];
    const show = (event: ChatEvent) => {
      newEvents.push(event);
      setEvents((old) => [...old, event]);
      if (event.type === "cart") setCart(event.cart);
      if (event.type === "tool_end") {
        const order = orderIn(event.result);
        if (order) updateOrder(order);
      }
      if (event.type === "done" || event.type === "error") finished = true;
    };
    stopSpeaking();
    setBusy(true);
    setCartError("");
    show({ type: "user", text: message });
    log.current?.scrollTo({ top: 0 }); // the list is drawn from the bottom up, so 0 is the newest message
    try {
      const response = await fetch("/api/chat", { method: "POST", body: JSON.stringify({ message }) });
      if (!response.ok || !response.body) throw new Error((await response.json()).error.message);
      for await (const line of readLines(response.body)) show(JSON.parse(line));
      if (!finished) throw new Error("The connection broke before Genie was finished.");
    } catch (error) {
      show({ type: "error", message: error instanceof TypeError ? "Can’t reach Genie. Check your internet connection." : (error as Error).message });
    }
    sending.current = false;
    setBusy(false);
    const [turn] = toTurns(newEvents);
    if (spoken) speak(turn.error ?? turn.text);
  }

  function retry(question: string) {
    setEvents((old) => old.slice(0, old.findLastIndex((event) => event.type === "user")));
    send(question);
  }

  async function changeQuantity(dish_id: string, quantity: number) {
    try {
      setCart(await api<Cart>("POST", "/api/cart", { dish_id, quantity, mode: "set" }));
      setCartError("");
    } catch (error) {
      setCartError((error as Error).message);
    }
  }

  async function newChat() {
    stopSpeaking();
    await api("DELETE", "/api/chat");
    setEvents([]);
  }

  // Drawn twice: beside the chat on a wide screen, and in a pull-up sheet on a phone.
  const cartView = cart.restaurant ? (
    <Bill restaurant={cart.restaurant.name} items={cart.items} total={cart.total} onChange={changeQuantity} disabled={busy}>
      <p>Arrives in about {cart.eta_minutes} minutes</p>
      {[...cart.problems, cartError].filter(Boolean).map((problem) => (
        <p key={problem} className="error" role="alert">
          {problem}
        </p>
      ))}
      {!canAnswer && !busy && cart.problems.length === 0 && (
        <button
          className="button"
          onClick={() => {
            cartSheet.current?.close();
            send(SHOW_PREVIEW);
          }}
        >
          Order this
        </button>
      )}
    </Bill>
  ) : (
    <div className="paper">
      <h2>Your cart is empty</h2>
      <p>Whatever Genie picks for you shows up here, with the total.</p>
    </div>
  );

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <Logo />
        <button className="button quiet" onClick={newChat} disabled={busy || turns.length === 0}>
          New chat
        </button>
        <ProfileDialog user={user} />
      </header>

      <main className={styles.chat}>
        <div className={styles.log} ref={log} role="log" aria-busy={busy}>
          {turns.length === 0 ? (
            <Start user={user} onPick={send} />
          ) : (
            <ol className={styles.turns}>
              {turns.map((turn, i) => {
                const isLast = i === turns.length - 1;
                return (
                  <TurnView
                    key={i}
                    turn={turn}
                    orders={orders}
                    working={busy && isLast}
                    canAnswer={canAnswer && isLast}
                    onSend={send}
                    onEdit={() => input.current?.focus()}
                    onRetry={() => retry(turn.question)}
                  />
                );
              })}
            </ol>
          )}
        </div>
        {dishes > 0 && (
          <button className={styles.cartBar} onClick={() => cartSheet.current?.showModal()}>
            <span>
              {dishes} in your cart, {rupees(cart.total)}
            </span>
            See the cart
          </button>
        )}
        <Composer input={input} busy={busy} onSend={send} />
      </main>

      <aside className={`leaf ${styles.side}`} aria-label="Your cart">
        {cartView}
        <SideDishes />
      </aside>
      <dialog ref={cartSheet} className={`leaf ${styles.sheet}`} aria-label="Your cart">
        {cartView}
        <form method="dialog">
          <button className="button yellow">Back to the chat</button>
        </form>
      </dialog>
    </div>
  );
}

const EATS: Record<Diet, string> = {
  veg: "vegetarian dishes",
  jain: "Jain dishes",
  eggetarian: "vegetarian and egg dishes",
  nonveg: "every kind of dish",
};

/** What a new chat shows: who Genie is cooking for, and a few messages to start with. */
function Start({ user, onPick }: { user: User; onPick: (message: string) => void }) {
  const without = new Intl.ListFormat("en", { type: "disjunction" }).format(user.allergens.map((a) => a.replace("_", " ")));
  const ideas = [
    user.diet === "jain" ? "A light Jain lunch" : "Something spicy under ₹300 in 30 minutes",
    user.diet === "nonveg" ? "Chicken biryani for two" : "Dinner for two under ₹500",
    "Kuch halka chahiye, jaldi",
    "Something nice",
  ];
  return (
    <div className={styles.start}>
      <Wisp size={112} />
      <h1>Hi {user.name.split(" ")[0]}, what are you craving?</h1>
      <p>
        I’ll look for {EATS[user.diet]}
        {without && ` without ${without}`} that can reach {user.area ?? user.city}.
      </p>
      <ul>
        {ideas.map((idea) => (
          <li key={idea}>
            <button onClick={() => onPick(idea)}>{idea}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
