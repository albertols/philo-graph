import { LANGUAGES } from "@philo-graph/schema";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { STRINGS } from "../../i18n.ts";
import { isLanguage } from "../__root.tsx";

export const Route = createFileRoute("/$lang")({
  // `false` makes the route not match, so /de is a 404. In every child route
  // `params.lang` then has the type "en" | "es" | "fr".
  params: {
    parse: ({ lang }) => (isLanguage(lang) ? { lang } : false),
  },
  component: LanguageLayout,
});

function LanguageLayout() {
  const { lang } = Route.useParams();
  return (
    <>
      <header className="top">
        <Link className="brand" to="/$lang" params={{ lang }}>
          philo-graph
        </Link>
        <nav aria-label={STRINGS[lang].language}>
          {LANGUAGES.map((language) => (
            // The same page in another language, with the same URL state.
            <Link
              key={language}
              to="."
              params={{ lang: language }}
              search={true}
              hrefLang={language}
              aria-current={language === lang ? "true" : undefined}
            >
              {language.toUpperCase()}
            </Link>
          ))}
        </nav>
      </header>
      <Outlet />
    </>
  );
}
