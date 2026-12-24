// Runs the API alone, for the day it scales apart from the web server:
//   node apps/api/src/server.ts            (PORT, default 4301; PHILO_DATA, default .philo/db)
// A local run does not need this file: the web server mounts the same application.

import { serve } from "@hono/node-server";
import { createApp, openStore, VERSION } from "./index.ts";

const store = await openStore(process.env.PHILO_DATA ?? ".philo/db");
const app = createApp({ store, version: VERSION });
const port = Number(process.env.PORT ?? 4301);

serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, (info) => {
  process.stdout.write(`philo-graph API on http://127.0.0.1:${info.port}/api/health\n`);
});
