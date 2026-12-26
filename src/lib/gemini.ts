import { AppError } from "./errors";
import { readLines } from "./lines";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";

/** Tried in this order. The free tier allows each model only a few questions a minute and a day, and some are often overloaded. */
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3-flash-preview"];

/**
 * How long a model may stay silent, in each round of asking them all. An answer normally starts within 2 seconds.
 * But some questions get stuck at Google for 10 seconds and more, while the same question, sent again, is answered
 * at once. So we hang up early and ask again. Only the last round is patient: maybe everything really is that slow.
 */
const PATIENCE = [4_000, 4_000, 15_000];

/** A model that failed goes to the end of the queue for a minute, so it can't slow down every step of a chat. */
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
  const queue = [...MODELS.filter(isAwake), ...MODELS.filter((model) => !isAwake(model))];
  const attempts = PATIENCE.flatMap((patience) => queue.map((model) => ({ model, patience })));
  for (const { model, patience } of attempts) {
    let started = false;
    try {
      const answer = await askModel(model, question, patience, (text) => {
        started = true;
        onText(text);
      });
      restingUntil.delete(model); // it works again
      return answer;
    } catch (error) {
      console.warn(`${model} did not answer:`, error instanceof Error ? error.message : error);
      restingUntil.set(model, Date.now() + 60_000);
      if (started) break; // half a reply is already on the screen, and another model would start it again
    }
  }
  throw new AppError("AI_BUSY", "Genie's AI is busy right now. Please try again in a minute.", 503);
}

async function askModel(model: string, question: Question, patience: number, onText: (text: string) => void): Promise<Answer> {
  const hangUp = new AbortController();
  const silence = setTimeout(() => hangUp.abort(new Error("silent for too long")), patience);
  try {
    const response = await fetch(process.env.GEMINI_URL ?? GEMINI_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
      body: JSON.stringify({ model, ...question, stream: true, store: false }),
      signal: hangUp.signal,
    });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
    return { model, ...(await readAnswer(response.body, onText, () => silence.refresh())) };
  } finally {
    clearTimeout(silence);
  }
}

/** The answer arrives in small events: a step starts, grows piece by piece, and stops. */
async function readAnswer(body: ReadableStream<Uint8Array>, onText: (text: string) => void, onSignOfLife: () => void) {
  const steps: Step[] = [];
  const callInputs: string[] = []; // the JSON text of each tool call's input
  for await (const line of readLines(body)) {
    if (!line.startsWith("data: {")) continue;
    const event = JSON.parse(line.slice("data: ".length));
    if (event.event_type.startsWith("step.")) onSignOfLife(); // an overloaded model also sends empty "still here" messages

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
      return { steps: useful, tokens: { input: total_input_tokens, output: total_output_tokens + total_thought_tokens } };
    }
  }
  throw new Error("the answer stopped halfway");
}
