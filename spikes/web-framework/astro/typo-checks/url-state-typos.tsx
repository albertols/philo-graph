// Every statement in this file is a mistake on purpose. It is not part of the app:
// `pnpm typecheck:typos` compiles it and must FAIL with one error per numbered case
// (cases 8, 9 and 10 are the ones that do NOT fail: they are plain strings).
import { getRelativeLocaleUrl } from 'astro:i18n'
import { exploreHref, useExploreState } from '../src/lib/explore-url'

// 1. Typo in a parameter name, in a link built with the app's own helper.
export const typoInName = <a href={exploreHref('en', { depht: 'deep' })} />

// 2. Wrong value for a parameter.
export const wrongValue = <a href={exploreHref('en', { depth: 'profound' })} />

// 3. Wrong value type: `path` is a pair of ids, not one id.
export const wrongType = <a href={exploreHref('en', { path: 'plato' })} />

export function Reads() {
  const [state, update] = useExploreState('')
  // 4. Typo when reading.
  const { viw } = state
  // 5. Typo when updating.
  update({ veiw: 'timeline' })
  // 6. Wrong value when updating.
  update({ view: 'map' })
  return viw
}

// 7. A language that does not exist (path parameter, not URL state).
export const wrongLang = <a href={exploreHref('de')} />

// 8. A route that does not exist, through Astro's own i18n link helper. Compiles: the path is a string.
export const wrongRoute = <a href={getRelativeLocaleUrl('en', 'explorer')} />

// 9. A language that is not configured, through Astro's own i18n link helper. Compiles: the locale is a string.
export const wrongLangAstro = <a href={getRelativeLocaleUrl('de', 'explore')} />

// 10. The same typo as case 1, written as a plain link. Compiles: nothing checks a query string.
export const typoInPlainLink = <a href="/en/explore?depht=deep" />
