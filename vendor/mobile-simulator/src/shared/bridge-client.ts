import type { BridgeEvent, BridgeEventMessage, BridgeRequest, BridgeResponse } from "./bridge";

/** Sends a privileged request to the background worker and returns its answer. */
export function callBridge<R extends BridgeRequest>(request: R): Promise<BridgeResponse<R>> {
  return chrome.runtime
    .sendMessage({ __bridge: request })
    .then(
      (response: BridgeResponse<R> | undefined) =>
        response ?? ({ ok: false, error: "No answer from the extension." } as BridgeResponse<R>),
    )
    .catch(
      (error: unknown) =>
        ({
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        }) as BridgeResponse<R>,
    );
}

/** Listens for events the worker pushes to this page. Returns a function that stops listening. */
export function onBridgeEvent(listener: (event: BridgeEvent) => void): () => void {
  const handle = (message: unknown) => {
    const event = (message as Partial<BridgeEventMessage> | null)?.__bridgeEvent;
    if (event) listener(event);
  };
  chrome.runtime.onMessage.addListener(handle);
  return () => chrome.runtime.onMessage.removeListener(handle);
}
