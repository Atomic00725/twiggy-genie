import { saysYes } from "./rules";

/** Hindi words in English letters. One of them is enough to know that a message is Hinglish. */
const HINDI_WORDS =
  /\b(hai|hain|hu|hoon|kya|kuch|kuchh|mujhe|mera|meri|mere|aap|chahiye|karo|kardo|kar|karna|karni|khana|khane|khaana|nahi|nahin|aur|bhi|wala|wali|accha|acha|thoda|jaldi|bhai|yaar|haan|theek|thik|kitna|kitne|kaunsa|batao|dikhao|mangao|mangwa|bhejo|meetha|halka|teekha|garam|sasta|sabse)\b/i;

/**
 * Which language Genie writes in. The instructions used to say "use the language of their latest message",
 * but in the evals the model sometimes answered plain English in Hinglish. So this is now decided in code.
 */
export function languageOf(messages: string[]): string {
  // "Yes, order it" is the text of a button, so a plain yes says nothing. Then the message before it counts.
  const typed = messages.findLast((message) => HINDI_WORDS.test(message) || !saysYes(message)) ?? "";
  if (HINDI_WORDS.test(typed)) return "Hinglish, which is Hindi in English letters";
  const letters = typed.replace(/[^\p{L}]/gu, "");
  return /^[a-z]*$/i.test(letters) ? "English" : "the language of their latest message";
}
