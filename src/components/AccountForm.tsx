"use client";

import { useState, type FormEvent } from "react";
import { api } from "./api";
import styles from "./Form.module.css";
import { ProfileFields, readProfile } from "./ProfileFields";

/** Sign up and log in. Both end with a cookie, and then the server shows the chat instead of this page. */
export function AccountForm() {
  const [isNew, setIsNew] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const login = { email: form.get("email"), password: form.get("password") };
    setBusy(true);
    setError("");
    try {
      if (isNew) await api("POST", "/api/auth/signup", { ...login, name: form.get("name"), ...readProfile(form) });
      else await api("POST", "/api/auth/login", login);
      location.reload();
    } catch (error) {
      setError((error as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className={`paper ${styles.form}`} onSubmit={submit}>
      <div className={styles.tabs}>
        <button type="button" aria-pressed={isNew} onClick={() => setIsNew(true)}>
          New here
        </button>
        <button type="button" aria-pressed={!isNew} onClick={() => setIsNew(false)}>
          Log in
        </button>
      </div>
      {isNew && (
        <label>
          Your name
          <input name="name" required maxLength={80} autoComplete="given-name" />
        </label>
      )}
      <label>
        Email
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <label>
        Password {isNew && "(at least 8 characters)"}
        <input name="password" type="password" required minLength={isNew ? 8 : 1} autoComplete={isNew ? "new-password" : "current-password"} />
      </label>
      {isNew && <ProfileFields />}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button" disabled={busy}>
        {isNew ? "Create my account" : "Log in"}
      </button>
    </form>
  );
}

/** Makes a guest account with one click, so that anyone can try Genie. */
export function DemoButton() {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  async function start() {
    setState("busy");
    try {
      await api("POST", "/api/auth/demo");
      location.reload();
    } catch {
      setState("failed");
    }
  }
  return (
    <button className="button yellow" disabled={state === "busy"} onClick={start}>
      {state === "failed" ? "That didn’t work. Try again" : "Try it without an account"}
    </button>
  );
}
