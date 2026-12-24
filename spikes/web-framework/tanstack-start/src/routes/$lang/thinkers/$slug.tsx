import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { DEPTHS, EntityNotFoundError, LANGS, UI, fetchEntity } from '@spike/shared'
import { API_BASE, SITE_ORIGIN } from '../../../lib/config'

export const Route = createFileRoute('/$lang/thinkers/$slug')({
  // Runs on the server for the first request (and at build time when prerendering),
  // and in the browser on client-side navigation.
  loader: async ({ params }) => {
    try {
      // In this fixture the slug equals the entity id.
      return await fetchEntity(API_BASE, params.slug, params.lang)
    } catch (err) {
      if (err instanceof EntityNotFoundError) throw notFound()
      throw err
    }
  },
  head: ({ params, loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? params.slug} · philo-graph` }],
    links: [
      { rel: 'canonical', href: `${SITE_ORIGIN}/${params.lang}/thinkers/${params.slug}` },
      ...LANGS.map((l) => ({
        rel: 'alternate',
        hrefLang: l,
        href: `${SITE_ORIGIN}/${l}/thinkers/${params.slug}`,
      })),
    ],
  }),
  component: ThinkerPage,
})

function ThinkerPage() {
  const entity = Route.useLoaderData()
  const { lang } = Route.useParams()
  return (
    <article data-testid="entity-page">
      <h1>{entity.name}</h1>
      <p>{entity.lifespan}</p>
      {DEPTHS.map((depth) => (
        <section key={depth} data-depth={depth}>
          <h2>{depth}</h2>
          <p>{entity.text[depth]}</p>
        </section>
      ))}
      <p>
        <Link to="/$lang/explore" params={{ lang }} search={{ sel: entity.id }} data-testid="back-to-explorer">
          {UI[lang].backToExplorer}
        </Link>
      </p>
    </article>
  )
}
