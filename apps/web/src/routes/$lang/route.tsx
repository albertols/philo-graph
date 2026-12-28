import { LANGUAGES, type Language } from "@philo-graph/schema";
import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { HoverCards } from "../../components/HoverCards.tsx";
import { SearchDialog, SearchIcon } from "../../components/SearchDialog.tsx";
import { STRINGS, type Strings } from "../../i18n.ts";
import { setTheme, useTheme } from "../../lib/theme.ts";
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
  const t = STRINGS[lang];
  return (
    <HoverCards language={lang} t={t}>
      <header className="top">
        <Link className="brand" to="/$lang" params={{ lang }} aria-label="philo-graph">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M6 7l6 10 6-10M6 7h12" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="6" cy="7" r="2.6" fill="currentColor" />
            <circle cx="18" cy="7" r="2.6" fill="currentColor" />
            <circle cx="12" cy="17" r="2.6" fill="currentColor" />
          </svg>
          <span className="brand-name">philo-graph</span>
        </Link>
        <nav className="top-nav">
          <Link to="/$lang/explore" params={{ lang }} activeProps={{ "aria-current": "page" }}>
            {t.explore}
          </Link>
          <Link
            className="to-credits"
            to="/$lang/credits"
            params={{ lang }}
            activeProps={{ "aria-current": "page" }}
          >
            {t.credits}
          </Link>
        </nav>
        <Search language={lang} t={t} />
        <ThemeToggle t={t} />
        <nav className="languages" aria-label={t.language}>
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
      <footer className="site-foot">
        <Link to="/$lang/credits" params={{ lang }}>
          {t.credits}
        </Link>
      </footer>
    </HoverCards>
  );
}

const isWriting = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** The search button. `Ctrl K`, `⌘ K` and `/` do the same from anywhere on the page. */
function Search({ language, t }: { language: Language; t: Strings }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const isShortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
      const isSlash = event.key === "/" && !event.ctrlKey && !event.metaKey && !isWriting(event.target);
      // One dialog at a time: the path finder may have opened its own.
      if ((!isShortcut && !isSlash) || document.querySelector("dialog[open]") !== null) return;
      event.preventDefault();
      setOpen(true);
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, []);

  return (
    <>
      <button
        type="button"
        className="open-search"
        data-testid="open-search"
        aria-label={t.search}
        aria-keyshortcuts="Control+K Meta+K /"
        onClick={() => setOpen(true)}
      >
        <SearchIcon />
        <span>{t.search}</span>
        <kbd>/</kbd>
      </button>
      {open && (
        <SearchDialog
          language={language}
          t={t}
          onClose={() => setOpen(false)}
          onPick={(hit) => {
            const depth = hit.passage === undefined ? {} : { depth: hit.passage.depth };
            void navigate({
              to: "/$lang/explore",
              params: { lang: language },
              search: { node: hit.id, ...depth },
            });
          }}
        />
      )}
    </>
  );
}

function ThemeToggle({ t }: { t: Strings }) {
  const theme = useTheme();
  const label = theme === "dark" ? t.themeLight : t.themeDark;
  return (
    <button
      type="button"
      className="icon-button theme-toggle"
      data-testid="theme"
      aria-label={label}
      title={label}
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
    >
      <svg className="moon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d="M13.2 9.8A5.6 5.6 0 0 1 6.2 2.8a5.6 5.6 0 1 0 7 7z" fill="currentColor" />
      </svg>
      <svg className="sun" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <circle cx="8" cy="8" r="3.2" fill="currentColor" />
        <path
          d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M13 3l-1.4 1.4M4.4 11.6L3 13"
          stroke="currentColor"
          strokeWidth="1.4"
        />
      </svg>
    </button>
  );
}
