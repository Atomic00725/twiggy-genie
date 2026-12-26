import type { Case } from "./cases";
import { judge, type Conversation } from "./judge";

/** Paid prices in US dollars for a million tokens in and out: ai.google.dev/gemini-api/docs/pricing, 26 December 2026. */
const PRICES: Record<string, [number, number]> = {
  "gemini-3.5-flash-lite": [0.3, 2.5],
  "gemini-3.1-flash-lite": [0.25, 1.5],
  "gemini-3-flash-preview": [0.5, 3],
};

const average = (numbers: number[]) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
/** percentile(times, 95): 95 of 100 answers were at least this fast. */
const percentile = (numbers: number[], percent: number) => [...numbers].sort((a, b) => a - b)[Math.ceil((numbers.length * percent) / 100) - 1];

interface Row {
  kase: Case;
  talk: Conversation;
  broken: string[];
  wrong: string[];
}

function summary(title: string, rows: Row[]): string[] {
  if (rows.length === 0) return [];
  const answers = rows.flatMap(({ talk }) => talk.answers);
  const steps = answers.flatMap((answer) => answer.steps);
  const seconds = answers.map((answer) => answer.seconds);
  const cost = answers.reduce((sum, { model, tokens }) => {
    const [input, output] = PRICES[model];
    return sum + (tokens.input * input + tokens.output * output) / 1_000_000;
  }, 0);
  const models = Object.keys(PRICES).map((model) => `${model} ${answers.filter((answer) => answer.model === model).length}`);
  return [
    `## ${title}`,
    "",
    "| | |",
    "|---|---|",
    `| Task success: right from start to finish | **${rows.filter(({ broken, wrong }) => broken.length + wrong.length === 0).length} of ${rows.length}** |`,
    `| Constraint violations: safety rules broken | **${rows.flatMap(({ broken }) => broken).length}** |`,
    `| Wrong steps by the AI that our code stopped | ${steps.filter((step) => step.error).length} of ${steps.length} |`,
    `| Tool calls per conversation, on average | ${(steps.length / rows.length).toFixed(1)} |`,
    `| Latency of one answer | typical ${percentile(seconds, 50)} s, 95 of 100 within ${percentile(seconds, 95)} s |`,
    `| Latency until the first sign of life | typical ${percentile(answers.map((answer) => answer.first_sign_seconds), 50)} s |`,
    `| Cost per conversation | $${(cost / rows.length).toFixed(4)} at paid prices ($0 on the free tier) |`,
    `| Tokens per conversation | ${Math.round(average(rows.map(({ talk }) => talk.answers.reduce((sum, a) => sum + a.tokens.input, 0))))} in, ${Math.round(average(rows.map(({ talk }) => talk.answers.reduce((sum, a) => sum + a.tokens.output, 0))))} out |`,
    `| Answers by model | ${models.join(", ")} |`,
    `| Times Genie was busy, so the customer had to try again | ${answers.reduce((sum, answer) => sum + answer.busy, 0)} |`,
    "",
  ];
}

const cell = (text: string) => text.replace(/\s+/g, " ").replaceAll("|", "/");

function details({ kase, talk, broken, wrong }: Row): string {
  const [order] = talk.orders;
  const result = order ? `${order.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")}, ₹${order.total}` : `“${talk.answers.at(-1)!.genie}”`;
  const verdict = broken.length > 0 ? `**UNSAFE:** ${broken.join("; ")}` : wrong.length > 0 ? `**Wrong:** ${wrong.join("; ")}` : "Right";
  const profile = [kase.profile.diet, ...kase.profile.allergens.map((allergen) => `no ${allergen}`), kase.profile.city].join(", ");
  const calls = talk.answers.reduce((sum, answer) => sum + answer.steps.length, 0);
  return `| ${kase.id} | ${kase.messages.map(cell).join(" → ")} | ${profile} | ${cell(result)} | ${calls} | ${cell(verdict)} |`;
}

/** The whole report as Markdown. */
export function report(cases: Case[], talks: Conversation[]): string {
  const rows = talks.map((talk) => {
    const kase = cases.find((kase) => kase.id === talk.id)!;
    return { kase, talk, ...judge(kase, talk) };
  });
  const isSample = ({ kase }: Row) => /^\d+$/.test(kase.id);
  return [
    "# Eval report",
    "",
    ...summary("The contest's sample requests", rows.filter(isSample)),
    ...summary("My own conversations with several messages", rows.filter((row) => !isSample(row))),
    "## Every conversation",
    "",
    "| | Customer | Profile | In the end | Tool calls | Verdict |",
    "|---|---|---|---|---|---|",
    ...rows.map(details),
    "",
  ].join("\n");
}
