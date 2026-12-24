import { HeadContent, Outlet, Scripts, createRootRoute, useParams } from '@tanstack/react-router'
import { DEFAULT_LANG, isLang } from '@spike/shared'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'philo-graph spike (TanStack Start)' },
    ],
    // An empty icon: no /favicon.ico request, so the measurements see no unrelated 404.
    links: [{ rel: 'icon', href: 'data:,' }],
  }),
  component: RootComponent,
  notFoundComponent: () => <p>404</p>,
})

function RootComponent() {
  // The root has no `lang` param of its own; `strict: false` reads it from whichever child matched.
  const { lang } = useParams({ strict: false })
  return (
    <html lang={isLang(lang) ? lang : DEFAULT_LANG}>
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  )
}
