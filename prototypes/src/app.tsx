// The frame of the prototypes: the top bar, the chooser of the three directions, and the page of a route.

import { useEffect, useState } from "react";
import { LANGS, loadModel, type Model } from "./data.ts";
import { Explorer } from "./explorer.tsx";
import { STRINGS } from "./i18n.ts";
import { Landing } from "./landing.tsx";
import { MiniGraph } from "./minigraph.tsx";
import { Logo } from "./parts.tsx";
import { link, type Route, THEMES, type Theme, useRoute } from "./route.ts";

const DIRECTIONS: Record<Theme, { name: string; idea: string }> = {
  constellation: {
    name: "A. Constellation",
    idea: "Dark sky, glowing nodes. The graph is the page; panes float over it.",
  },
  editorial: {
    name: "B. Editorial",
    idea: "Paper, ink and serif type. Reads like a journal; the graph is a plate.",
  },
  product: {
    name: "C. Clean product",
    idea: "Light, crisp, familiar. Three panes: filters, canvas, reading.",
  },
};

export function App() {
  const route = useRoute();
  const [model, setModel] = useState<Model>();
  useEffect(() => {
    void loadModel().then(setModel);
  }, []);
  useEffect(() => {
    document.documentElement.lang = route.lang;
  }, [route.lang]);

  if (model === undefined) return <p className="loading">Loading the seed data.</p>;
  if (route.theme === undefined) return <Chooser model={model} />;
  return (
    <div className="app" data-theme={route.theme} data-page={route.page}>
      <Top route={route} theme={route.theme} />
      {route.page === "explore" ? (
        <Explorer model={model} theme={route.theme} lang={route.lang} select={route.select} />
      ) : (
        <Landing model={model} theme={route.theme} lang={route.lang} />
      )}
    </div>
  );
}

function Top({ route, theme }: { route: Route; theme: Theme }) {
  const t = STRINGS[route.lang];
  return (
    <header className="top">
      <a className="brand" href={link({ theme, lang: route.lang })}>
        <Logo />
        <span>philo-graph</span>
      </a>
      <nav className="nav">
        <a
          href={link({ theme, page: "explore", lang: route.lang })}
          aria-current={route.page === "explore" ? "page" : undefined}
        >
          {t.nav.explore}
        </a>
        <span className="soon">{t.nav.timeline}</span>
        <span className="soon">{t.nav.schools}</span>
        <span className="soon">{t.nav.tours}</span>
      </nav>
      <div className="lang">
        {LANGS.map((lang) => (
          <a
            key={lang}
            href={link({ ...route, lang })}
            aria-current={route.lang === lang ? "true" : undefined}
          >
            {lang.toUpperCase()}
          </a>
        ))}
      </div>
    </header>
  );
}

function Chooser({ model }: { model: Model }) {
  return (
    <main className="chooser">
      <h1>philo-graph: three design directions</h1>
      <p>
        The same pages and the same real data in three looks. Open each one, then choose a direction (or a
        mix). These pages are throwaway prototypes.
      </p>
      <div className="choices">
        {THEMES.map((theme) => (
          <article key={theme} className="choice">
            <div className="app choice-preview" data-theme={theme}>
              <MiniGraph model={model} lang="en" width={520} height={340} pad={34} labels="none" />
            </div>
            <h2>{DIRECTIONS[theme].name}</h2>
            <p>{DIRECTIONS[theme].idea}</p>
            <p className="choice-links">
              <a href={link({ theme, lang: "en" })}>Landing page</a>
              <a href={link({ theme, page: "explore", lang: "en", select: "kant" })}>Explorer</a>
            </p>
          </article>
        ))}
      </div>
    </main>
  );
}
