// The credits: whose work the platform stands on, and how each part may be used.
// Spec: specs/011-credits.md

import type { CreditsDocument } from "@philo-graph/schema";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { STRINGS, type Strings } from "../../i18n.ts";
import { getCredits } from "../../lib/data.ts";
import { entityParams } from "../../lib/entities.ts";
import { licenceOf } from "../../lib/licence.ts";

export const Route = createFileRoute("/$lang/credits")({
  loader: ({ params }) => getCredits({ data: params.lang }),
  head: ({ params }) => ({ meta: [{ title: `${STRINGS[params.lang].credits} · philo-graph` }] }),
  component: Credits,
});

const CONTENT_LICENCE = "CC-BY-SA-4.0";
const CODE_LICENCE = { name: "Apache License 2.0", url: "https://www.apache.org/licenses/LICENSE-2.0" };

function Credits() {
  const { lang } = Route.useParams();
  const credits = Route.useLoaderData();
  const t = STRINGS[lang];
  const texts = licenceOf(CONTENT_LICENCE, t);
  return (
    <main className="credits">
      <header>
        <h1>{t.credits}</h1>
        <p className="lead">{t.creditsLead}</p>
      </header>

      <section aria-labelledby="credits-use" data-testid="credits-use">
        <h2 id="credits-use">{t.creditsUse}</h2>
        <div className="credits-cards">
          <article>
            <h3>{t.creditsTexts}</h3>
            <p>
              <span className="badge draft">{t.aiDraft}</span>
            </p>
            <p>{t.creditsTextsBody}</p>
            <p>
              <Out href={texts.url}>{texts.name}</Out>
            </p>
          </article>
          <article>
            <h3>{t.creditsCode}</h3>
            <p>{t.creditsCodeBody}</p>
            <p>
              <Out href={CODE_LICENCE.url}>{CODE_LICENCE.name}</Out>
            </p>
          </article>
        </div>
      </section>

      {credits === null ? (
        <p className="notice">{t.noDataset}</p>
      ) : (
        <>
          <OpenData counts={credits.counts} t={t} />
          <section aria-labelledby="credits-images">
            <h2 id="credits-images">
              {t.creditsImages} <span className="count">{credits.images.length}</span>
            </h2>
            <ul className="credits-images" data-testid="credits-images">
              {credits.images.map((image) => {
                const licence = licenceOf(image.licence, t);
                return (
                  <li key={image.path}>
                    <img src={`/api/assets/${image.path}`} alt="" width={56} height={56} loading="lazy" />
                    <div>
                      <Link
                        to="/$lang/$directory/$slug"
                        params={{ lang, ...entityParams(image.entity.id) }}
                        data-entity={image.entity.id}
                      >
                        {image.entity.label}
                      </Link>
                      <small>
                        {image.author}, <Out href={licence.url}>{licence.name}</Out>
                      </small>
                      <small>
                        <Out href={image.source}>{t.creditsSource}</Out>
                      </small>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <Encyclopedias list={credits.encyclopedias} t={t} />

          <section aria-labelledby="credits-works">
            <h2 id="credits-works">
              {t.creditsWorks} <span className="count">{credits.works.length}</span>
            </h2>
            <ol className="credits-works" data-testid="credits-works">
              {credits.works.map((work) => (
                <Cited key={`${work.title} ${work.url}`} work={work} t={t} />
              ))}
            </ol>
          </section>
        </>
      )}
    </main>
  );
}

function OpenData({ counts, t }: { counts: CreditsDocument["counts"]; t: Strings }) {
  const cc0 = licenceOf("CC0-1.0", t);
  const wikipedia = licenceOf(CONTENT_LICENCE, t);
  return (
    <section aria-labelledby="credits-data" data-testid="credits-data">
      <h2 id="credits-data">{t.creditsData}</h2>
      <div className="credits-cards">
        <article>
          <h3>
            <Out href="https://www.wikidata.org/">Wikidata</Out>
          </h3>
          <p>{t.creditsWikidata(counts.wikidata)}</p>
          <p>
            <Out href={cc0.url}>{cc0.name}</Out>
          </p>
        </article>
        <article>
          <h3>
            <Out href="https://www.wikipedia.org/">Wikipedia</Out>
          </h3>
          <p>{t.creditsWikipedia(counts.wikipedia)}</p>
          <p>
            <Out href={wikipedia.url}>{wikipedia.name}</Out>
          </p>
        </article>
        <article>
          <h3>
            <Out href="https://commons.wikimedia.org/">Wikimedia Commons</Out>
          </h3>
          <p>{t.creditsCommons}</p>
          <p>
            <a href="#credits-images">{t.creditsEachLicence}</a>
          </p>
        </article>
      </div>
    </section>
  );
}

function Encyclopedias({ list, t }: { list: CreditsDocument["encyclopedias"]; t: Strings }) {
  return (
    <section aria-labelledby="credits-encyclopedias" data-testid="credits-encyclopedias">
      <h2 id="credits-encyclopedias">{t.creditsEncyclopedias}</h2>
      <p>{t.creditsNotCopied}</p>
      {list.map((encyclopedia) => (
        <details key={encyclopedia.url}>
          <summary>
            <Out href={encyclopedia.url}>{encyclopedia.name}</Out>
            <span className="count">
              {t.creditsCitations(encyclopedia.citations)}, {t.creditsArticles(encyclopedia.articles.length)}
            </span>
          </summary>
          <ol className="credits-works">
            {encyclopedia.articles.map((article) => (
              <Cited key={article.url} work={article} t={t} />
            ))}
          </ol>
        </details>
      ))}
    </section>
  );
}

function Cited({ work, t }: { work: CreditsDocument["works"][number]; t: Strings }) {
  return (
    <li>
      <span>
        <Out href={work.url}>{work.title}</Out>
        {work.author !== undefined && <small>{work.author}</small>}
      </span>
      <span className="count" title={t.creditsCitations(work.citations)}>
        {work.citations}
      </span>
    </li>
  );
}

/** A link to another site, or the words alone where there is no address. */
function Out({ href, children }: { href: string | undefined; children: ReactNode }) {
  if (href === undefined) return children;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
