import { MODE } from "../mode";
import { useEffect, useState, type FormEvent } from "react";

import { InlineMessage } from "@/components/app/InlineMessage";
import { PANEL_INPUT_CLASS, Panel, PanelField, Section } from "@/components/app/Section";
import { ToggleRow } from "@/components/app/ToggleRow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { AgentStatus } from "@/background/agent-bridge";
import { deriveKey, isKey, normalizeCode } from "@/shared/agent-protocol";
import { AGENT_STATUS_KEY, STORAGE_KEYS } from "@/shared/constants";
import { sendRequest } from "@/shared/messages";
import type { Settings } from "@/shared/types";

function useAgentStatus(): AgentStatus | null {
  const [status, setStatus] = useState<AgentStatus | null>(null);
  useEffect(() => {
    // Session storage is out of reach of a website's content script, so the in-page host shows none.
    if (MODE === "inpage") return;
    void chrome.storage.session
      .get(AGENT_STATUS_KEY)
      .then((saved) => setStatus((saved[AGENT_STATUS_KEY] as AgentStatus | undefined) ?? null));
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === "session" && changes[AGENT_STATUS_KEY]) {
        setStatus((changes[AGENT_STATUS_KEY].newValue as AgentStatus | undefined) ?? null);
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, []);
  return status;
}

function usePaired(): [boolean, (key: string | null) => Promise<void>] {
  const [paired, setPaired] = useState(false);
  useEffect(() => {
    void chrome.storage.local
      .get(STORAGE_KEYS.agentKey)
      .then((saved) => setPaired(isKey(saved[STORAGE_KEYS.agentKey])));
  }, []);
  const save = async (key: string | null) => {
    if (key) await chrome.storage.local.set({ [STORAGE_KEYS.agentKey]: key });
    else await chrome.storage.local.remove(STORAGE_KEYS.agentKey);
    setPaired(key !== null);
  };
  return [paired, save];
}

const STATUS_TEXT: Record<AgentStatus["state"], string> = {
  off: "Off",
  unpaired: "Not paired yet",
  connecting: "Connecting…",
  waiting: "Waiting for the program",
  connected: "Connected",
};

/** Settings → AI agents: letting the `mcp/` program in, and pairing with it. */
export function AgentSettings({
  agents,
  onChange,
}: {
  agents: Settings["agents"];
  onChange: (agents: Settings["agents"]) => void;
}) {
  const status = useAgentStatus();
  const [paired, savePaired] = usePaired();
  const [code, setCode] = useState("");
  const [pairing, setPairing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [port, setPort] = useState(String(agents.port));

  const pair = async (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeCode(code);
    if (!normalized) {
      setError("A pairing code is 10 letters and numbers, like ABCDE-23456.");
      return;
    }
    setError(null);
    setPairing(true);
    try {
      await savePaired(await deriveKey(normalized));
      setCode("");
    } finally {
      setPairing(false);
    }
  };

  const savePort = () => {
    const value = Number(port);
    if (Number.isInteger(value) && value >= 1024 && value <= 65535)
      onChange({ ...agents, port: value });
    else setPort(String(agents.port));
  };

  const state = agents.enabled ? (status?.state ?? "connecting") : "off";

  return (
    <Section
      title="AI agents"
      description="Lets AI agents such as Cursor or Claude open pages, take screenshots, read the console, click and type, through the mobile-simulator-mcp program on this computer."
    >
      <Panel className="space-y-4 rounded-lg border-dashed shadow-none">
        <ToggleRow
          id="setting-agents"
          label="Allow AI agents"
          hint="Only the program, on 127.0.0.1 and paired with its code, can connect."
          checked={agents.enabled}
          onChange={(enabled) => onChange({ ...agents, enabled })}
        />
        {agents.enabled && (
          <>
            <p
              className="flex items-center gap-2 text-xs"
              aria-live="polite"
              data-agent-status={state}
            >
              <span
                aria-hidden
                className={cn(
                  "size-2 rounded-full",
                  state === "connected"
                    ? "bg-emerald-500"
                    : state === "waiting" || state === "unpaired"
                      ? "bg-amber-500"
                      : "bg-muted-foreground",
                )}
              />
              <span className="font-medium">{STATUS_TEXT[state]}</span>
              {status?.state === "waiting" && (
                <span className="text-muted-foreground truncate">{status.error}</span>
              )}
            </p>
            <form className="space-y-2" onSubmit={(e) => void pair(e)}>
              <PanelField
                label={paired ? "Pair again" : "Pairing code"}
                htmlFor="setting-agent-code"
              >
                <div className="flex gap-2">
                  <Input
                    id="setting-agent-code"
                    placeholder="The code the program printed"
                    autoComplete="off"
                    spellCheck={false}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className={cn(PANEL_INPUT_CLASS, "font-mono uppercase")}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="h-9"
                    disabled={pairing || !code.trim()}
                  >
                    Pair
                  </Button>
                </div>
              </PanelField>
              {error && <InlineMessage tone="error">{error}</InlineMessage>}
            </form>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <PanelField label="Port" htmlFor="setting-agent-port">
                  <Input
                    id="setting-agent-port"
                    inputMode="numeric"
                    value={port}
                    onChange={(e) => setPort(e.target.value)}
                    onBlur={savePort}
                    className={PANEL_INPUT_CLASS}
                  />
                </PanelField>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-9"
                onClick={() => void sendRequest({ type: "agent-connect" })}
              >
                Connect now
              </Button>
              {paired && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9"
                  onClick={() => void savePaired(null)}
                >
                  Unpair
                </Button>
              )}
            </div>
          </>
        )}
      </Panel>
    </Section>
  );
}
