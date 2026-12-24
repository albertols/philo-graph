# Spike: web framework

The same thin slice built twice, TanStack Start and Astro with React islands, plus the scripts
that measured them. Findings are in [RESULTS.md](RESULTS.md), every number in
[results.json](results.json).

```
shared/          zod schemas (entity, explorer URL state), API client, UI strings
api/             Hono API on :4300, 3 entities in 3 languages from data/entities.json
tanstack-start/  candidate A: @tanstack/react-start 1.170, Nitro 3 node server
astro/           candidate B: Astro 7.5, @astrojs/react island, @astrojs/node standalone
measure/         measurement scripts (playwright-core driving the installed Google Chrome)
```

`GraphCanvas.tsx` and `ExplorerView.tsx` are byte-identical in both candidates
(`node measure/check-identical.mjs`).

## Requirements

- Node 22, pnpm 12, macOS or Linux.
- Google Chrome installed. The scripts drive it headless; no browser is downloaded.
- Free ports: 4300 and 4301 (API), 4311 and 4312 (TanStack Start), 4320 and 4321 (Astro),
  4330 (static files).
- Network access to registry.npmjs.org for the install and for `maturity.mjs`.

## 1. Install

Install each directory on its own; there is no workspace.

pnpm 12 exits with `ERR_PNPM_IGNORED_BUILDS` when an install script is not approved.
`--allow-build=esbuild` approves the one script these packages need. `--ignore-workspace` ignores
the file that would store the approval, so pass the flag every time.

```sh
cd spikes/web-framework
for d in shared api tanstack-start astro measure; do
  (cd "$d" && pnpm install --ignore-workspace --frozen-lockfile --allow-build=esbuild) || break
done
```

## 2. Start the API

Both candidates read from the API when they render and when they build. Keep it running in its
own terminal.

```sh
cd api && pnpm start          # http://127.0.0.1:4300/api/entities?lang=en
```

## 3. Run every measurement

```sh
cd measure && node run-all.mjs
```

The run takes about four minutes. The script:

- builds each candidate in every variant, and starts and stops the production servers itself;
- writes `../results.json`, with the hand-written parts copied from `measure/assessments.json`;
- keeps the raw output of each step in `measure/out/`;
- leaves both candidates built in their default variant;
- exits with 1 if a typecheck, a browser flow or the HTML check fails.

## 4. Single steps

Typecheck and build (run inside `tanstack-start/` or `astro/`):

```sh
pnpm typecheck                # must pass
pnpm typecheck:typos          # the deliberate mistakes; expected to fail with exit code 2
pnpm build
PORT=4311 HOST=127.0.0.1 pnpm start      # TanStack Start: node .output/server/index.mjs
PORT=4321 HOST=127.0.0.1 pnpm start      # Astro:          node dist/server/entry.mjs
pnpm dev                      # TanStack Start on :4312, Astro on :4320
```

Under an AI coding agent, `astro dev` moves itself to the background. `pnpm dev --ignore-lock`
keeps it in the foreground. `pnpm exec astro dev stop` ends a backgrounded server.

Measure a running production server from inside `measure/`. For Astro, use
`http://127.0.0.1:4321` and the `astro` paths.

```sh
node mounts.mjs http://127.0.0.1:4311 tanstack-start      # canvas mount counts, all flows
node html-check.mjs http://127.0.0.1:4311                  # entity HTML as a crawler sees it
node js-size.mjs http://127.0.0.1:4311 /en/explore /en/thinkers/kant
node prerender-check.mjs http://127.0.0.1:4311 ../tanstack-start/.output/public/fr/thinkers/plato/index.html /fr/thinkers/plato
node prerender-check.mjs http://127.0.0.1:4321 ../astro/dist/client/fr/thinkers/plato.html /fr/thinkers/plato
node static-server.mjs ../astro/dist/client 4330           # prerendered files without the framework's server
```

These scripts start what they need themselves:

```sh
node timing.mjs dev tanstack-start 5     # cold dev start to first 200 on /en/explore
node timing.mjs build astro 5            # cold production build
node scale-build.mjs 500 3               # three builds each with 1,509 generated entity pages
node count-loc.mjs                       # lines of URL-state code
node maturity.mjs                        # release dates and counts from npm
```

## Variants

| Set when | Variable | Effect |
| --- | --- | --- |
| building `tanstack-start` | `VITE_KEEP_CANVAS_ALIVE=1` | explorer rendered in the `$lang` layout and hidden on other routes |
| building `astro` | `PUBLIC_KEEP_CANVAS_ALIVE=1` | `<ClientRouter />` and `transition:persist` on the island |
| building `tanstack-start` | `PRERENDER_WITH=start` | TanStack Start's own `prerender` option in place of Nitro's `prerender.routes` |
| running `mounts.mjs` | `BFCACHE=1` | leaves Chrome's back/forward cache on (Playwright switches it off) |
| running `mounts.mjs` | `REDUCED_MOTION=1` | emulates `prefers-reduced-motion: reduce` |
| starting the API | `EXTRA_ENTITIES=500` | adds generated entities (used by `scale-build.mjs` on :4301) |

Example: `VITE_KEEP_CANVAS_ALIVE=1 pnpm build`, then start the server and run `mounts.mjs` again.

## Where to look

- URL state: `shared/src/explore-state.ts` (schema), `tanstack-start/src/routes/$lang/explore.tsx`
  and `src/router.tsx`, `astro/src/lib/explore-url.ts`. The counted lines are between
  `<url-state>` markers.
- Deliberate type mistakes: `tanstack-start/typo-checks/url-state-typos.tsx`,
  `astro/typo-checks/url-state-typos.tsx` and `.astro`.
- Prerender and Node server config: `tanstack-start/vite.config.ts`, `astro/astro.config.mjs`.
- Next.js and SvelteKit were assessed from their documentation only, not built:
  `measure/assessments.json`.
