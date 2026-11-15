import { Component, StrictMode, type ErrorInfo, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";

import { PortalContainerProvider } from "@/components/ui/portal-container";
import { App } from "./App";

/**
 * Shows what went wrong, instead of leaving an empty host: React removes the whole tree when an
 * error is thrown while drawing, which would otherwise look like the simulator just vanished.
 */
class Stopped extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : String(error) };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("The simulator stopped:", error, info.componentStack);
  }

  render() {
    if (this.state.message === null) return this.props.children;
    return (
      <div role="alert" className="text-foreground m-auto max-w-sm p-6 text-center text-sm">
        <p className="font-semibold">The simulator stopped.</p>
        <p className="text-muted-foreground mt-2 text-xs break-words">{this.state.message}</p>
        <p className="text-muted-foreground mt-2 text-xs">
          Reload the page, then open it again. If it happens again, tell the team this message.
        </p>
      </div>
    );
  }
}

/** Draws the full simulator into the in-page host's container, inside its shadow root. */
export function renderSimulatorIn(container: HTMLElement): Root {
  const root = createRoot(container);
  root.render(
    <StrictMode>
      <PortalContainerProvider container={container}>
        <Stopped>
          <App />
        </Stopped>
      </PortalContainerProvider>
    </StrictMode>,
  );
  return root;
}
