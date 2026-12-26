"use client";

import styles from "@/components/Chat.module.css";
import { Wisp } from "@/components/Logo";

/** Shown when the page itself can't be made, for example because the database does not answer. */
export default function ErrorPage() {
  return (
    <main className={styles.start}>
      <Wisp size={112} />
      <h1>Twiggy didn’t load</h1>
      <p>Something went wrong on our side. Your cart and your chat are saved.</p>
      <div>
        <button className="button" onClick={() => location.reload()}>
          Try again
        </button>
      </div>
    </main>
  );
}
