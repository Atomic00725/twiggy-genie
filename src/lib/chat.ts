import type { Cart } from "./cart";
import { db } from "./db";
import type { Step } from "./gemini";
import type { User } from "./profile";

const MESSAGES_REMEMBERED = 10;

/** What the chat page hears while Genie works, one small event at a time. */
export type ChatEvent =
  | { type: "user"; text: string }
  | { type: "text"; text: string } // the next few words of Genie's reply
  | { type: "tool_start"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_end"; id: string; result?: Record<string, unknown>; error?: string }
  | { type: "cart"; cart: Cart }
  | { type: "error"; message: string }
  | { type: "done"; model: string; tokens: { input: number; output: number } };

/** Turns saved steps back into events, so an old chat and a live one are drawn by the same code. */
export function toEvents(steps: Step[]): ChatEvent[] {
  return steps.flatMap((step): ChatEvent[] => {
    switch (step.type) {
      case "user_input":
        return [{ type: "user", text: step.content[0].text }];
      case "model_output":
        return [{ type: "text", text: step.content[0].text }];
      case "function_call":
        return [{ type: "tool_start", id: step.id, name: step.name, input: step.arguments }];
      case "function_result": {
        const { text } = step.result[0];
        return [{ type: "tool_end", id: step.call_id, ...(step.is_error ? { error: text } : { result: JSON.parse(text) }) }];
      }
      case "thought":
        return [];
    }
  });
}

/** This user's chat, from their 10th-last message on, so a long chat doesn't get slower and slower. */
export async function loadSteps(user: User): Promise<Step[]> {
  const rows = await db.query<{ step: Step }>(
    `SELECT step FROM chat_steps
     WHERE user_id = $1 AND id >= coalesce(
       (SELECT id FROM chat_steps WHERE user_id = $1 AND step->>'type' = 'user_input'
        ORDER BY id DESC OFFSET $2 LIMIT 1), 0)
     ORDER BY id`,
    [user.id, MESSAGES_REMEMBERED - 1],
  );
  return rows.map((row) => row.step);
}

/** Saves several steps in one statement, so either all of them are stored or none. */
export async function saveSteps(user: User, steps: Step[]): Promise<void> {
  await db.query(
    `INSERT INTO chat_steps (user_id, step)
     SELECT $1, step FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS list(step, position) ORDER BY position`,
    [user.id, JSON.stringify(steps)],
  );
}

export async function clearChat(user: User): Promise<void> {
  await db.query("DELETE FROM chat_steps WHERE user_id = $1", [user.id]);
}
