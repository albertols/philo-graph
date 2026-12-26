// The development server of the web application, on the database of the content as it is now.
// A change of the content needs a restart: the database is built once, at the start.
//
//   pnpm dev                 http://127.0.0.1:4300, with hot reload of the screens

import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { databaseOrExit } from "./lib/database.ts";

const root = resolve(import.meta.dirname, "..");
const data = process.env.PHILO_DATA ?? databaseOrExit(root);

const server = spawn("pnpm --filter @philo-graph/web dev", {
  cwd: root,
  shell: true,
  stdio: "inherit",
  env: { ...process.env, PHILO_DATA: data },
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
