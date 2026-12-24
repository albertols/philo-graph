// Every statement in this file is a mistake on purpose. It is not part of the app:
// `pnpm typecheck:typos` compiles it and must FAIL. Cases 5 and 10 are the ones that do NOT fail.
import { Link, getRouteApi } from '@tanstack/react-router'

const explore = getRouteApi('/$lang/explore')

// 1. Typo in a parameter name, in a link from anywhere in the app.
export const typoInName = <Link to="/$lang/explore" params={{ lang: 'en' }} search={{ depht: 'deep' }} />

// 2. Wrong value for a parameter.
export const wrongValue = <Link to="/$lang/explore" params={{ lang: 'en' }} search={{ depth: 'profound' }} />

// 3. Wrong value type: `path` is a pair of ids, not one id.
export const wrongType = <Link to="/$lang/explore" params={{ lang: 'en' }} search={{ path: 'plato' }} />

export function Reads() {
  // 4. Typo when reading.
  const { viw } = explore.useSearch()
  const navigate = explore.useNavigate()
  // 5. Typo when updating.
  void navigate({ search: (prev) => ({ ...prev, veiw: 'timeline' }) })
  // 6. Wrong value when updating.
  void navigate({ search: (prev) => ({ ...prev, view: 'map' }) })
  return viw
}

// 7. A language that does not exist (path parameter, not URL state).
export const wrongLang = <Link to="/$lang/explore" params={{ lang: 'de' }} />

// 8. A route that does not exist.
export const wrongRoute = <Link to="/$lang/explorer" params={{ lang: 'en' }} />

// 9. The typo of case 1 written into the path string of a router link.
export const typoInLinkString = <Link to="/en/explore?depht=deep" />

// 10. The same, written as a plain <a>. Compiles: nothing checks a plain href (same in any framework).
export const typoInPlainLink = <a href="/en/explore?depht=deep" />
