// The link between the extension and the `mcp/` program. Both sides hold a key made from the
// pairing code; every message is signed with it, numbered, and tied to one connection, so a
// page or another program on the computer can neither send commands nor replay old ones.
// Web Crypto only, as this runs in the service worker, the simulator page and Node.

export const DEFAULT_AGENT_PORT = 17321;

/** No 0/O or 1/I/L, so a code read off a terminal is typed right. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 10;

/** A new pairing code, `XXXXX-XXXXX`: about 49 bits of chance. */
export function newPairingCode(random: (bytes: Uint8Array) => Uint8Array = randomBytes): string {
  const bytes = random(new Uint8Array(CODE_LENGTH));
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

/** The code as typed, without spaces, dashes or case; null when it can't be one. */
export function normalizeCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== CODE_LENGTH) return null;
  return [...code].every((c) => CODE_ALPHABET.includes(c)) ? code : null;
}

function randomBytes(bytes: Uint8Array): Uint8Array {
  return crypto.getRandomValues(bytes as Uint8Array<ArrayBuffer>)
}

const encoder = new TextEncoder();

const toHex = (bytes: ArrayBuffer | Uint8Array) =>
  Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

/** The shared key, as hex, from a normalized pairing code. Slow on purpose. */
export async function deriveKey(code: string): Promise<string> {
  const base = await crypto.subtle.importKey("raw", encoder.encode(code), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: encoder.encode("mobile-simulator-mcp/1"),
      iterations: 200_000,
    },
    base,
    256,
  );
  return toHex(bits);
}

export function isKey(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

async function hmacKey(keyHex: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", fromHex(keyHex), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

export async function sign(keyHex: string, text: string): Promise<string> {
  return toHex(await crypto.subtle.sign("HMAC", await hmacKey(keyHex), encoder.encode(text)));
}

/** Checks a signature in constant time. */
export async function verify(keyHex: string, text: string, signature: string): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/.test(signature)) return false;
  return crypto.subtle.verify(
    "HMAC",
    await hmacKey(keyHex),
    fromHex(signature),
    encoder.encode(text),
  );
}

export function newNonce(): string {
  return toHex(randomBytes(new Uint8Array(16)));
}

/**
 * The handshake. The program opens with `hello` and its nonce; the extension answers `auth`
 * with its own nonce and a proof over both; the program answers `ready` with its proof. Each
 * side checks the other's, so neither talks to something that doesn't hold the key.
 */
export type Hello = { type: "hello"; nonce: string; version: 1 };
export type Auth = { type: "auth"; nonce: string; proof: string };
export type Ready = { type: "ready"; proof: string };

export const authProof = (key: string, server: string, client: string) =>
  sign(key, `auth:${server}:${client}`);
export const readyProof = (key: string, server: string, client: string) =>
  sign(key, `ready:${server}:${client}`);

/** Every message after the handshake. */
export type Envelope = { seq: number; body: string; sig: string };

export type Side = "program" | "extension";

/**
 * One direction-aware, numbered, signed connection. `seal` signs what this side sends;
 * `open` checks what the other side sent and refuses anything out of order.
 */
export class SignedChannel {
  private sent = 0;
  private received = 0;

  constructor(
    private readonly key: string,
    private readonly session: string,
    private readonly side: Side,
  ) {}

  private label(from: Side, seq: number, body: string) {
    return `${this.session}:${from}:${seq}:${body}`;
  }

  async seal(message: unknown): Promise<Envelope> {
    const seq = ++this.sent;
    const body = JSON.stringify(message);
    return { seq, body, sig: await sign(this.key, this.label(this.side, seq, body)) };
  }

  async open(raw: unknown): Promise<unknown> {
    const envelope = raw as Partial<Envelope> | null;
    if (
      typeof envelope?.seq !== "number" ||
      typeof envelope.body !== "string" ||
      typeof envelope.sig !== "string" ||
      envelope.seq !== this.received + 1
    ) {
      return undefined;
    }
    const from: Side = this.side === "program" ? "extension" : "program";
    if (!(await verify(this.key, this.label(from, envelope.seq, envelope.body), envelope.sig))) {
      return undefined;
    }
    this.received = envelope.seq;
    try {
      return JSON.parse(envelope.body) as unknown;
    } catch {
      return undefined;
    }
  }
}

/** A call from the program, and the extension's answer. */
export type AgentCall = { kind: "call"; id: number; tool: string; args: unknown };
export type AgentResult =
  | { kind: "result"; id: number; ok: true; value: unknown }
  | { kind: "result"; id: number; ok: false; error: string };
export type AgentPing = { kind: "ping" };
