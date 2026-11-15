import { afterEach, beforeEach, expect, test, vi } from "vitest";

const settings = { inline: { enabled: true, hosts: ["allowed.example"] } };
vi.mock("@/storage/simulator-store", () => ({
  readSettings: vi.fn(async () => settings),
}));

import { allowedCaller } from "./bridge";

const EXT_ID = "ext-123";
const EXT_URL = "chrome-extension://ext-123/";

beforeEach(() => {
  vi.stubGlobal("chrome", {
    runtime: { id: EXT_ID, getURL: (path: string) => EXT_URL + path },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("a request from another extension is refused", async () => {
  const sender = {
    id: "other-ext",
    url: EXT_URL + "simulator.html",
  } as chrome.runtime.MessageSender;
  expect(await allowedCaller(sender)).toBe(false);
});

test("a request from the extension's own page is allowed", async () => {
  const sender = { id: EXT_ID, url: EXT_URL + "simulator.html" } as chrome.runtime.MessageSender;
  expect(await allowedCaller(sender)).toBe(true);
});

test("a site on the allow list is allowed", async () => {
  const sender = {
    id: EXT_ID,
    url: "https://allowed.example/page",
    tab: { id: 1, url: "https://allowed.example/page" },
  } as chrome.runtime.MessageSender;
  expect(await allowedCaller(sender)).toBe(true);
});

test("a site not on the allow list is refused", async () => {
  const sender = {
    id: EXT_ID,
    url: "https://evil.example/page",
    tab: { id: 2, url: "https://evil.example/page" },
  } as chrome.runtime.MessageSender;
  expect(await allowedCaller(sender)).toBe(false);
});
