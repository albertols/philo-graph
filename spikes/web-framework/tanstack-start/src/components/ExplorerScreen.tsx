import { Link, useMatch, useNavigate } from '@tanstack/react-router'
import { useRef } from 'react'
import type { EntitySummary, ExploreState, Lang } from '@spike/shared'
import { ExplorerView } from './ExplorerView'

interface Shown {
  lang: Lang
  state: ExploreState
  entities: readonly EntitySummary[]
}

/**
 * The explorer screen, wired to the `/$lang/explore` route from outside that route's component.
 *
 * `keepAlive` off: rendered by the route component, so it unmounts when the route is left.
 * `keepAlive` on: rendered by the `$lang` layout. Once the explorer has been visited it stays
 * mounted, hidden, while another page of the same layout is shown, and it comes back with the
 * same <GraphCanvas> instance.
 */
export function ExplorerScreen({ keepAlive }: { keepAlive: boolean }) {
  // <url-state part="read, update">
  // `match.search` is the typed state. `shouldThrow: false`: undefined when the explorer is not the current page.
  const match = useMatch({ from: '/$lang/explore', shouldThrow: false })
  const navigate = useNavigate({ from: '/$lang/explore' })
  const update = (patch: Partial<ExploreState>) => {
    void navigate({ search: (prev) => ({ ...prev, ...patch }) })
  }
  // </url-state>

  // <keep-alive part="remember the last state while another page is shown">
  const last = useRef<Shown | null>(null)
  if (match?.loaderData) {
    last.current = { lang: match.params.lang, state: match.search, entities: match.loaderData }
  }
  const shown = last.current
  if (!shown || (!match && !keepAlive)) return null
  // </keep-alive>

  return (
    <div hidden={!match} data-testid="explorer-host">
      <ExplorerView
        lang={shown.lang}
        state={shown.state}
        entities={shown.entities}
        update={update}
        entityLink={(entity, children) => (
          <Link to="/$lang/thinkers/$slug" params={{ lang: shown.lang, slug: entity.slug }} data-testid={`open-${entity.id}`}>
            {children}
          </Link>
        )}
      />
    </div>
  )
}
