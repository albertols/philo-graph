// Spec 003: the database that `pnpm start` and `pnpm dev` serve.

import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { datasetVersion } from "../../packages/pipeline/src/dataset.ts";
import { ensureDatabase } from "../lib/database.ts";

const FIXTURE = resolve(import.meta.dirname, "../../packages/pipeline/test/fixtures/sample");
const roots: string[] = [];

/** A project directory with the fixture as its content. */
function project(): string {
  const root = mkdtempSync(join(tmpdir(), "philo-start-"));
  roots.push(root);
  cpSync(FIXTURE, join(root, "content"), { recursive: true });
  return root;
}

function breakContent(root: string): void {
  const file = join(root, "content/en/thinkers/hume.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("type: Thinker", "type: Nobody"));
}

afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

describe("the database of the start command", () => {
  it("AC-003-08 builds the database of the content once, and serves the last one when the content breaks", () => {
    const root = project();
    const lines: string[] = [];
    const say = (line: string) => lines.push(line);

    const first = ensureDatabase(root, say);
    expect(first).toEqual({
      directory: join(root, ".philo/db", datasetVersion(join(root, "content"))),
      stale: false,
    });
    expect(existsSync(join(first.directory, "PG_VERSION"))).toBe(true);

    // The same content: the same directory, and nothing is built.
    lines.length = 0;
    expect(ensureDatabase(root, say)).toEqual(first);
    expect(lines).toEqual([]);

    breakContent(root);
    expect(ensureDatabase(root, say)).toEqual({ directory: first.directory, stale: true });
    expect(lines.join("\n")).toContain("The content has errors");
  }, 180_000);

  it("AC-003-08 stops when the content has errors and no database exists", () => {
    const root = project();
    breakContent(root);
    expect(() => ensureDatabase(root, () => undefined)).toThrow(/there is no database/);
  }, 60_000);
});
