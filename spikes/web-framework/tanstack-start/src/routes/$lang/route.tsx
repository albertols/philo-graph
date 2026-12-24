import { Link, Outlet, createFileRoute } from '@tanstack/react-router'
import { LANGS, UI, isLang } from '@spike/shared'
import { ExplorerScreen } from '../../components/ExplorerScreen'
import { KEEP_CANVAS_ALIVE } from '../../lib/config'

export const Route = createFileRoute('/$lang')({
  // Returning `false` makes the route not match, so `/de/explore` is a 404.
  // After this, `params.lang` is typed 'en' | 'es' | 'fr' in every child route.
  params: {
    parse: ({ lang }) => (isLang(lang) ? { lang } : false),
  },
  component: LangLayout,
})

function LangLayout() {
  const { lang } = Route.useParams()
  return (
    <>
      <nav aria-label={UI[lang].language}>
        {LANGS.map((l) => (
          // Same route, other language, same URL state.
          <Link key={l} to="." params={{ lang: l }} search={true} hrefLang={l} data-testid={`lang-${l}`}>
            {l === lang ? <strong>{l}</strong> : l}{' '}
          </Link>
        ))}
      </nav>
      {KEEP_CANVAS_ALIVE && <ExplorerScreen keepAlive />}
      <Outlet />
    </>
  )
}
