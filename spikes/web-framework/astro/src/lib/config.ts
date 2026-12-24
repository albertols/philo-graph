/** Where the Hono API listens. Used at build time (prerendering) and by the Node server. */
export const API_BASE: string = import.meta.env.PUBLIC_API_BASE ?? 'http://127.0.0.1:4300'
/** Absolute origin for hreflang links, which must be absolute URLs. */
export const SITE_ORIGIN: string = import.meta.env.PUBLIC_SITE_ORIGIN ?? 'https://philo-graph.example'
/**
 * Build-time switch for the second measurement. Off (default): a plain multi-page site, the
 * idiomatic structure. On: Astro's <ClientRouter /> navigates without full page loads and the
 * explorer island is marked `transition:persist` on every page, so that it can survive a visit
 * to an entity page. Build with `PUBLIC_KEEP_CANVAS_ALIVE=1 pnpm build`.
 */
export const KEEP_CANVAS_ALIVE: boolean = import.meta.env.PUBLIC_KEEP_CANVAS_ALIVE === '1'
