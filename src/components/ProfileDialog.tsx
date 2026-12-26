import { useRef, useState, type FormEvent } from "react";
import type { User } from "@/lib/profile";
import { api } from "./api";
import styles from "./Chat.module.css";
import formStyles from "./Form.module.css";
import { ProfileFields, readProfile } from "./ProfileFields";

/** The button in the header, and the window it opens: food profile, connecting another AI app, and logging out. */
export function ProfileDialog({ user }: { user: User }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [visit, setVisit] = useState(1);

  /** New allergies can change what is allowed in the cart, so after a change the whole page is loaded again. */
  async function reloadAfter(request: Promise<unknown>) {
    try {
      await request;
      location.reload();
    } catch (error) {
      setError((error as Error).message);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    reloadAfter(api("PUT", "/api/profile", readProfile(new FormData(event.currentTarget))));
  }

  /** A new key draws the form afresh, so ticks that were never saved can't look saved the next time. */
  function forgetUnsaved() {
    setVisit(visit + 1);
    setError("");
  }

  return (
    <>
      <button className="button quiet" onClick={() => dialog.current?.showModal()}>
        Profile
      </button>
      <dialog ref={dialog} className={styles.dialog} aria-label="Your profile" onClose={forgetUnsaved}>
        <form method="dialog" className={styles.dialogHead}>
          <h2>What you eat, and where</h2>
          <button className="button quiet">Close</button>
        </form>
        <form key={visit} className={formStyles.form} onSubmit={save}>
          <ProfileFields saved={user} />
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="button">Save</button>
        </form>
        <ConnectApp />
        <button className="button quiet" onClick={() => reloadAfter(api("POST", "/api/auth/logout"))}>
          Log out
        </button>
      </dialog>
    </>
  );
}

/** Lets the user bring their own assistant: the address of our MCP server, and a token that stands for this user. */
function ConnectApp() {
  const [token, setToken] = useState("");
  const [error, setError] = useState("");

  async function create() {
    try {
      setToken((await api<{ token: string }>("POST", "/api/mcp-token")).token);
    } catch (error) {
      setError((error as Error).message);
    }
  }

  return (
    <section className={styles.connect}>
      <h2>Order from another AI app</h2>
      <p>Twiggy is also an MCP server. Claude, Cursor and others get the same 8 tools and the same safety rules as Genie.</p>
      {token ? (
        <>
          <label>
            Address
            <input readOnly value={`${location.origin}/mcp`} onFocus={(e) => e.target.select()} />
          </label>
          <label>
            Header
            <input readOnly value={`Authorization: Bearer ${token}`} onFocus={(e) => e.target.select()} />
          </label>
          <p>Copy it now, because it is shown only once. Keep it secret: it can order food as you for 60 days.</p>
        </>
      ) : (
        <button className="button quiet" onClick={create}>
          Create a token
        </button>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
