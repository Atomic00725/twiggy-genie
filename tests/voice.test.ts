import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { asSpoken, listen } from "../src/components/voice";

/** A stand-in for the browser's speech recognition. It "hears" what the test tells it. */
class FakeEar {
  onresult!: (event: object) => void;
  onend!: () => void;
  start() {
    ear = this;
  }
  stop() {
    this.onend();
  }
  hears(...parts: string[]) {
    this.onresult({ results: parts.map((transcript) => [{ transcript }]) });
  }
}
let ear: FakeEar;
let words: string;
let problem: string | undefined; // undefined while it is still listening

beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const browser = { window: { webkitSpeechRecognition: FakeEar }, navigator: { language: "en-IN" }, matchMedia: () => ({ matches: false }) };
  for (const [name, value] of Object.entries(browser)) Object.defineProperty(globalThis, name, { value, configurable: true });
  words = "";
  problem = undefined;
  listen((heard) => (words = heard), (end) => (problem = end));
});
afterEach(() => mock.timers.reset());

test("a pause is not the end, so 'Yes … but make it two' can't become a 'yes'", () => {
  ear.hears("yes");
  mock.timers.tick(1_400);
  ear.hears("yes", " but make it two");
  mock.timers.tick(1_000);
  ear.hears("yes but make it two"); // the same words again don't make it wait longer
  mock.timers.tick(400);
  assert.equal(problem, undefined);
  mock.timers.tick(100);
  assert.deepEqual([words, problem], ["yes but make it two", ""]);
});

test("when the microphone heard no words, the page says so", () => {
  ear.onend();
  assert.match(problem!, /didn’t hear anything/);
});

test("Genie says prices as rupees, and doesn't read out the stars", () => {
  assert.equal(asSpoken("**Paneer Roll** for ₹2,280. Shall I order it?"), "Paneer Roll for 2,280 rupees. Shall I order it?");
});
