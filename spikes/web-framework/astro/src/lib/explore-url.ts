// Astro has no router on the client and no typed query strings, so this file is the URL-state
// layer, written by hand: query string <-> typed state, and a React hook to read and change it.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import {
  EXPLORE_DEFAULTS,
  exploreStateSchema,
  type ExploreState,
  type ExploreStateInput,
  type Lang,
} from '@spike/shared'

// <url-state part="parse, serialize, typed href">
/** `?types=thinker,work&path=plato,kant` -> typed state. zod drops unknown keys and replaces invalid values. */
export function parseExploreSearch(search: string): ExploreState {
  const raw: Record<string, string | string[]> = {}
  for (const [key, value] of new URLSearchParams(search)) {
    raw[key] = value.includes(',') ? value.split(',') : value
  }
  return exploreStateSchema.parse(raw)
}

/** Typed state -> query string. A key whose value equals its default is left out. */
export function stringifyExploreState(input: ExploreStateInput): string {
  const state = exploreStateSchema.parse(input)
  const defaults: Record<string, string | string[]> = EXPLORE_DEFAULTS
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(state)) {
    if (value === undefined || String(value) === String(defaults[key])) continue
    params.set(key, String(value))
  }
  // Arrays stringify as `a,b`; URLSearchParams escapes the comma, which is legal unescaped and reads better.
  const query = params.toString().replaceAll('%2C', ',')
  return query ? `?${query}` : ''
}

/** The only way the app builds a link to the explorer, so that link state is type-checked. */
export function exploreHref(lang: Lang, state: ExploreStateInput = {}): string {
  return `/${lang}/explore${stringifyExploreState(state)}`
}
// </url-state>

export type UseExploreState = (serverSearch: string) => [ExploreState, (patch: Partial<ExploreState>) => void]

// <url-state part="read, update (React hook)">
const listeners = new Set<() => void>()

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  window.addEventListener('popstate', onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('popstate', onChange)
  }
}

function writeSearch(search: string, how: 'pushState' | 'replaceState'): void {
  if (search === window.location.search) return
  window.history[how](window.history.state, '', window.location.pathname + search)
  for (const notify of listeners) notify()
}

/**
 * Reads the explorer state from the address bar and returns a function that changes it with
 * `history.pushState`, so there is no page load. `serverSearch` is the query string the server
 * rendered with; hydration uses it, so the first client render equals the server's HTML.
 */
export const useExploreState: UseExploreState = (serverSearch) => {
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => serverSearch,
  )
  const state = useMemo(() => parseExploreSearch(search), [search])

  // Canonical form: drop invalid values and defaults from the address bar once, without a history entry.
  useEffect(() => writeSearch(stringifyExploreState(parseExploreSearch(window.location.search)), 'replaceState'), [])

  const update = useCallback((patch: Partial<ExploreState>) => {
    writeSearch(stringifyExploreState({ ...parseExploreSearch(window.location.search), ...patch }), 'pushState')
  }, [])
  return [state, update]
}
// </url-state>
