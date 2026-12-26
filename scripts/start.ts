// One command for the whole platform: build the database from the content when it changed, build
// the web application, then serve it with the API inside, on one port. Node only.
//
//   pnpm start               http://127.0.0.1:4300
//   PORT=5000 pnpm start     another port
//
// PHILO_DATA names another database directory. It is then used as it is, and not built.

import { spawn, spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { databaseOrExit } from "./lib/database.ts";

const root = resolve(import.meta.dirname, "..");
const port = process.env.PORT ?? "4300";
const host = process.env.HOST ?? "127.0.0.1";
const data = process.env.PHILO_DATA ?? databaseOrExit(root);

const build = spawnSync("pnpm --filter @philo-graph/web build", { cwd: root, shell: true, stdio: "inherit" });
if (build.status !== 0) process.exit(build.status ?? 1);

process.stdout.write(`\nphilo-graph is at http://${host}:${port}\n\n`);
const server = spawn(process.execPath, [resolve(root, "apps/web/.output/server/index.mjs")], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, PORT: port, HOST: host, PHILO_DATA: data },
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
