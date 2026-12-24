import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

// <url-state part="readable lists in the URL (optional: the default is JSON)">
// The router's default writes arrays as JSON: `types=%5B%22thinker%22%2C%22work%22%5D`.
// These two functions write `types=thinker,work` instead. They apply to every route, and they
// keep every value a string or a list of strings: the route's zod schema does the typing.
function parseSearch(searchStr: string): Record<string, string | string[]> {
  const search: Record<string, string | string[]> = {}
  for (const [key, value] of new URLSearchParams(searchStr)) {
    search[key] = value.includes(',') ? value.split(',') : value
  }
  return search
}

function stringifySearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(search)) {
    if (value !== undefined) params.set(key, Array.isArray(value) ? value.join(',') : String(value))
  }
  const str = params.toString().replaceAll('%2C', ',')
  return str ? `?${str}` : ''
}
// </url-state>

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    parseSearch,
    stringifySearch,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
