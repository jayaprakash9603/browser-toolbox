// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  SignedChannel,
  authProof,
  deriveKey,
  isKey,
  newPairingCode,
  normalizeCode,
  verify,
} from "./agent-protocol";
import { parseAgentCall } from "./agent-tools";

describe("pairing codes", () => {
  it("are 10 unambiguous characters in two groups, read back in any case or spacing", () => {
    const code = newPairingCode();
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
    expect(normalizeCode(code.toLowerCase().replace("-", " "))).toBe(code.replace("-", ""));
    expect(normalizeCode("ABCDE-1234O")).toBeNull();
    expect(normalizeCode("ABCD")).toBeNull();
  });

  it("make the same key on both sides, and a different key for another code", async () => {
    const a = await deriveKey("ABCDE23456");
    expect(isKey(a)).toBe(true);
    expect(await deriveKey("ABCDE23456")).toBe(a);
    expect(await deriveKey("ABCDE23457")).not.toBe(a);
  });
});

describe("SignedChannel", () => {
  const key = "11".repeat(32);
  const other = "22".repeat(32);

  it("passes messages from one side to the other, in order", async () => {
    const program = new SignedChannel(key, "s", "program");
    const extension = new SignedChannel(key, "s", "extension");
    const first = await program.seal({ kind: "call", id: 1 });
    const second = await program.seal({ kind: "call", id: 2 });
    expect(await extension.open(first)).toEqual({ kind: "call", id: 1 });
    expect(await extension.open(second)).toEqual({ kind: "call", id: 2 });
    expect(await program.open(await extension.seal({ kind: "result" }))).toEqual({
      kind: "result",
    });
  });

  it("refuses a replay, a changed body, another key, another connection or its own messages", async () => {
    const program = new SignedChannel(key, "s", "program");
    const sealed = await program.seal({ tool: "click" });

    const extension = new SignedChannel(key, "s", "extension");
    expect(await extension.open(sealed)).toBeDefined();
    expect(await extension.open(sealed)).toBeUndefined();

    const changed = { ...sealed, body: JSON.stringify({ tool: "reload" }) };
    expect(await new SignedChannel(key, "s", "extension").open(changed)).toBeUndefined();
    expect(await new SignedChannel(other, "s", "extension").open(sealed)).toBeUndefined();
    expect(await new SignedChannel(key, "t", "extension").open(sealed)).toBeUndefined();
    expect(await new SignedChannel(key, "s", "program").open(sealed)).toBeUndefined();
  });

  it("proves the handshake only with the right key", async () => {
    const proof = await authProof(key, "server", "client");
    expect(await verify(key, "auth:server:client", proof)).toBe(true);
    expect(await verify(other, "auth:server:client", proof)).toBe(false);
    expect(await verify(key, "auth:server:client", "nope")).toBe(false);
  });
});

describe("parseAgentCall", () => {
  it("takes arguments the tool knows and refuses others", () => {
    expect(parseAgentCall("click", { selector: "#go" })).toEqual({
      ok: true,
      args: { selector: "#go" },
    });
    expect(parseAgentCall("scroll", { to: 0.5 })).toMatchObject({ ok: true });
    expect(parseAgentCall("click", {}).ok).toBe(false);
    expect(parseAgentCall("reload", { evil: true }).ok).toBe(false);
    expect(parseAgentCall("set_zoom", { zoom: 9 }).ok).toBe(false);
  });
});
