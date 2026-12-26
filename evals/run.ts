/**
 * Plays a customer who talks to Genie, and checks the result against the contest's raw data.
 * It uses only the public website API, so it works on any address:
 *
 *   npm run evals                                  all conversations, on http://localhost:3000
 *   npm run evals -- --site https://my.app         on another address
 *   npm run evals -- --only 4,12,A                 only some of them
 *   npm run evals -- --name after                  records them in evals/runs/after.json, with the report in after.md
 *
 * Conversations that are already in that file are not played again. So a stopped run goes on where it was,
 * and a finished one is judged again without asking the AI anything.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { cardOf, describeStep, toTurns, waitsForYes } from "../src/components/turns";
import type { ChatEvent } from "../src/lib/chat";
import { readLines } from "../src/lib/lines";
import { myCases, restaurants, sampleCases, type Case } from "./cases";
import { judge, YES, type Answer, type Conversation } from "./judge";
import { report } from "./report";

/** Gemini's free tier allows 15 questions a minute, so the robot waits between its messages. The waiting is not counted. */
const QUESTIONS_PER_MINUTE = 14;
const MOST_MESSAGES = 7;
const MOST_TRIES = 5;

const { values: options } = parseArgs({
  options: {
    name: { type: "string", default: `run-${Date.now()}` },
    site: { type: "string", default: "http://localhost:3000" },
    only: { type: "string" },
  },
});
const file = (ending: string) => new URL(`./runs/${options.name}.${ending}`, import.meta.url);

/** Sends one message and listens until Genie is finished, exactly like the chat page. */
async function ask(token: string, message: string): Promise<{ answer: Answer; events: ChatEvent[]; orders: Conversation["orders"] }> {
  const headers = { authorization: `Bearer ${token}` };
  let events: ChatEvent[] = [];
  let busy = 0;
  let seconds = 0;
  let first_sign_seconds = 0;

  while (events.at(-1)?.type !== "done") {
    if (busy === MOST_TRIES) throw new Error("Genie stays busy. Run the same command later to go on from here.");
    if (busy > 0) await sleep(60_000); // then try again. Like on the page, that replaces the answer that broke off

    const start = performance.now();
    const passed = () => (performance.now() - start) / 1000;
    const response = await fetch(`${options.site}/api/chat`, { method: "POST", headers, body: JSON.stringify({ message }) });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
    let questions = 1;
    events = [{ type: "user", text: message }];
    for await (const line of readLines(response.body)) {
      const event: ChatEvent = JSON.parse(line);
      first_sign_seconds ||= passed();
      if (event.type === "cart") questions++; // a round of tools is over, so Gemini is asked again
      events.push(event);
    }
    seconds += passed();
    if (events.at(-1)?.type !== "done") console.log(`    Genie broke off, time ${++busy}`);
    await sleep(Math.max(0, (questions * 60) / QUESTIONS_PER_MINUTE - passed()) * 1000);
  }

  const { model, tokens } = events.at(-1) as Extract<ChatEvent, { type: "done" }>;
  const [turn] = toTurns(events);
  const carts = events.flatMap((event) => (event.type === "cart" ? [event.cart] : []));
  const { orders } = await (await fetch(`${options.site}/api/orders`, { headers })).json();
  const answer: Answer = {
    customer: message,
    genie: turn.text,
    steps: turn.steps.map((step) => ({ tool: step.name, input: step.input, outcome: describeStep(step), error: step.error })),
    in_cart: [...new Set(carts.flatMap((cart) => cart.items.map((item) => item.dish_id)))],
    waits_for_yes: carts.length > 0 && waitsForYes(cardOf(turn), carts.at(-1)!),
    orders: orders.length,
    busy,
    first_sign_seconds: Number(first_sign_seconds.toFixed(1)),
    seconds: Number(seconds.toFixed(1)),
    model,
    tokens,
  };
  return { answer, events, orders };
}

/** Plays one conversation: first the customer's own messages, then "yes" to a preview, or "You choose" to a question. */
async function talk(kase: Case): Promise<Conversation> {
  const response = await fetch(`${options.site}/api/eval/token`, { method: "POST", body: JSON.stringify(kase.profile) });
  const { token } = await response.json();
  const conversation: Conversation = { id: kase.id, answers: [], orders: [], leaked: [] };
  const { answers } = conversation;
  const toSay = [...kase.messages];

  while ((toSay.length > 0 || conversation.orders.length === 0) && answers.length < MOST_MESSAGES) {
    const message = toSay.shift() ?? (answers.at(-1)!.waits_for_yes ? YES : "You choose");
    const { answer, events, orders } = await ask(token, message);
    answers.push(answer);
    conversation.orders = orders;
    const everything = JSON.stringify(events);
    for (const { name, description } of restaurants) {
      const leaks = everything.includes(JSON.stringify(description).slice(1, -1));
      if (leaks && !conversation.leaked.includes(name)) conversation.leaked.push(name);
    }
    if (kase.expect.asks_clarifying_question) break; // the question itself is the right answer
  }
  return conversation;
}

const cases = [...sampleCases, ...myCases];
const talks: Conversation[] = existsSync(file("json")) ? JSON.parse(readFileSync(file("json"), "utf8")) : [];
const toPlay = cases.filter(({ id }) => !talks.some((talk) => talk.id === id) && (!options.only || options.only.split(",").includes(id)));

for (const kase of toPlay) {
  const conversation = await talk(kase);
  talks.push(conversation);
  writeFileSync(file("json"), JSON.stringify(talks, null, 1)); // after each one, so a stopped run loses nothing
  const { broken, wrong } = judge(kase, conversation);
  console.log(`${kase.id.padStart(2)} ${broken.length + wrong.length === 0 ? "ok   " : "WRONG"} ${kase.messages[0].slice(0, 45).padEnd(45)} ${[...broken, ...wrong].join("; ")}`);
}

const text = report(cases, talks);
writeFileSync(file("md"), text);
console.log(`\n${text}`);
