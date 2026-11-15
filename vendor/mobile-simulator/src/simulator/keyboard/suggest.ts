import { NEXT_WORDS, WORDS } from "./words";

/** What the bar offers at the start of a sentence. */
const STARTERS = ["I", "The", "Thanks"];

const WORD_BEFORE_CARET = /[A-Za-z']+$/;

const bare = (word: string) => word.toLowerCase().replaceAll("'", "");

let nextWords: Map<string, string[]> | null = null;
function followers(word: string): string[] {
  nextWords ??= new Map(
    NEXT_WORDS.map((entry) => {
      const [first, rest = ""] = entry.split(":");
      return [first!, rest.split(",")];
    }),
  );
  return nextWords.get(word) ?? [];
}

/** The word the caret is at the end of, or empty after a space. */
export function currentWord(before: string): string {
  return WORD_BEFORE_CARET.exec(before)?.[0] ?? "";
}

/** Writes a suggestion the way the word being typed is written: "Hel" gets "Hello". */
function matchCase(word: string, typed: string): string {
  if (word === "i" || word.startsWith("i'")) return "I" + word.slice(1);
  if (typed.length > 1 && typed === typed.toUpperCase()) return word.toUpperCase();
  if (typed && typed[0] === typed[0]!.toUpperCase()) return word[0]!.toUpperCase() + word.slice(1);
  return word;
}

/**
 * Up to three words for the bar over the keys, best first. Mid-word they finish the word,
 * most used first, the word itself ahead when it is one ("dont" gives "don't"); after a space
 * they are the words most often written next, and at the start of a sentence a few openers.
 */
export function suggest(before: string): string[] {
  const typed = currentWord(before);
  if (!typed) {
    const previous = /([A-Za-z']+)[^A-Za-z']*$/.exec(before)?.[1];
    const endsSentence = !previous || /[.!?]\s*$/.test(before);
    if (endsSentence) return STARTERS;
    return followers(previous.toLowerCase()).map((word) => matchCase(word, ""));
  }

  const prefix = bare(typed);
  const exact: string[] = [];
  const started: string[] = [];
  for (const word of WORDS) {
    const key = bare(word);
    if (key === prefix) exact.push(word);
    else if (key.startsWith(prefix) && started.length < 3) started.push(word);
    if (exact.length && started.length >= 3) break;
  }
  return [...exact, ...started].slice(0, 3).map((word) => matchCase(word, typed));
}
