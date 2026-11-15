import { createContext, useContext, type ReactNode } from "react";

/**
 * Where portalled pieces (dialogs, menus) are drawn. The in-page host sets its shadow container
 * here, so they keep the simulator's styles; elsewhere it is unset and they go to the body.
 */
const PortalContainer = createContext<HTMLElement | undefined>(undefined);

export function PortalContainerProvider({
  container,
  children,
}: {
  container: HTMLElement;
  children: ReactNode;
}) {
  return <PortalContainer.Provider value={container}>{children}</PortalContainer.Provider>;
}

export function usePortalContainer(): HTMLElement | undefined {
  return useContext(PortalContainer);
}
