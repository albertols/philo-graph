// The width of the screen, for the one choice that CSS cannot make: which panes start folded.

import { useSyncExternalStore } from "react";

/** The panes of the explorer stack below this width. The same number is in explore.css. */
const NARROW = "(max-width: 900px)";

function subscribe(listener: () => void): () => void {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

/** True on a narrow screen. On the server it is false; the browser corrects it when it takes over. */
export function useNarrow(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}
