// Release facts from the npm registry (needs network).
//
//   node maturity.mjs
//
// Per package: the version the `latest` tag points to and its date, when that major line started,
// and how many stable versions (x.y.z, no pre-release tag) were published in the last three
// months, in total and in the latest major line. "Three months" = the same day three months ago.
import { execFileSync } from 'node:child_process'

const PACKAGES = [
  '@tanstack/react-start',
  '@tanstack/react-router',
  'nitro',
  'astro',
  '@astrojs/react',
  '@astrojs/node',
  '@astrojs/ts-content-mapper',
  'next',
  '@sveltejs/kit',
  'svelte',
]

const now = new Date()
const since = new Date(now)
since.setMonth(since.getMonth() - 3)
const day = (d) => new Date(d).toISOString().slice(0, 10)
const isStable = (v) => /^\d+\.\d+\.\d+$/.test(v)

const result = { asOf: day(now), countedSince: day(since), packages: {} }
for (const name of PACKAGES) {
  const meta = JSON.parse(execFileSync('npm', ['view', name, 'time', 'dist-tags', '--json'], { encoding: 'utf8' }))
  const latest = meta['dist-tags'].latest
  const major = latest.split('.')[0]
  const stable = Object.entries(meta.time).filter(([v]) => isStable(v))
  const inMajor = stable.filter(([v]) => v.split('.')[0] === major).sort((a, b) => new Date(a[1]) - new Date(b[1]))
  const recent = stable.filter(([, d]) => new Date(d) >= since)
  result.packages[name] = {
    latest,
    latestPublished: day(meta.time[latest]),
    majorLineStarted: inMajor[0] ? `${inMajor[0][0]} on ${day(inMajor[0][1])}` : null,
    stableReleasesLast3Months: recent.length,
    stableReleasesLast3MonthsInLatestMajor: recent.filter(([v]) => v.split('.')[0] === major).length,
  }
}
console.log(JSON.stringify(result, null, 2))
