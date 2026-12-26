import { cookies } from "next/headers";
import { AccountForm, DemoButton } from "@/components/AccountForm";
import { Chat } from "@/components/Chat";
import { LeafMeal } from "@/components/LeafMeal";
import { Logo } from "@/components/Logo";
import { userFromToken } from "@/lib/auth";
import { viewCart } from "@/lib/cart";
import { loadSteps, toEvents } from "@/lib/chat";
import { COOKIE } from "@/lib/http";
import { listOrders } from "@/lib/orders";
import styles from "./page.module.css";

/** The only page: a welcome with a sign-up form for visitors, and the chat for people who are logged in. */
export default async function HomePage() {
  const token = (await cookies()).get(COOKIE)?.value;
  const user = token ? await userFromToken(token, "session") : undefined;

  if (user) {
    const [steps, cart, orders] = await Promise.all([loadSteps(user), viewCart(user), listOrders(user)]);
    return <Chat user={user} savedEvents={toEvents(steps)} savedCart={cart} savedOrders={orders} />;
  }
  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <Logo />
        <h1>Tell Genie what you’re craving</h1>
        <p>It searches the menus, leaves out what you can’t eat, and orders only after you say yes.</p>
        <DemoButton />
        <LeafMeal />
      </section>
      <AccountForm />
    </main>
  );
}
