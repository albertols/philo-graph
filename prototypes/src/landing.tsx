// The landing page. One structure, three looks: the theme changes the stylesheet and the size of the figure.

import { type FormEvent, useMemo, useState } from "react";
import { type Lang, type Model, search, years } from "./data.ts";
import { STRINGS } from "./i18n.ts";
import { MiniGraph } from "./minigraph.tsx";
import { Portrait, WayIcon } from "./parts.tsx";
import { link, type Theme } from "./route.ts";

const FIGURE: Record<Theme, { width: number; height: number }> = {
  constellation: { width: 980, height: 700 },
  editorial: { width: 700, height: 640 },
  product: { width: 760, height: 560 },
};

const WAYS = ["network", "timeline", "schools", "tours"] as const;

export function Landing({ model, theme, lang }: { model: Model; theme: Theme; lang: Lang }) {
  const t = STRINGS[lang];
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string>();
  const featured = useMemo(
    () => [...model.thinkers].sort((a, b) => b.degree - a.degree).slice(0, 8),
    [model],
  );
  const explore = (select?: string) => link({ theme, page: "explore", lang, select });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    window.location.hash = explore(search(model, query)[0]?.slug);
  };
  const stats = [
    [model.counts.thinkers, t.stats.thinkers],
    [model.counts.schools, t.stats.schools],
    [model.counts.works, t.stats.works],
    [model.counts.relations, t.stats.relations],
  ] as const;

  return (
    <main className="landing">
      <section className="hero">
        <div className="hero-copy">
          <p className="kicker">{t.hero.kicker}</p>
          <h1>
            <span>{t.hero.title[0]}</span>
            <span className="h1-turn">{t.hero.title[1]}</span>
          </h1>
          <p className="lead">{t.hero.lead}</p>
          <form className="search" onSubmit={submit}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="9" cy="9" r="6" />
              <path d="M13.5 13.5 18 18" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t.hero.search}
              aria-label={t.hero.search}
            />
            <kbd>/</kbd>
          </form>
          <div className="cta">
            <a className="btn primary" href={explore()}>
              {t.hero.open} <span aria-hidden="true">→</span>
            </a>
            <span className="btn ghost soon" title="M3">
              {t.hero.tour}
            </span>
          </div>
        </div>
        <figure className="hero-figure">
          <div className="figure-chrome" aria-hidden="true">
            <i />
            <i />
            <i />
            <span>{t.views.network}</span>
          </div>
          <MiniGraph
            model={model}
            lang={lang}
            width={FIGURE[theme].width}
            height={FIGURE[theme].height}
            pad={56}
            selected={picked}
            onSelect={(id) => setPicked(id === picked ? undefined : id)}
          />
          <figcaption>
            <b>Fig. 1.</b> {t.statsNote}.
          </figcaption>
        </figure>
      </section>

      <section className="stats" aria-label={t.statsNote}>
        {stats.map(([count, label]) => (
          <div key={label} className="stat">
            <b>{count.toLocaleString(lang)}</b>
            <span>{label}</span>
          </div>
        ))}
      </section>

      <section className="depths band">
        <header>
          <h2>{t.depths.title}</h2>
          <p>{t.depths.lead}</p>
        </header>
        <div className="cards three">
          {t.depths.items.map((item, index) => (
            <article key={item.name} className="card depth">
              <div className="meter" data-level={index + 1} aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
              <h3>{item.name}</h3>
              <p className="meta">
                {item.time} · {item.who}
              </p>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="ways band">
        <header>
          <h2>{t.ways.title}</h2>
        </header>
        <div className="cards four">
          {t.ways.items.map((item, index) => (
            <article key={item.name} className="card way">
              <WayIcon name={WAYS[index] ?? "network"} />
              <h3>{item.name}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="start band">
        <header>
          <h2>{t.start.title}</h2>
        </header>
        <div className="people">
          {featured.map((thinker) => (
            <a key={thinker.id} className="person" href={explore(thinker.slug)}>
              <Portrait thinker={thinker} lang={lang} />
              <span className="person-name">{thinker.name[lang]}</span>
              <span className="person-years">{years(thinker)}</span>
            </a>
          ))}
        </div>
      </section>

      <section className="trust band">
        <header>
          <h2>{t.trust.title}</h2>
        </header>
        <ul>
          {t.trust.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <p className="badges">
          <span className="badge wiki">{t.panel.wikipedia}</span>
          <span className="badge draft">{t.panel.draft}</span>
        </p>
      </section>

      <footer className="foot">{t.footer}</footer>
    </main>
  );
}
