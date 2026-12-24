/** Where the Hono API listens. The loaders run on the server and in the browser, so both must reach it. */
export const API_BASE: string = import.meta.env.VITE_API_BASE ?? 'http://127.0.0.1:4300'
/** Absolute origin for hreflang links, which must be absolute URLs. */
export const SITE_ORIGIN: string = import.meta.env.VITE_SITE_ORIGIN ?? 'https://philo-graph.example'
/**
 * Build-time switch for the second measurement. Off (default): the explorer screen lives in its
 * route component, the idiomatic structure. On: the `$lang` layout hosts it and keeps it mounted
 * while another page is shown. Build with `VITE_KEEP_CANVAS_ALIVE=1 pnpm build`.
 */
export const KEEP_CANVAS_ALIVE: boolean = import.meta.env.VITE_KEEP_CANVAS_ALIVE === '1'
