import { ORDER_IT } from "@/lib/buttons";
import { Bill } from "./Bill";
import styles from "./Chat.module.css";
import { Wisp } from "./Logo";
import { cardOf, describeStep, type Order, type Placed, type Preview, type ToolStep, type Turn } from "./turns";

interface Props {
  turn: Turn;
  working: boolean;
  canAnswer: boolean;
  onSend: (message: string) => void;
  onEdit: () => void;
  onRetry: () => void;
}

/** Draws one turn: the question, each tool call, Genie's words, and a card with the result. */
export function TurnView({ turn, working, canAnswer, onSend, onEdit, onRetry }: Props) {
  const card = working ? undefined : cardOf(turn);
  return (
    <li className={styles.turn}>
      <p className={styles.question}>{turn.question}</p>
      <div className={styles.answer} data-working={working}>
        <Wisp size={40} />
        <div className={styles.parts}>
          {turn.steps.length > 0 && (
            <ol className={styles.steps}>
              {turn.steps.map((step) => (
                <StepRow key={step.id} step={step} working={working} />
              ))}
            </ol>
          )}
          {working && !turn.text && <p className={styles.thinking}>Thinking</p>}
          <Words text={turn.text} />
          {turn.error && (
            <div className={`error ${styles.failed}`} role="alert">
              {turn.error}
              <button className="button quiet" onClick={onRetry}>
                Try again
              </button>
            </div>
          )}
          {card && <Card step={card}>{canAnswer && <Answers onSend={onSend} onEdit={onEdit} />}</Card>}
        </div>
      </div>
    </li>
  );
}

/** One tool call: a plain sentence, the tool's real name, and on a click exactly what was sent and what came back. */
function StepRow({ step, working }: { step: ToolStep; working: boolean }) {
  const state = step.result ? "done" : working && !step.error ? "running" : "stopped";
  return (
    <li data-state={state}>
      <details>
        <summary>
          {describeStep(step)} <code>{step.name}</code>
        </summary>
        <p>Genie sent</p>
        <pre>{JSON.stringify(step.input, null, 2)}</pre>
        <p>Twiggy answered</p>
        <pre>{step.error ?? JSON.stringify(step.result, null, 2)}</pre>
      </details>
    </li>
  );
}

/** Genie's words. The only formatting it uses is **bold**. */
function Words({ text }: { text: string }) {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line, i) => (
      <p key={i}>{line.split("**").map((part, j) => (j % 2 === 1 ? <strong key={j}>{part}</strong> : part))}</p>
    ));
}

/** The two ways to answer a preview. "Yes" is sent as a normal message, so it goes through the same checks as a typed one. */
function Answers({ onSend, onEdit }: Pick<Props, "onSend" | "onEdit">) {
  return (
    <div className={styles.answers}>
      <button className="button order" onClick={() => onSend(ORDER_IT)}>
        {ORDER_IT}
      </button>
      <button className="button quiet" onClick={onEdit}>
        Change something
      </button>
    </div>
  );
}

const STAMPS = {
  PLACED: "Ordered",
  ACCEPTED: "Accepted",
  PREPARING: "Cooking",
  OUT_FOR_DELIVERY: "On its way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

function Card({ step, children }: { step: ToolStep; children: React.ReactNode }) {
  if (step.name === "preview_order") {
    const { restaurant, items, total, eta_minutes, deliver_to, warnings } = step.result as Preview;
    return (
      <Bill restaurant={restaurant.name} items={items} total={total}>
        <p>
          Arrives in about {eta_minutes} minutes at {deliver_to}
        </p>
        {warnings.map((warning) => (
          <p key={warning} className="error">
            {warning}
          </p>
        ))}
        {children}
      </Bill>
    );
  }

  const placed = step.result as Placed;
  if (placed.status === "NEEDS_SECOND_YES") {
    return (
      <div className={styles.again}>
        <p>{placed.message.split(". ")[0]}.</p>
        {children}
      </div>
    );
  }

  const order = step.name === "place_order" ? placed.order : (step.result as unknown as Order);
  return (
    <Bill restaurant={order.restaurant.name} items={order.items} total={order.total} stamp={STAMPS[order.status]}>
      <p>
        {order.minutes_left > 0 ? `Arrives in about ${order.minutes_left} minutes at` : "Address:"} {order.deliver_to}
      </p>
      <p>Order number {order.order_id}</p>
    </Bill>
  );
}
