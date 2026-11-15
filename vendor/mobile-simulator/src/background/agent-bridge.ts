import { AGENT_STATUS_KEY, STORAGE_KEYS } from "@/shared/constants";
import {
  SignedChannel,
  authProof,
  isKey,
  newNonce,
  verify,
  type AgentCall,
  type AgentResult,
  type Hello,
  type Ready,
} from "@/shared/agent-protocol";
import { isAgentTool } from "@/shared/agent-tools";
import { readSettings } from "@/storage/simulator-store";

export type AgentStatus =
  | { state: "off" }
  | { state: "unpaired" }
  | { state: "connecting"; port: number }
  | { state: "waiting"; port: number; error: string }
  | { state: "connected"; port: number };

/** Run by the service worker on a call, with the tool known to exist. */
export type CallHandler = (tool: string, args: unknown) => Promise<unknown>;

/** Chrome keeps a service worker running while its socket sees traffic this often. */
const PING_MS = 20_000;
const RETRY_MS = 5000;

const setStatus = (status: AgentStatus) =>
  chrome.storage.session.set({ [AGENT_STATUS_KEY]: status }).catch(() => undefined);

/**
 * Connects the service worker to the `mcp/` program while Settings → AI agents allows it and
 * a key is paired, and keeps trying while the worker runs. Calls are checked, handled by
 * `onCall`, and answered over the same signed channel.
 */
export function startAgentBridge(onCall: CallHandler): { connectNow: () => void } {
  let socket: WebSocket | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  let generation = 0;

  const stop = () => {
    generation++;
    clearTimeout(retry);
    clearInterval(ping);
    const old = socket;
    socket = null;
    old?.close();
  };

  const connect = async () => {
    stop();
    const mine = generation;
    const { agents } = await readSettings();
    if (!agents.enabled) return setStatus({ state: "off" });
    const key = (await chrome.storage.local.get(STORAGE_KEYS.agentKey))[STORAGE_KEYS.agentKey];
    if (!isKey(key)) return setStatus({ state: "unpaired" });
    if (mine !== generation) return;
    const { port } = agents;
    void setStatus({ state: "connecting", port });

    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    socket = ws;
    let channel: SignedChannel | null = null;
    let clientNonce = "";
    let serverNonce = "";
    let failure = "The program isn't running.";

    const send = async (message: unknown) => {
      if (!channel || ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify(await channel.seal(message)));
    };

    ws.onmessage = (event) => {
      void (async () => {
        let data: unknown;
        try {
          data = JSON.parse(String(event.data));
        } catch {
          return ws.close();
        }
        if (!serverNonce) {
          const hello = data as Partial<Hello>;
          if (hello.type !== "hello" || typeof hello.nonce !== "string") return ws.close();
          serverNonce = hello.nonce;
          clientNonce = newNonce();
          const proof = await authProof(key, serverNonce, clientNonce);
          ws.send(JSON.stringify({ type: "auth", nonce: clientNonce, proof }));
          return;
        }
        if (!channel) {
          const ready = data as Partial<Ready>;
          const genuine =
            ready.type === "ready" &&
            typeof ready.proof === "string" &&
            (await verify(key, `ready:${serverNonce}:${clientNonce}`, ready.proof));
          if (!genuine) {
            failure = "Something on that port didn't prove it was paired.";
            return ws.close();
          }
          channel = new SignedChannel(key, `${serverNonce}:${clientNonce}`, "extension");
          void setStatus({ state: "connected", port });
          ping = setInterval(() => void send({ kind: "ping" }), PING_MS);
          return;
        }
        const message = await channel.open(data);
        if (message === undefined) return ws.close();
        const call = message as Partial<AgentCall>;
        if (call.kind !== "call" || typeof call.id !== "number") return;
        const id = call.id;
        let result: AgentResult;
        if (!isAgentTool(call.tool)) {
          result = { kind: "result", id, ok: false, error: `No tool is called ${call.tool}.` };
        } else {
          try {
            result = { kind: "result", id, ok: true, value: await onCall(call.tool, call.args) };
          } catch (error) {
            result = {
              kind: "result",
              id,
              ok: false,
              error: error instanceof Error ? error.message : String(error),
            };
          }
        }
        await send(result);
      })();
    };

    ws.onclose = (event) => {
      if (mine !== generation) return;
      clearInterval(ping);
      socket = null;
      if (event.code === 4003) failure = "The program refused the pairing. Pair again.";
      void setStatus({ state: "waiting", port, error: failure });
      retry = setTimeout(() => void connect(), RETRY_MS);
    };
  };

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[STORAGE_KEYS.agentKey]) return void connect();
    const settings = changes[STORAGE_KEYS.settings];
    if (!settings) return;
    const before = (settings.oldValue as { agents?: unknown } | undefined)?.agents;
    const after = (settings.newValue as { agents?: unknown } | undefined)?.agents;
    if (JSON.stringify(before) !== JSON.stringify(after)) void connect();
  });

  void connect();
  return { connectNow: () => void connect() };
}
