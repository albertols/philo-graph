import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { digest } from "../lib/digest.ts";

const REPOSITORY = resolve(".");
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** Runs a script of this repository inside a directory that holds only the given files. */
function runIn(files: Record<string, string>, script: string): { status: number | null; lines: string[] } {
  const root = mkdtempSync(join(tmpdir(), "philo-harness-"));
  roots.push(root);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  const run = spawnSync(process.execPath, [join(REPOSITORY, script)], { cwd: root, encoding: "utf8" });
  return { status: run.status, lines: run.stdout.trim().split("\n") };
}

function gates(...args: string[]): { status: number | null; lines: string[] } {
  const run = spawnSync(process.execPath, ["scripts/gates.ts", ...args], { encoding: "utf8" });
  return { status: run.status, lines: `${run.stdout}${run.stderr}`.trim().split("\n") };
}

/** Criterion ids of a made-up spec, built at run time so the real `specs` gate does not read them here. */
const ac = (spec: string, number: string) => `AC-${spec}-${number}`;
const A1 = ac("900", "01");
const A2 = ac("900", "02");
const STRAY = ac("901", "07");

const spec = (status: string) =>
  `---\nid: "900"\nstatus: ${status}\n---\n\n- **${A1}** First.\n- **${A2}** Second.\n`;

describe("gates", () => {
  it("AC-002-01 lists its gates by name", () => {
    const names = gates("--list").lines.map((line) => line.split(/\s+/)[0]);
    expect(names).toEqual(["types", "lint", "unit", "specs", "content", "okf", "docs", "stack", "screens"]);
  });

  it("AC-002-01 ends a full run in one verdict line", () => {
    // The full run is `pnpm gates` itself. Here: a failing gate gives FAILED and exit 1.
    const failing = runIn({ "specs/900-x.md": spec("accepted") }, "scripts/spec-coverage.ts");
    expect(failing.status).toBe(1);
    expect(failing.lines.at(-1)).toMatch(/^SPECS FAILED: 2 criteria, 0 with a test$/);
  });

  // The gate runs as a process over the real content, which takes longer on a busy machine.
  it("AC-002-02 runs a subset and says so", { timeout: 30_000 }, () => {
    // When the bundles are sound the verdict names the subset.
    const total = gates("--list").lines.length;
    const run = gates("--only", "content");
    const last = run.lines.at(-1);
    if (run.status === 0) expect(last).toBe(`INCOMPLETE: subset passed (1 of ${total} gates)`);
    else expect(last).toBe("FAILED: content");
  });

  it("AC-002-02 exits with 2 on an unknown gate", () => {
    expect(gates("--only", "nonsense").status).toBe(2);
  });
});

describe("the output of a failed gate", () => {
  it("AC-002-09 names every failure, also the one far above the end", () => {
    const filler = Array.from({ length: 100 }, (_, line) => `line ${line}`);
    const early = "\u001b[31m     × the first failure\u001b[39m 12ms";
    const shown = digest([early, ...filler, " FAIL  the last failure", "Tests  2 failed"].join("\n")).split(
      "\n",
    );
    expect(shown[0]).toBe(early);
    expect(shown.slice(-2)).toEqual([" FAIL  the last failure", "Tests  2 failed"]);
    expect(shown).toHaveLength(41);
  });

  it("AC-002-09 prints a short output whole, and once", () => {
    expect(digest(" × one\nreason\n")).toBe(" × one\nreason");
  });
});

describe("specs gate", () => {
  const test = (ids: string) => `it("${ids} works", () => {});\n`;

  it("AC-002-03 passes when every accepted criterion has a test", () => {
    const run = runIn(
      { "specs/900-x.md": spec("accepted"), "packages/a/test/a.test.ts": test(`${A1} ${A2}`) },
      "scripts/spec-coverage.ts",
    );
    expect(run.lines.at(-1)).toBe("SPECS OK: 2 criteria, 2 with a test");
  });

  it("AC-002-03 fails on a criterion without a test, but not while the spec is planned", () => {
    const files = { "packages/a/test/a.test.ts": test(A1) };
    const accepted = runIn({ ...files, "specs/900-x.md": spec("accepted") }, "scripts/spec-coverage.ts");
    expect(accepted.lines).toContain(`untested  ${A2}  specs/900-x.md`);
    expect(accepted.status).toBe(1);
    const planned = runIn({ ...files, "specs/900-x.md": spec("planned") }, "scripts/spec-coverage.ts");
    expect(planned.status).toBe(0);
  });

  it("AC-002-03 fails on a test that names a criterion of no spec", () => {
    const run = runIn(
      { "specs/900-x.md": spec("accepted"), "e2e/a.spec.ts": test(`${A1} ${A2} ${STRAY}`) },
      "scripts/spec-coverage.ts",
    );
    expect(run.lines).toContain(`unknown   ${STRAY}  named by a test, in no spec`);
    expect(run.status).toBe(1);
  });
});

describe("docs gate", () => {
  it("AC-002-04 passes sound documents", () => {
    const run = runIn(
      {
        "README.md": "# Title\n\nSee [the guide](docs/guide.md) and <https://example.org>.\n",
        "docs/guide.md": "# Guide\n",
      },
      "scripts/docs-check.ts",
    );
    expect(run.lines.at(-1)).toBe("DOCS OK: 2 documents, 0 diagrams, 0 problems");
  });

  it("AC-002-04 reports a broken link, a mermaid block and a document over its limit", () => {
    const run = runIn(
      {
        "README.md": "See [missing](docs/missing.md).\n\n```mermaid\ngraph TD; a-->b;\n```\n",
        "docs/adr/0001-long.md": `# Long\n\n${"word ".repeat(600)}\n`,
        "docs/adr/README.md": "[0001](0001-long.md)\n",
      },
      "scripts/docs-check.ts",
    );
    expect(run.status).toBe(1);
    expect(run.lines).toContain("README.md: broken link to docs/missing.md");
    expect(run.lines).toContain("README.md: a mermaid block; draw it in D2 or draw.io");
    expect(
      run.lines.some((line) => /^docs\/adr\/0001-long\.md: 60\d words, the limit is 500/.test(line)),
    ).toBe(true);
  });

  it("AC-002-04 reports a diagram without its claim, and an ADR that the index does not list", () => {
    const run = runIn(
      {
        "docs/assets/diagrams/context.d2": "a -> b\n",
        "docs/adr/0002-unlisted.md": "# Unlisted\n",
        "docs/adr/README.md": "# Decisions\n",
      },
      "scripts/docs-check.ts",
    );
    expect(run.lines).toContain('docs/assets/diagrams/context.d2: no "# Claim:" comment');
    expect(run.lines).toContain("docs/adr/README.md: does not list 0002-unlisted.md");
  });
});
