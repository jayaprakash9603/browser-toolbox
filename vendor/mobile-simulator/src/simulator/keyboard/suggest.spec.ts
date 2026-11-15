import { describe, expect, it } from "vitest";

import { currentWord, suggest } from "./suggest";

describe("currentWord", () => {
  it("is the letters before the caret", () => {
    expect(currentWord("say hel")).toBe("hel");
    expect(currentWord("say ")).toBe("");
    expect(currentWord("don'")).toBe("don'");
  });
});

describe("suggest", () => {
  it("finishes the word, most used first", () => {
    expect(suggest("hel")).toEqual(["help", "helpful", "hello"]);
  });

  it("puts the word itself first, with its apostrophe", () => {
    expect(suggest("dont")[0]).toBe("don't");
    expect(suggest("the")[0]).toBe("the");
  });

  it("writes suggestions the way the word is being typed", () => {
    expect(suggest("Hel")[2]).toBe("Hello");
    expect(suggest("HEL")[0]).toBe("HELP");
    expect(suggest("i")[0]).toBe("I");
  });

  it("offers the next word after a space, and openers at the start of a sentence", () => {
    expect(suggest("I ")).toEqual(["have", "am", "was"]);
    expect(suggest("")).toEqual(["I", "The", "Thanks"]);
    expect(suggest("Done. ")).toEqual(["I", "The", "Thanks"]);
  });

  it("offers nothing for a word it doesn't know", () => {
    expect(suggest("qzx")).toEqual([]);
  });
});
