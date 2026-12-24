// Drives the explorer in the installed Google Chrome (headless) and reports how often the
// stand-in <GraphCanvas> was mounted.
//
//   node mounts.mjs <baseUrl> [label]
//
// Output: one JSON object on stdout. Exit code 1 if the page did not behave as the slice should
// (state not in the URL, defaults not stripped, and so on), so a broken candidate cannot "pass".
//
// How a mount is counted: <GraphCanvas> increments a sessionStorage counter in its mount effect.
// sessionStorage survives full page loads within a tab, so a remount caused by a full page load
// is counted too. Every flow below runs in its own browser context, so its counters start at 0.
import { chromium } from 'playwright-core'

const baseUrl = process.argv[2]
const label = process.argv[3] ?? baseUrl
if (!baseUrl) {
  console.error('usage: node mounts.mjs <baseUrl> [label]')
  process.exit(2)
}

// Playwright starts Chrome with the back/forward cache switched off. BFCACHE=1 leaves it on, to
// see whether the browser's Back button can bring a multi-page site's explorer back without a remount.
const bfcache = process.env.BFCACHE === '1'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  ignoreDefaultArgs: bfcache ? ['--disable-back-forward-cache'] : [],
})
const consoleErrors = []
const failedResponses = []
const failures = []
const expect = (cond, message) => {
  if (!cond) failures.push(message)
}

/** A fresh context (own sessionStorage) with one page and the probes the flows need. */
async function openTab() {
  // REDUCED_MOTION=1 emulates `prefers-reduced-motion: reduce`, which switches view-transition animations off.
  const context = await browser.newContext(process.env.REDUCED_MOTION === '1' ? { reducedMotion: 'reduce' } : {})
  const page = await context.newPage()
  const counters = { documentLoads: 0, apiRequests: 0, htmlFetches: 0 }
  page.on('request', (req) => {
    // Navigation requests of the main frame are full document loads; pushState sends none.
    if (req.isNavigationRequest() && req.frame() === page.mainFrame()) counters.documentLoads += 1
    if (new URL(req.url()).pathname.startsWith('/api/')) counters.apiRequests += 1
  })
  page.on('response', (res) => {
    if (res.status() >= 400) failedResponses.push(`${res.status()} ${res.url().replace(baseUrl, '')}`)
    // HTML fetched by script (a client-side router asking the server for a page), not a document load.
    const isHtml = (res.headers()['content-type'] ?? '').includes('text/html')
    if (isHtml && !res.request().isNavigationRequest()) counters.htmlFetches += 1
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`))

  const text = (testId) => page.getByTestId(testId).first().textContent()
  return {
    page,
    counters,
    close: () => context.close(),
    async read() {
      await page.locator('[data-testid="graph-canvas"]:visible').first().waitFor()
      // The counter is written in an effect: wait until this instance has reported itself.
      await page.waitForFunction(() => document.querySelector('[data-testid="instance-id"]')?.textContent !== '-')
      return {
        url: page.url().replace(baseUrl, ''),
        mounts: Number(await text('mounts-session')),
        unmounts: Number(await page.evaluate(() => sessionStorage.getItem('graphCanvas.unmounts') ?? '0')),
        instance: await text('instance-id'),
        // A JS property set on the <canvas> DOM node is still there only if the very same node survived.
        sameCanvasDomNode: await page.evaluate(
          () => document.querySelector('[data-testid="graph-canvas-element"]')?.__spikeTag === true,
        ),
        state: JSON.parse(await text('state')),
        ...counters,
      }
    },
    tagCanvas: () =>
      page.evaluate(() => {
        document.querySelector('[data-testid="graph-canvas-element"]').__spikeTag = true
      }),
    async click(testId) {
      const before = page.url()
      await page.getByTestId(testId).first().click()
      await page.waitForFunction((b) => location.href !== b, before)
    },
  }
}

// ── 1. Five URL-state changes ───────────────────────────────────────────────
const t1 = await openTab()
await t1.page.goto(`${baseUrl}/en/explore`, { waitUntil: 'networkidle' })
const initial = await t1.read()
await t1.tagCanvas()

const steps = []
for (const testId of ['depth-deep', 'view-timeline', 'type-work', 'sel-kant', 'path-set']) {
  const startedAt = performance.now()
  await t1.click(testId)
  // Click until the address bar shows the new state. Includes the test driver's own overhead
  // (a few ms, the same for every candidate): read it as an order of magnitude, not a benchmark.
  const ms = Math.round(performance.now() - startedAt)
  steps.push({ click: testId, url: (await t1.read()).url, msUntilUrlChanged: ms })
}
const afterFive = await t1.read()

expect(initial.url === '/en/explore', `defaults must not be in the URL, got ${initial.url}`)
expect(afterFive.state.depth === 'deep', 'depth not applied')
expect(afterFive.state.view === 'timeline', 'view not applied')
expect(afterFive.state.types.join() === 'thinker,concept,school', 'types not applied')
expect(afterFive.state.sel === 'kant', 'sel not applied')
expect(afterFive.state.path?.join() === 'plato,kant', 'path not applied')
expect(afterFive.documentLoads === 1, `URL-state changes caused ${afterFive.documentLoads - 1} full page load(s)`)

// Back to the defaults one by one: every key must leave the URL.
for (const testId of ['depth-intro', 'view-network', 'type-work', 'sel-clear', 'path-clear']) await t1.click(testId)
const backToDefaults = await t1.read()
expect(backToDefaults.url === '/en/explore', `defaults must be stripped, got ${backToDefaults.url}`)

// Browser history: every change is one entry.
await t1.page.goBack({ waitUntil: 'commit' })
await t1.page.waitForFunction(() => location.search.includes('path='))
// The state may follow the address asynchronously: give it up to five seconds before judging.
await t1.page
  .waitForFunction(() => document.querySelector('[data-testid="state"]')?.textContent.includes('"path"'), null, { timeout: 5000 })
  .catch(() => {})
const afterHistoryBack = await t1.read()
expect(Array.isArray(afterHistoryBack.state.path), 'browser Back does not restore the previous state')
const tenChangesAndOneBack = { mounts: afterHistoryBack.mounts, unmounts: afterHistoryBack.unmounts }
await t1.close()

// The shared link, opened cold, must give the same state.
const t1b = await openTab()
await t1b.page.goto(`${baseUrl}${afterFive.url}`, { waitUntil: 'networkidle' })
const cold = await t1b.read()
expect(JSON.stringify(cold.state) === JSON.stringify(afterFive.state), 'the shared link does not restore the state')
await t1b.close()

// ── 2. Invalid values fall back to their defaults ───────────────────────────
const invalidUrl = '/en/explore?depth=bogus&view=timeline&types=thinker,nope&sel=Not%20An%20Id&path=onlyone'
const t2 = await openTab()
await t2.page.goto(`${baseUrl}${invalidUrl}`, { waitUntil: 'networkidle' })
const invalid = await t2.read()
expect(invalid.state.depth === 'intro', 'invalid depth must fall back to intro')
expect(invalid.state.view === 'timeline', 'a valid value next to invalid ones must survive')
expect(invalid.state.types.length === 4, 'invalid types must fall back to all')
expect(invalid.state.sel === undefined, 'invalid sel must fall back to none')
expect(invalid.state.path === undefined, 'invalid path must fall back to none')
await t2.close()

// ── 3. Explorer → entity page → back ────────────────────────────────────────
const t3 = await openTab()
await t3.page.goto(`${baseUrl}/en/explore?depth=deep&view=timeline`, { waitUntil: 'networkidle' })
const beforeLeaving = await t3.read()
await t3.tagCanvas()

// 3a. The explorer's link to the entity page, then the page's own "back to the explorer" link.
await t3.page.getByTestId('open-kant').first().click()
await t3.page.locator('[data-testid="entity-page"]:visible').waitFor()
const entityHeading = await t3.page.locator('[data-testid="entity-page"] h1').textContent()
const loadsWhenOnEntityPage = t3.counters.documentLoads
await t3.page.getByTestId('back-to-explorer').first().click()
await t3.page.waitForURL(/\/en\/explore/)
const afterLinkBack = await t3.read()

// 3b. To the entity page again, then the browser's Back button.
await t3.page.getByTestId('open-kant').first().click()
await t3.page.locator('[data-testid="entity-page"]:visible').waitFor()
// A page restored from the back/forward cache fires no load event: wait for the address instead.
await t3.page.goBack({ waitUntil: 'commit' })
await t3.page.waitForFunction(() => location.pathname.endsWith('/explore'))
const afterBrowserBack = await t3.read()
expect(entityHeading === 'Immanuel Kant', `entity page heading was ${entityHeading}`)
await t3.close()

// ── 4. Language switch inside the explorer (not asked for, reported as an extra) ──
const t4 = await openTab()
await t4.page.goto(`${baseUrl}/en/explore?depth=deep`, { waitUntil: 'networkidle' })
const beforeLang = await t4.read()
await t4.tagCanvas()
await t4.page.getByTestId('lang-es').first().click()
await t4.page.waitForURL(/\/es\/explore/)
await t4.page.waitForFunction(() => document.documentElement.lang === 'es')
const afterLang = await t4.read()
expect(afterLang.state.depth === 'deep', 'the language switch lost the URL state')
await t4.close()

// ── 5. Cold load of an entity page (prerendered HTML), then its link to the explorer ──
const errorsBeforeCold = consoleErrors.length
const t5 = await openTab()
await t5.page.goto(`${baseUrl}/fr/thinkers/plato`, { waitUntil: 'networkidle' })
const coldHeading = await t5.page.locator('[data-testid="entity-page"] h1').textContent()
await t5.page.getByTestId('back-to-explorer').first().click()
await t5.page.waitForURL(/\/fr\/explore/)
const fromColdEntity = await t5.read()
expect(coldHeading === 'Platon', `cold entity page heading was ${coldHeading}`)
expect(fromColdEntity.state.sel === 'plato', 'the link from the entity page did not select the entity')
await t5.close()

const result = {
  label,
  baseUrl,
  browser: `Google Chrome ${browser.version()} (headless, driven by playwright-core)`,
  backForwardCache: bfcache ? 'on' : 'off (Playwright default)',
  fiveUrlStateChanges: {
    mountsBefore: initial.mounts,
    mountsAfter: afterFive.mounts,
    unmountsAfter: afterFive.unmounts,
    sameInstance: initial.instance === afterFive.instance,
    sameCanvasDomNode: afterFive.sameCanvasDomNode,
    fullPageLoadsCausedByChanges: afterFive.documentLoads - 1,
    apiRequestsFromBrowserCausedByChanges: afterFive.apiRequests - initial.apiRequests,
    htmlFetchesFromServerCausedByChanges: afterFive.htmlFetches - initial.htmlFetches,
    medianMsUntilUrlChanged: steps.map((s) => s.msUntilUrlChanged).sort((a, b) => a - b)[2],
    steps,
    finalUrl: afterFive.url,
  },
  tenChangesAndOneBrowserBack: tenChangesAndOneBack,
  defaultsStrippedUrl: backToDefaults.url,
  browserBackRestoresState: Array.isArray(afterHistoryBack.state.path),
  sharedLinkOpenedColdRestoresState: JSON.stringify(cold.state) === JSON.stringify(afterFive.state),
  invalidValues: { requested: invalidUrl, state: invalid.state, urlAfterLoad: invalid.url },
  explorerToEntityAndBack: {
    mountsBeforeLeaving: beforeLeaving.mounts,
    entityPageWasFullPageLoad: loadsWhenOnEntityPage > 1,
    backViaPageLink: {
      mounts: afterLinkBack.mounts,
      sameInstance: afterLinkBack.instance === beforeLeaving.instance,
      sameCanvasDomNode: afterLinkBack.sameCanvasDomNode,
      url: afterLinkBack.url,
    },
    thenAgainAndBackViaBrowserBack: {
      mounts: afterBrowserBack.mounts,
      sameInstanceAsFirst: afterBrowserBack.instance === beforeLeaving.instance,
      sameCanvasDomNode: afterBrowserBack.sameCanvasDomNode,
      url: afterBrowserBack.url,
    },
    fullPageLoadsInFlow: afterBrowserBack.documentLoads,
    // Requests the browser itself sent to the API in this flow (the web server's own requests are not seen here).
    apiRequestsFromBrowser: afterBrowserBack.apiRequests,
  },
  languageSwitchInExplorer: {
    mountsBefore: beforeLang.mounts,
    mountsAfter: afterLang.mounts,
    sameInstance: afterLang.instance === beforeLang.instance,
    sameCanvasDomNode: afterLang.sameCanvasDomNode,
    wasFullPageLoad: afterLang.documentLoads > 1,
    url: afterLang.url,
  },
  coldEntityPageThenExplorer: {
    heading: coldHeading,
    consoleErrors: consoleErrors.length - errorsBeforeCold,
    explorerReachedBy: fromColdEntity.documentLoads > 1 ? 'full page load' : 'client-side navigation',
    explorerUrl: fromColdEntity.url,
    mounts: fromColdEntity.mounts,
  },
  consoleErrors,
  failedResponses,
  failures,
}

await browser.close()
console.log(JSON.stringify(result, null, 2))
process.exit(failures.length ? 1 : 0)
