import { AppError } from "./errors";
import { readLines } from "./lines";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";

/** Tried in this order. The free tier allows each model only a few questions a minute, and some are often overloaded. */
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3-flash-preview"];
const LONGEST_WAIT_MS = 10_000; // a normal answer takes 1 to 3 seconds

/** A model that failed is skipped for a minute, so it can't slow down every step of a chat. */
const restingUntil = new Map<string, number>();
const isAwake = (model: string) => (restingUntil.get(model) ?? 0) < Date.now();

type Text = { type: "text"; text: string }[];

/**
 * A chat is a list of steps, in Gemini's own format. Gemini remembers nothing between calls,
 * so we keep the steps and send them all back every time, exactly as they came.
 */
export type Step =
  | { type: "user_input"; content: Text }
  | { type: "thought"; signature?: string } // Gemini's private notes; it wants them back unchanged
  | { type: "function_call"; id: string; name: string; arguments: Record<string, unknown> }
  | { type: "function_result"; call_id: string; name: string; result: Text; is_error?: boolean }
  | { type: "model_output"; content: Text };

export interface Question {
  system_instruction: string;
  input: Step[];
  tools: { type: "function"; name: string; description: string; parameters: object }[];
}

export interface Answer {
  steps: Step[];
  model: string;
  tokens: { input: number; output: number };
}

/** Asks Gemini and passes on the reply's words as they arrive. If one model can't answer, the next one is tried. */
export async function askGemini(question: Question, onText: (text: string) => void): Promise<Answer> {
  const awake = MODELS.filter(isAwake);
  for (const model of awake.length > 0 ? awake : MODELS) {
    let started = false;
    try {
      return await askModel(model, question, (text) => {
        started = true;
        onText(text);
      });
    } catch (error) {
      console.warn(`${model} did not answer:`, error instanceof Error ? error.message : error);
      restingUntil.set(model, Date.now() + 60_000);
      if (started) break; // half a reply is already on the screen, and another model would start it again
    }
  }
  throw new AppError("AI_BUSY", "Genie's AI is busy right now. Please try again in a minute.", 503);
}

async function askModel(model: string, question: Question, onText: (text: string) => void): Promise<Answer> {
  const response = await fetch(process.env.GEMINI_URL ?? GEMINI_URL, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    body: JSON.stringify({ model, ...question, stream: true, store: false }),
    signal: AbortSignal.timeout(LONGEST_WAIT_MS),
  });
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);

  // The answer arrives in small events: a step starts, grows piece by piece, and stops.
  const steps: Step[] = [];
  const callInputs: string[] = []; // the JSON text of each tool call's input
  for await (const line of readLines(response.body)) {
    if (!line.startsWith("data: {")) continue;
    const event = JSON.parse(line.slice("data: ".length));

    if (event.event_type === "step.start") steps[event.index] = event.step;
    if (event.event_type === "step.delta") {
      const step = steps[event.index];
      const { delta } = event;
      if (delta.type === "text" && step.type === "model_output") {
        step.content = [{ type: "text", text: (step.content?.[0]?.text ?? "") + delta.text }];
        onText(delta.text);
      }
      if (delta.type === "arguments_delta") callInputs[event.index] = (callInputs[event.index] ?? "") + delta.arguments;
      if (delta.type === "thought_signature" && step.type === "thought") step.signature = delta.signature;
    }
    if (event.event_type === "error") throw new Error(event.error.message);
    if (event.event_type === "interaction.completed") {
      steps.forEach((step, i) => {
        if (step.type === "function_call" && callInputs[i]) step.arguments = JSON.parse(callInputs[i]);
      });
      const useful = steps.filter((step) => step.type !== "model_output" || step.content);
      if (useful.every((step) => step.type === "thought")) throw new Error("empty answer");
      const { total_input_tokens = 0, total_output_tokens = 0, total_thought_tokens = 0 } = event.interaction.usage ?? {};
      return { steps: useful, model, tokens: { input: total_input_tokens, output: total_output_tokens + total_thought_tokens } };
    }
  }
  throw new Error("the answer stopped halfway");
}
