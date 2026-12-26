/**
 * Talking with Genie, with what the browser already has: speech recognition to listen, and speech synthesis to talk.
 * It costs no extra question to the AI. The spoken words become a normal message, so every rule for typed ones still holds.
 */

/** The parts of the browser's speech recognition that we use. TypeScript doesn't know it yet. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: (event: { results: SpeechRecognitionResultList }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition; // its older name, and the only one that many browsers know
  }
}

const PROBLEMS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it for this page in your browser, then press it again.",
  "audio-capture": "There is no microphone on this device.",
  "no-speech": "I didn’t hear anything. Press the microphone and speak.",
  aborted: "Something interrupted the microphone. Press it and speak again.",
};
const CANT_LISTEN = "This browser can’t turn speech into text. Chrome, Edge and Safari can, or just type your message.";

/** Who says nothing new for this long has finished. It must not be too short: "Yes … but make it two" is not a "yes". */
const LONGEST_PAUSE = 1_500;

/**
 * Listens to one message. `onWords` gets everything heard so far, again and again while the person speaks.
 * `onEnd` is called once, with a problem or an empty text. Returns a function that ends the listening early.
 */
export function listen(onWords: (words: string) => void, onEnd: (problem: string) => void): () => void {
  const Recognizer = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  if (!Recognizer) {
    onEnd(CANT_LISTEN);
    return () => {};
  }
  let heard = "";
  let problem = PROBLEMS["no-speech"]; // until there are words
  let pause: ReturnType<typeof setTimeout>;
  const recognition = new Recognizer();
  recognition.lang = navigator.language.startsWith("hi") ? "hi-IN" : "en-IN";
  recognition.interimResults = true;
  // Without this, the browser stops listening at the first comma. Phones may repeat words in this mode, so they do without.
  recognition.continuous = !matchMedia("(pointer: coarse)").matches;
  recognition.onresult = ({ results }) => {
    const words = [...results].map((result) => result[0].transcript.trim()).join(" ");
    if (words === heard) return;
    heard = words;
    problem = "";
    onWords(words);
    clearTimeout(pause);
    pause = setTimeout(() => recognition.stop(), LONGEST_PAUSE);
  };
  recognition.onerror = ({ error }) => (problem = PROBLEMS[error] ?? CANT_LISTEN);
  recognition.onend = () => onEnd(problem);
  recognition.start();
  return () => recognition.stop();
}

/** Says something out loud, instead of whatever is being said now. */
export function speak(text: string): void {
  if (!window.speechSynthesis) return; // some browsers inside other apps can't talk
  stopSpeaking();
  const words = new SpeechSynthesisUtterance(asSpoken(text));
  words.lang = /\p{Script=Devanagari}/u.test(text) ? "hi-IN" : "en-IN";
  speechSynthesis.speak(words);
}

export const stopSpeaking = () => window.speechSynthesis?.cancel();

/** Text the way a person would read it out: without the stars around dish names, and "₹300" as "300 rupees". */
export const asSpoken = (text: string) => text.replaceAll("**", "").replace(/₹\s?([\d,]*\d)/g, "$1 rupees");
