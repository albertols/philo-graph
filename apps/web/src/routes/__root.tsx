import { CANONICAL_LANGUAGE, LANGUAGES, type Language } from "@philo-graph/schema";
import { createRootRoute, HeadContent, Outlet, Scripts, useParams } from "@tanstack/react-router";
import { STRINGS } from "../i18n.ts";
import { THEME_SCRIPT } from "../lib/theme.ts";
import styles from "../styles.css?url";

export const isLanguage = (value: unknown): value is Language =>
  LANGUAGES.some((language) => language === value);

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "philo-graph" },
    ],
    links: [
      { rel: "stylesheet", href: styles },
      { rel: "icon", href: "data:," },
    ],
  }),
  component: Root,
  notFoundComponent: () => <p className="not-found">{STRINGS[CANONICAL_LANGUAGE].notFound}</p>,
});

function Root() {
  // The root has no `lang` parameter of its own: it reads the one of the matched child.
  const { lang } = useParams({ strict: false });
  return (
    // The script below sets data-theme before React starts, so the attribute may differ.
    <html lang={isLanguage(lang) ? lang : CANONICAL_LANGUAGE} suppressHydrationWarning>
      <head>
        <HeadContent />
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a constant of this repository, see lib/theme.ts */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
