// One command for the whole platform: build the web application, then serve it with the API
// inside, on one port. Node only.
//
//   pnpm start               http://127.0.0.1:4300
//   PORT=5000 pnpm start     another port
//
// PHILO_DATA is the directory of the database (default: .philo/db in the repository).

import { spawn, spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const port = process.env.PORT ?? "4300";

const build = spawnSync("pnpm --filter @philo-graph/web build", { cwd: root, shell: true, stdio: "inherit" });
if (build.status !== 0) process.exit(build.status ?? 1);

const server = spawn(process.execPath, [resolve(root, "apps/web/.output/server/index.mjs")], {
  cwd: root,
  stdio: "inherit",
  env: {
    ...process.env,
    PORT: port,
    HOST: process.env.HOST ?? "127.0.0.1",
    PHILO_DATA: process.env.PHILO_DATA ?? resolve(root, ".philo/db"),
  },
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
