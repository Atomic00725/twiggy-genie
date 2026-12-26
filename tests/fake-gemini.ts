import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach } from "node:test";
import type { Question, Step } from "../src/lib/gemini";

type Request = Question & { model: string };
/** One scripted answer: steps, a function that makes steps from the request, an HTTP error code, or only "still here" messages. */
type Answer = Step[] | ((request: Request) => Step[] | Promise<Step[]>) | number | "silence";

/**
 * A stand-in for Gemini. It gives the scripted answers one by one, in Gemini's real streaming format,
 * so the tests can make the "AI" do wrong things on purpose, for free and always in the same way.
 */
export function useFakeGemini() {
  let server: Server;
  const fake = { script: [] as Answer[], requests: [] as Request[] };

  before(async () => {
    server = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      const request: Request = JSON.parse(Buffer.concat(chunks).toString());
      fake.requests.push(request);

      const answer = fake.script.shift() ?? 500;
      if (answer === "silence") {
        res.writeHead(200, { "content-type": "text/event-stream" });
        const stillHere = setInterval(() => res.write('event: ping\ndata: {"event_type":"ping"}\n\n'), 1_000);
        res.on("close", () => clearInterval(stillHere));
        return;
      }
      if (typeof answer === "number") {
        res.writeHead(answer).end(JSON.stringify({ error: { code: "quota_exceeded", message: "secret details" } }));
        return;
      }
      const events = toGeminiEvents(typeof answer === "function" ? await answer(request) : answer);
      res.writeHead(200, { "content-type": "text/event-stream" });
      const bytes = Buffer.from(events.map((e) => `event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join(""));
      for (let i = 0; i < bytes.length; i += 50) res.write(bytes.subarray(i, i + 50)); // cut in awkward places
      res.end("event: done\ndata: [DONE]\n\n");
    });
    await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
    process.env.GEMINI_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  beforeEach(() => {
    fake.script = [];
    fake.requests = [];
  });
  after(() => {
    server.closeAllConnections(); // also the silent ones
    server.close();
  });
  return fake;
}

/** Splits steps into the small events that the real Gemini sends. */
function toGeminiEvents(steps: Step[]) {
  const events: { event_type: string; [key: string]: unknown }[] = [{ event_type: "interaction.created" }];
  steps.forEach((step, index) => {
    const delta = (delta: object) => events.push({ event_type: "step.delta", index, delta });
    if (step.type === "function_call") {
      events.push({ event_type: "step.start", index, step: { ...step, arguments: {} } });
      delta({ type: "arguments_delta", arguments: JSON.stringify(step.arguments) });
    } else if (step.type === "model_output") {
      events.push({ event_type: "step.start", index, step: { type: "model_output" } });
      for (const word of step.content[0].text.split(/(?<= )/)) delta({ type: "text", text: word });
    } else if (step.type === "thought") {
      events.push({ event_type: "step.start", index, step: { type: "thought" } });
      delta({ type: "thought_signature", signature: step.signature });
    }
    events.push({ event_type: "step.stop", index });
  });
  events.push({ event_type: "interaction.completed", interaction: { usage: { total_input_tokens: 100, total_output_tokens: 10 } } });
  return events;
}

let calls = 0;
export const call = (name: string, args: Record<string, unknown> = {}): Step => ({ type: "function_call", id: `call_${++calls}`, name, arguments: args });
export const say = (text: string): Step => ({ type: "model_output", content: [{ type: "text", text }] });
export const think = (): Step => ({ type: "thought", signature: "signed-by-gemini" });

/** place_order with the newest confirmation id in the chat, the way a real model does it. */
export const orderNow = (request: Request): Step[] => {
  const ids = JSON.stringify(request.input).match(/conf_[0-9a-f]{32}/g) ?? [];
  return [call("place_order", { confirmation_id: ids.at(-1) })];
};
