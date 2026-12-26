import { useRef, useState, type FormEvent, type RefObject } from "react";
import styles from "./Chat.module.css";
import { listen, speak } from "./voice";

interface Props {
  input: RefObject<HTMLInputElement | null>;
  busy: boolean;
  onSend: (message: string, spoken: boolean) => void;
}

/** Where the customer types a message, or says it. */
export function Composer({ input, busy, onSend }: Props) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState("");
  const stopListening = useRef(() => {});

  function setText(text: string) {
    if (input.current) input.current.value = text;
  }

  function send(spoken: boolean) {
    const message = input.current?.value.trim();
    if (!message) return;
    setText("");
    setProblem("");
    onSend(message, spoken);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (listening) stopListening.current(); // this sends what was heard so far
    else if (!busy) send(false);
  }

  /** The microphone is only on after a press, because a "yes" spends money. It goes off when you stop speaking. */
  function pressMicrophone() {
    if (listening) return stopListening.current();
    speak(""); // Genie stops talking. An iPhone also needs this: a page may only talk later if it "talked" during a tap.
    setText("");
    setProblem("");
    setListening(true);
    stopListening.current = listen(setText, (problem) => {
      setListening(false);
      setProblem(problem);
      if (!problem) send(true);
    });
  }

  const action = listening ? "Stop and send" : "Speak";
  return (
    <form className={styles.composer} data-listening={listening} onSubmit={submit}>
      <input
        ref={input}
        aria-label="Message to Genie"
        placeholder={listening ? "I’m listening…" : "Paneer, not too spicy, under ₹250"}
        readOnly={listening}
        maxLength={500}
        autoComplete="off"
        enterKeyHint="send"
      />
      <button type="button" className={`button quiet ${styles.microphone}`} onClick={pressMicrophone} disabled={busy} aria-label={action} title={action}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <rect x="9" y="2" width="6" height="12.5" rx="3" fill="currentColor" stroke="none" />
          <path d="M5 11.5a7 7 0 0 0 14 0M12 18.5V22" />
        </svg>
      </button>
      <button className="button" disabled={busy}>
        Send
      </button>
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
    </form>
  );
}
