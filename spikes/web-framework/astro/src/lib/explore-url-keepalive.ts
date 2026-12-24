// Only used by the keep-alive variant (`PUBLIC_KEEP_CANVAS_ALIVE=1`): the same hook as
// `useExploreState`, for a page where Astro's <ClientRouter /> owns the browser history.
//
// With <ClientRouter /> a bare pushState is not enough. The router keeps its own index in
// history.state and, on Back/Forward, fetches and swaps the page of every entry it knows; an entry
// it does not know is ignored, which would leave the wrong page on screen. So every change goes
// through the router's navigate(), which fetches the explorer page from the server again and swaps
// the body around the persisted island: one HTML request per URL-state change.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import type { ExploreState } from '@spike/shared'
import { parseExploreSearch, stringifyExploreState, type UseExploreState } from './explore-url.ts'

// <keep-alive part="URL-state hook on top of Astro's ClientRouter">
let lastExploreSearch = ''

function readSearch(): string {
  // While an entity page is shown, the hidden island keeps its last state.
  if (window.location.pathname.endsWith('/explore')) lastExploreSearch = window.location.search
  return lastExploreSearch
}

function subscribe(onChange: () => void): () => void {
  // The router changes the address without a popstate event; it announces every swap instead.
  document.addEventListener('astro:after-swap', onChange)
  window.addEventListener('popstate', onChange)
  return () => {
    document.removeEventListener('astro:after-swap', onChange)
    window.removeEventListener('popstate', onChange)
  }
}

async function writeSearch(search: string, history: 'push' | 'replace'): Promise<void> {
  if (search === window.location.search || !window.location.pathname.endsWith('/explore')) return
  const { navigate } = await import('astro:transitions/client')
  await navigate(window.location.pathname + search, { history })
}

export const useExploreStateKeptAlive: UseExploreState = (serverSearch) => {
  const search = useSyncExternalStore(subscribe, readSearch, () => serverSearch)
  const state = useMemo(() => parseExploreSearch(search), [search])

  useEffect(() => void writeSearch(stringifyExploreState(parseExploreSearch(window.location.search)), 'replace'), [])

  const update = useCallback((patch: Partial<ExploreState>) => {
    void writeSearch(stringifyExploreState({ ...parseExploreSearch(window.location.search), ...patch }), 'push')
  }, [])
  return [state, update]
}
// </keep-alive>
