import { createFileRoute, stripSearchParams } from '@tanstack/react-router'
import { EXPLORE_DEFAULTS, exploreStateSchema, fetchEntityList } from '@spike/shared'
import { ExplorerScreen } from '../../components/ExplorerScreen'
import { API_BASE, KEEP_CANVAS_ALIVE } from '../../lib/config'

export const Route = createFileRoute('/$lang/explore')({
  // <url-state part="validation, defaults">
  validateSearch: exploreStateSchema,
  search: { middlewares: [stripSearchParams(EXPLORE_DEFAULTS)] },
  // </url-state>
  // No `loaderDeps` on the search: URL-state changes do not run the loader again (measured: 0 API requests).
  loader: ({ params }) => fetchEntityList(API_BASE, params.lang),
  // With keep-alive the `$lang` layout renders the screen, so this route renders nothing itself.
  component: KEEP_CANVAS_ALIVE ? () => null : () => <ExplorerScreen keepAlive={false} />,
})
