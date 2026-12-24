// The address of a prototype page lives in the hash: #/<theme>/<page>?lang=es&select=kant
// So a screenshot script, a link in a pull request and the back button all work.

import { useMemo, useSyncExternalStore } from "react";
import { LANGS, type Lang } from "./data.ts";

export const THEMES = ["constellation", "editorial", "product"] as const;
export type Theme = (typeof THEMES)[number];
export type Page = "landing" | "explore";

export interface Route {
  theme: Theme | undefined;
  page: Page;
  lang: Lang;
  select: string | undefined;
}

export function parseRoute(hash: string): Route {
  const [path = "", query = ""] = hash.replace(/^#\/?/, "").split("?");
  const [theme, page] = path.split("/");
  const params = new URLSearchParams(query);
  return {
    theme: THEMES.find((name) => name === theme),
    page: page === "explore" ? "explore" : "landing",
    lang: LANGS.find((name) => name === params.get("lang")) ?? "en",
    select: params.get("select") ?? undefined,
  };
}

export function link(route: {
  theme?: Theme | undefined;
  page?: Page;
  lang: Lang;
  select?: string | undefined;
}): string {
  const path =
    route.theme === undefined ? "" : route.page === "explore" ? `${route.theme}/explore` : route.theme;
  const params = new URLSearchParams();
  if (route.lang !== "en") params.set("lang", route.lang);
  if (route.select !== undefined) params.set("select", route.select);
  const query = params.toString();
  return `#/${path}${query === "" ? "" : `?${query}`}`;
}

function subscribe(notify: () => void): () => void {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return useMemo(() => parseRoute(hash), [hash]);
}
