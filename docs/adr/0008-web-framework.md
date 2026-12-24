# ADR 0008: TanStack Start for the web application

- **Status:** accepted, 2026-12-24
- **Evidence:** [`spikes/web-framework/RESULTS.md`](../../spikes/web-framework/RESULTS.md)
- **Code:** `apps/web/`

## Context

The explorer is one long-lived canvas whose state lives in the URL: the selection,
the depth, the filters, the view, the language. A shared link must reopen the same
picture. Entity pages (`/{lang}/thinkers/kant`) must exist as plain HTML. The spike
built the same slice in TanStack Start 1.170 and in Astro 7.5 with a React island.
It read the documentation of Next.js 16.5 and SvelteKit 3.7 and built neither.

## Decision

1. **TanStack Start with React 19**, built by Vite, served by its Nitro Node server.
2. **URL state is a zod schema on the route.** Links, reads and updates take their
   types from it.
3. **The explorer stays mounted** while another page shows (the keep-alive layout
   of the spike), so the WebGL context survives a visit to an entity page.
4. **Entity pages are prerendered** through Nitro's `prerender.routes`.
5. **The language is the first path segment:** `/{lang}/...`, typed.

What the spike measured, on one laptop with headless Chrome:

- **8 of 10** deliberate URL-state mistakes fail the typecheck. Astro: 7 of 10,
  with twice the hand-written code.
- The canvas mounts **once** through every flow, and a URL-state change sends
  **no** request to the server. Astro sends one for each change.
- Every entity page loads **138 kB** of client JavaScript (gzip). Astro: none.

We ran the typecheck and the ten mistakes again. The counts hold.

## Consequences

- An entity page carries the whole client application. That is acceptable for a
  local tool whose main screen is the explorer.
- One mistake still compiles: a misspelt key inside a spread updater. A typed
  helper closes it in M2.
- `<html lang>`, `hreflang` and the language switch are hand-written.
- Nitro 3 left pre-release the day before the spike. Versions are pinned.
- TanStack Start's own `prerender` option writes files that the Node server does
  not serve. We do not use it.
- The database is WebAssembly with data files. Nitro copies its package whole
  (`traceDeps`), or the built server does not find them.

## Alternatives

- **Astro with a React island.** Best entity pages. URL state is hand-written,
  and keeping the canvas alive costs a server request for each change.
- **Next.js 16** (not built). Query strings are untyped, and its server-first
  model adds concepts that a client-side explorer does not use.
- **SvelteKit 3** (not built). Query strings are untyped, and React-only graph
  libraries drop out.

## Exit

The pages and the explorer are React components that take typed props. A move
rewrites the router: the route files, and about 22 lines of URL-state code for
each route.
