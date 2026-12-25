// The theme lives on <html data-theme>. A script in the head sets it before the first paint,
// so a reader who chose the dark theme never sees a white flash.

import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
const KEY = "philo-theme";

/** Runs in the head, before the page is drawn. Kept as text so that the server can send it. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch(e){}`;

const listeners = new Set<() => void>();

function read(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // A browser that refuses storage still gets the theme for this visit.
  }
  for (const listener of listeners) listener();
}

/** The theme in use. On the server it is "light": the script in the head corrects it at once. */
export function useTheme(): Theme {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read,
    () => "light",
  );
}
