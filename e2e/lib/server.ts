// Starts the built web server on a free port, on a database of its own.
// The tests of e2e/ talk to it over HTTP or through a browser.

import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import {
  buildDataset,
  datasetVersion,
  loadContent,
  readWikimedia,
} from "../../packages/pipeline/src/index.ts";
import { buildStore } from "../../packages/store/src/index.ts";

const ROOT = resolve(import.meta.dirname, "../..");
/** The gates build into `PHILO_OUTPUT`. Outside them the tests use the build of `pnpm build`. */
export const BUILD = join(ROOT, "apps/web", process.env.PHILO_OUTPUT ?? ".output");
const SERVER = join(BUILD, "server/index.mjs");
const FIXTURE = join(ROOT, "packages/pipeline/test/fixtures/sample");

export interface Running {
  readonly origin: string;
  /** Sends one stop signal and waits until the process has ended. */
  stop(): Promise<void>;
  /** Ends the process at once. */
  kill(): void;
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once("error", fail);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() =>
        typeof address === "object" && address ? done(address.port) : fail(new Error("no port")),
      );
    });
  });
}

/** Builds the database of the test fixture in a new directory under `parent`, and returns it. */
export async function fixtureDatabase(parent: string): Promise<string> {
  const directory = join(parent, "fixture-db");
  const dataset = buildDataset({
    content: loadContent(FIXTURE),
    wikimedia: readWikimedia(FIXTURE),
    version: datasetVersion(FIXTURE),
  });
  await buildStore(directory, dataset);
  return directory;
}

/** Starts the server on the database in `data`. An empty directory gives a server without a dataset. */
export async function startServer(data: string): Promise<Running> {
  if (!existsSync(SERVER)) throw new Error(`No build at ${SERVER}. Run "pnpm build" first.`);
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  let log = "";
  const server: ChildProcess = spawn(process.execPath, [SERVER], {
    // The server library skips its own shutdown when TEST or CI is set. Without them the server
    // stops here in the way it stops for a person.
    env: {
      ...process.env,
      TEST: undefined,
      CI: undefined,
      PORT: String(port),
      HOST: "127.0.0.1",
      PHILO_DATA: data,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout?.on("data", (chunk) => {
    log += chunk;
  });
  server.stderr?.on("data", (chunk) => {
    log += chunk;
  });
  const stop = async (): Promise<void> => {
    if (server.exitCode !== null) return;
    const closed = new Promise((done) => server.once("exit", done));
    server.kill();
    await closed;
  };

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`The server stopped at once:\n${log}`);
    const up = await fetch(`${origin}/api/health`).then(
      (response) => response.ok,
      () => false,
    );
    if (up) return { origin, stop, kill: () => server.kill("SIGKILL") };
    await new Promise((wait) => setTimeout(wait, 100));
  }
  await stop();
  throw new Error(`The server did not answer in 30 s:\n${log}`);
}
