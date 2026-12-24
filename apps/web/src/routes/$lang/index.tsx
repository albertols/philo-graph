import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { STRINGS } from "../../i18n.ts";
import { readHealth } from "../../server/api.ts";

// Runs on the server, also when the browser navigates here.
const getHealth = createServerFn({ method: "GET" }).handler(() => readHealth());

export const Route = createFileRoute("/$lang/")({
  loader: () => getHealth(),
  component: Home,
});

function Home() {
  const { lang } = Route.useParams();
  const health = Route.useLoaderData();
  const t = STRINGS[lang];
  return (
    <main className="home">
      <h1>philo-graph</h1>
      <p className="tagline">{t.tagline}</p>
      <p>{t.skeleton}</p>
      <dl className="status" data-testid="status">
        <dt>{t.status}</dt>
        <dd>{health.status}</dd>
        <dt>{t.version}</dt>
        <dd>{health.version}</dd>
        <dt>{t.store}</dt>
        <dd>
          {health.store.engine} {health.store.version}
        </dd>
        <dt>{t.concepts}</dt>
        <dd>{health.store.concepts}</dd>
      </dl>
    </main>
  );
}
