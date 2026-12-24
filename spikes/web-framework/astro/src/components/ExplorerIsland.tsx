import { LANGS, UI, type EntitySummary, type Lang } from '@spike/shared'
import { KEEP_CANVAS_ALIVE } from '../lib/config'
import { exploreHref, useExploreState } from '../lib/explore-url'
import { useExploreStateKeptAlive } from '../lib/explore-url-keepalive'
import { ExplorerView } from './ExplorerView'

// A build-time constant, so the same hook is called on every render.
const useUrlState = KEEP_CANVAS_ALIVE ? useExploreStateKeptAlive : useExploreState

export interface ExplorerIslandProps {
  lang: Lang
  entities: readonly EntitySummary[]
  /** The query string the server rendered this page with. */
  serverSearch: string
}

/** The whole explorer screen as one React island: the only part of the Astro app that is an "app". */
export default function ExplorerIsland({ lang, entities, serverSearch }: ExplorerIslandProps) {
  const [state, update] = useUrlState(serverSearch)
  return (
    <>
      {/* The language links carry the URL state, so they must live inside the island:
          HTML rendered by Astro outside it does not change when the state changes. */}
      <nav aria-label={UI[lang].language}>
        {LANGS.map((l) => (
          <a key={l} href={exploreHref(l, state)} hrefLang={l} data-testid={`lang-${l}`}>
            {l === lang ? <strong>{l}</strong> : l}{' '}
          </a>
        ))}
      </nav>
      <ExplorerView
        lang={lang}
        state={state}
        entities={entities}
        update={update}
        entityLink={(entity, children) => (
          <a href={`/${lang}/${entity.type}s/${entity.slug}`} data-testid={`open-${entity.id}`}>
            {children}
          </a>
        )}
      />
    </>
  )
}
