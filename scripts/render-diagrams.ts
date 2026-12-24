// Renders docs/assets/diagrams/*.d2 to SVG and records the hash of each source.
// Decision: docs/adr/0013-documentation.md
//
//   node scripts/render-diagrams.ts          report the diagrams that are stale (exit 1)
//   node scripts/render-diagrams.ts --fix    render the stale ones (needs the d2 program)

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const DIAGRAMS = "docs/assets/diagrams";
const MANIFEST = join(DIAGRAMS, "rendered.json");

/** The diagram sources. A name that starts with "_" is shared style, not a figure. */
export function diagramSources(): string[] {
  if (!existsSync(DIAGRAMS)) return [];
  return readdirSync(DIAGRAMS)
    .filter((name) => name.endsWith(".d2") && !name.startsWith("_"))
    .sort();
}

/** A figure changes when its source or a shared style file changes. */
function sourceHash(name: string): string {
  const hash = createHash("sha256").update(readFileSync(join(DIAGRAMS, name)));
  for (const shared of readdirSync(DIAGRAMS).filter((file) => file.startsWith("_") && file.endsWith(".d2"))) {
    hash.update(readFileSync(join(DIAGRAMS, shared)));
  }
  return hash.digest("hex");
}

export function staleDiagrams(): string[] {
  const manifest: Record<string, string> = existsSync(MANIFEST)
    ? JSON.parse(readFileSync(MANIFEST, "utf8"))
    : {};
  return diagramSources().filter(
    (name) =>
      manifest[name] !== sourceHash(name) || !existsSync(join(DIAGRAMS, name.replace(/\.d2$/, ".svg"))),
  );
}

function main(argv: readonly string[]): number {
  const stale = staleDiagrams();
  if (!argv.includes("--fix")) {
    for (const name of stale) process.stdout.write(`stale  ${join(DIAGRAMS, name)}\n`);
    process.stdout.write(
      `${stale.length === 0 ? "DIAGRAMS OK" : "DIAGRAMS STALE"}: ${diagramSources().length} sources, ${stale.length} stale\n`,
    );
    return stale.length === 0 ? 0 : 1;
  }
  const manifest: Record<string, string> = {};
  for (const name of diagramSources()) {
    if (stale.includes(name)) {
      const source = join(DIAGRAMS, name);
      const run = spawnSync("d2", ["--pad", "24", source, source.replace(/\.d2$/, ".svg")], {
        encoding: "utf8",
      });
      if (run.status !== 0) {
        process.stderr.write(`${run.stderr ?? run.error?.message ?? "d2 failed"}\n`);
        return 1;
      }
      process.stdout.write(`rendered  ${source}\n`);
    }
    manifest[name] = sourceHash(name);
  }
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  return 0;
}

if (process.argv[1]?.endsWith("render-diagrams.ts")) process.exitCode = main(process.argv.slice(2));
