// The database is rebuilt from the content, never edited (CLAUDE.md). Each state of the content
// has its own directory, named by the version of the dataset, so a running server keeps the
// directory that it opened while a new one is built next to it. Spec: specs/003-stack-skeleton.md

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { datasetVersion } from "../../packages/pipeline/src/dataset.ts";

/** How many databases of earlier states of the content stay on disk. */
const KEPT = 2;
const CLI = resolve(import.meta.dirname, "../../packages/pipeline/src/cli.ts");

export interface Database {
  readonly directory: string;
  /** True when the content has errors and this is the database of an earlier state of it. */
  readonly stale: boolean;
}

/**
 * Returns the database of the content under `root` as it is now, and builds it when it is
 * missing. Content with errors gives the newest database that exists, or an error when there
 * is none.
 */
export function ensureDatabase(root: string, say: (line: string) => void = print): Database {
  const content = resolve(root, "content");
  const home = resolve(root, ".philo/db");
  const directory = join(home, datasetVersion(content));
  if (existsSync(directory)) return { directory, stale: false };

  say("Building the database from content/ (a few seconds)...");
  const build = spawnSync(process.execPath, [CLI, "build", content, directory], {
    cwd: root,
    stdio: say === print ? "inherit" : "pipe",
  });
  if (build.status === 0) {
    for (const old of databases(home, directory).slice(KEPT)) rmSync(old, { recursive: true, force: true });
    return { directory, stale: false };
  }

  const last = databases(home, directory)[0];
  if (last === undefined) {
    throw new Error('The content has errors, so there is no database. Run "pnpm content:validate".');
  }
  say("");
  say("The content has errors, so no new database was built. This is the last one that was built:");
  say('a text that changed since then shows its earlier state. See "pnpm content:validate".');
  say("");
  return { directory: last, stale: true };
}

function print(line: string): void {
  process.stdout.write(`${line}\n`);
}

/** The other databases, newest first. A directory that is being built (".building-") is left out. */
function databases(home: string, current: string): string[] {
  if (!existsSync(home)) return [];
  return readdirSync(home, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.includes(".building-"))
    .map((entry) => join(home, entry.name))
    .filter((directory) => directory !== current && existsSync(join(directory, "PG_VERSION")))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
}

/** For a command: the directory of the database, or the end of the command with the reason. */
export function databaseOrExit(root: string): string {
  try {
    return ensureDatabase(root).directory;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }
}
