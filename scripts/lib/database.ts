// The database is rebuilt from the content, never edited (CLAUDE.md). Each state of the content
// has its own directory, named by the version of the dataset, so a running server keeps the
// directory that it opened while a new one is built next to it.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { datasetVersion } from "../../packages/pipeline/src/dataset.ts";

/** How many databases of earlier states of the content stay on disk. */
const KEPT = 2;

/** Returns the directory of the database of the content as it is now. Builds it when it is missing. */
export function ensureDatabase(root: string): string {
  const content = resolve(root, "content");
  const home = resolve(root, ".philo/db");
  const directory = join(home, datasetVersion(content));
  if (existsSync(directory)) return directory;

  process.stdout.write("Building the database from content/ (a few seconds)...\n");
  const build = spawnSync(
    process.execPath,
    [resolve(root, "packages/pipeline/src/cli.ts"), "build", content, directory],
    { cwd: root, stdio: "inherit" },
  );
  if (build.status !== 0) {
    process.stderr.write('The content has errors, so there is no database. Run "pnpm content:validate".\n');
    process.exit(build.status ?? 1);
  }
  prune(home, directory);
  return directory;
}

/** Removes the oldest databases. A directory that is being built (".building-") is left alone. */
function prune(home: string, current: string): void {
  const others = readdirSync(home, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.includes(".building-"))
    .map((entry) => join(home, entry.name))
    .filter((directory) => directory !== current)
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  for (const directory of others.slice(KEPT)) rmSync(directory, { recursive: true, force: true });
}
