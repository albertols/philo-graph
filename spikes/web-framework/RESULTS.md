# Web framework spike: results

**Recommendation: adopt TanStack Start.** Its keep-alive variant holds one canvas mount through
every tested flow without a server request, and its router type-checks URL state. The cost is
138 kB of gzipped JavaScript on each entity page, where Astro sends none.

Astro is the better choice only if entity pages matter more than the explorer.

## Method

Both candidates implement the same slice with one zod schema, one Hono API and byte-identical
React components. A stand-in `<GraphCanvas>` counts its mounts in `sessionStorage`. Playwright
drives production builds in headless Chrome 159. The fixture has 3 entities in 3 languages.

One laptop (Apple M6, Node 22.23.5) measured on 2026-12-24 under other load. Timing medians
moved by up to a third between three pipeline runs. [`results.json`](results.json) holds every
number; [`README.md`](README.md) reproduces them. Next.js and SvelteKit are **not built**: the
documentation is their only source.

## Findings

1. **Canvas mounts.** Five URL-state changes never remount the canvas, in either candidate.
   Leaving the explorer for an entity page and returning remounts it in both. A keep-alive
   variant of each holds one mount through every flow. TanStack Start needs 6 more lines and no
   server request. Astro needs 52 more lines, and each URL-state change then fetches the page
   from the server again.
2. **Typed URL state.** TanStack Start derives the types of links, reads and updates from the
   route's zod schema. One mistake gets through: a misspelt key inside a spread updater. Astro has
   no typed query strings, so a hand-written helper carries the types.
3. **Entity pages.** Both candidates prerender all 9 entity pages. Both Node servers and a plain
   static file server serve those files. Both render the explorer on the Node server.
4. **i18n.** TanStack Start offers a typed `lang` parameter, Astro an `i18n` config and
   `Astro.currentLocale`. `<html lang>`, hreflang links and the language switcher are
   hand-written in both.
5. **Friction.** TanStack Start's own `prerender` option writes files that its Nitro server does
   not serve. Nitro's `prerender.routes` option works. `astro check` refuses TypeScript 7, so an
   experimental content mapper type-checks `.astro` files.

## Where each one loses

- **TanStack Start:** each entity page loads the whole client app. Nitro 3 left pre-release one
  day before this spike. Readable array parameters need a custom serializer.
- **Astro:** URL state is hand-written, and only links built through the helper are checked.
  The keep-alive variant costs one server request per URL-state change.
- **Next.js (not built):** the framework does not type the query string. Its server-first
  routes add concepts that a client-side explorer does not use.
- **SvelteKit (not built):** search parameters are untyped strings. React-only libraries drop
  out, and version 3 is under three months old.

## Numbers

| Measure | TanStack Start | Astro |
| :-- | --: | --: |
| Canvas mounts after 5 URL-state changes | 1 | 1 |
| after explorer, entity page, back by link | 2 | 2 |
| then entity page again, browser Back | 3 | 3 (2 with bfcache on) |
| after a language switch in the explorer | 1 | 2 |
| Keep-alive variant: mounts after all of these | 1 | 1 |
| Keep-alive variant: HTML requests for 5 changes | 0 | 5 |
| Click until the URL changes, median of 5 | 29 ms | 30 ms |
| the same in the keep-alive variant | 29 ms | 314 ms |
| Deliberate mistakes that fail the typecheck | 8 of 10 | 7 of 10 |
| Lines of URL-state code (keep-alive adds) | 22 (+6) | 48 (+52) |
| Entity pages prerendered, with name, text, `lang`, hreflang | 9 of 9 | 9 of 9 |
| Node server serves the prerendered file | yes | yes |
| Client JS, gzip, `/en/explore` | 138,267 B | 94,509 B |
| Client JS, gzip, `/en/thinkers/kant` | 138,469 B | 0 B |
| the same in the keep-alive variant | 138,485 B | 6,630 B |
| Cold dev start to first 200, median of 5 | 752 ms | 791 ms |
| Production build, 9 entity pages, median of 5 | 779 ms | 532 ms |
| Build with 1,509 generated entity pages, median of 3 | 2,141 ms | 1,170 ms |
| Version, release date | 1.170.3, 2026-12-23 | 7.5.3, 2026-12-21 |
| Stable releases since 2026-09-24 | 15 | 22 |

- **Mounts:** one count per fresh browser context. Playwright switches the back/forward cache off.
- **314 ms:** the server answers that URL in 1.7 ms. Astro's router changes the URL inside
  `document.startViewTransition`. Reduced motion gives 315 ms. Headed browsers are not measured.
- **Client JS:** every JavaScript response of a cold load until network idle, gzip level 9
  computed by the script. Neither Node server compresses.
- **Lines:** non-blank, non-comment lines between markers. Both candidates also share a 22-line
  schema. 15 of the 22 TanStack Start lines are the optional serializer.
- **Other releases:** nitro 3.0.26122300 (2026-12-23), next 16.5.3 (2026-12-17, 17 releases),
  @sveltejs/kit 3.7.0 (2026-12-22, 17 releases, 3.0.0 on 2026-10-01).

### Smallest type-safety example

```tsx
// TanStack Start
<Link to="/$lang/explore" params={{ lang: 'en' }} search={{ depht: 'deep' }} />
// error TS2353: Object literal may only specify known properties, and 'depht' does not exist in type 'ParamsReducerFn<…>'
<Link to="/$lang/explore" params={{ lang: 'en' }} search={{ depth: 'profound' }} />
// error TS2322: Type '"profound"' is not assignable to type '"deep" | "intro" | "medium" | undefined'.
navigate({ search: (prev) => ({ ...prev, veiw: 'timeline' }) })   // compiles

// Astro
<a href={exploreHref('en', { depht: 'deep' })} />                 // the hand-written helper
// error TS2561: Object literal may only specify known properties, but 'depht' does not exist in type '{ sel?: string | undefined; depth?: … }'
<a href={getRelativeLocaleUrl('en', 'explorer')} />               // Astro's helper, wrong route: compiles
```

All cases: `tanstack-start/typo-checks/`, `astro/typo-checks/`, run with `pnpm typecheck:typos`.

### Prerender plus Node server

```ts
// tanstack-start/vite.config.ts (default variant); run: node .output/server/index.mjs
plugins: [tanstackStart(), nitro({ prerender: { routes: pages, crawlLinks: false, failOnError: true } }), viteReact()]

// astro/astro.config.mjs; run: node dist/server/entry.mjs
adapter: node({ mode: 'standalone' })   // pages prerender by default; the explorer sets `prerender = false`
// src/pages/[lang]/thinkers/[slug].astro lists the entity pages in getStaticPaths()
```

With `PRERENDER_WITH=start` the TanStack Start server renders each entity page again per request.

### Typecheck and build

Both pass with TypeScript 7.1.2.

- `tanstack-start`: `pnpm typecheck` exits 0; `tsc --noEmit -p tsconfig.json` prints nothing.
  `pnpm build` exits 0 and ends with `[nitro] ✔ You can preview this build using npx vite preview`.
- `astro`: `pnpm typecheck` exits 0; `astro sync && tsc --noEmit --runExternalCode -p tsconfig.json`
  ends with `[types] Generated 24ms`. `pnpm build` exits 0 and ends with `[build] Complete!`.

### Not built: assessed from the documentation

| Criterion | Next.js 16.5, App Router | SvelteKit 3.7 |
| :-- | :-- | :-- |
| Typed URL state | `typedRoutes` checks the path of a link. Query values are `string \| string[] \| undefined`. | Path params are typed; a matcher accepts a Standard Schema. Query values are strings. |
| Layout persistence | A layout keeps its state on navigation. With `cacheComponents`, a hidden route keeps state but re-runs effects. | Components are not recreated on navigation within a route. Across routes: not stated in the pages read. |
| Prerender plus Node server | `generateStaticParams` and `next start`. | `prerender = true` with `entries()`, and `adapter-node`. |
| i18n routing | None in the App Router: an `app/[lang]` folder, `proxy.js` and dictionaries by hand, or a library. | None built in: `[[lang]]`, the `reroute` hook, `%lang%` in `handle`. Paraglide is an official add-on. |
| Leaving React | not applicable | The WebGL library works unchanged. React-only libraries (reagraph, react-three-fiber) and the React code do not. |

Sources and full wording: `notBuilt` in `results.json`.

### Not measured

- A real WebGL context: the cost of a remount, and whether Chrome keeps such a page in bfcache.
- Any browser other than headless Chrome 159.
- Build time with real content. The 1,509 generated pages are small and identical.
- Hosting the explorer as static files only.
