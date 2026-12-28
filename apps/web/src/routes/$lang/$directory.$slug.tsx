// One entity as a page of its own: /en/thinkers/kant. The server sends the whole text, so the
// page is complete without JavaScript (AC-006-10).

import { ENTITY_DIRECTORIES } from "@philo-graph/schema";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { Reading, type ReadingLinks } from "../../components/Reading.tsx";
import { STRINGS } from "../../i18n.ts";
import { getEntity } from "../../lib/data.ts";
import { entityParams, isDepth } from "../../lib/entities.ts";

const DIRECTORIES: readonly string[] = Object.values(ENTITY_DIRECTORIES);

export const Route = createFileRoute("/$lang/$directory/$slug")({
  params: {
    parse: ({ directory, slug }) => (DIRECTORIES.includes(directory) ? { directory, slug } : false),
  },
  validateSearch: (search: Record<string, unknown>) => (isDepth(search.depth) ? { depth: search.depth } : {}),
  loader: async ({ params }) => {
    const entity = await getEntity({
      data: { id: `${params.directory}/${params.slug}`, language: params.lang },
    });
    if (entity === null) throw notFound();
    return entity;
  },
  head: ({ loaderData }) => ({
    meta: loaderData === undefined ? [] : [{ title: `${loaderData.title} · philo-graph` }],
  }),
  component: EntityPage,
});

function EntityPage() {
  const { lang } = Route.useParams();
  const { depth } = Route.useSearch();
  const entity = Route.useLoaderData();
  const navigate = useNavigate();
  const t = STRINGS[lang];

  const links: ReadingLinks = {
    depth: (option, children, current) => (
      <Link
        key={option}
        className="depth"
        to="."
        search={{ depth: option }}
        aria-current={current ? "true" : undefined}
        data-depth={option}
        resetScroll={false}
      >
        {children}
      </Link>
    ),
    entity: (id, children) => (
      <Link to="/$lang/$directory/$slug" params={{ lang, ...entityParams(id) }} data-entity={id}>
        {children}
      </Link>
    ),
    open: (id) => void navigate({ to: "/$lang/$directory/$slug", params: { lang, ...entityParams(id) } }),
  };

  return (
    <main className="entity-page">
      <Reading
        entity={entity}
        depth={depth}
        t={t}
        links={links}
        level={1}
        actions={
          <Link className="button quiet" to="/$lang/explore" params={{ lang }} search={{ node: entity.id }}>
            {t.seeInGraph}
          </Link>
        }
      />
    </main>
  );
}
