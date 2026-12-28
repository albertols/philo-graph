// Runs every gate, each with its own exit status, and ends in one verdict line.
// Decision: docs/adr/0012-harness.md
//
//   pnpm gates                 every gate; exit 0 only when every gate passed
//   pnpm gates --only lint     one or more gates (comma-separated) while fixing them
//   pnpm gates --list          the names of the gates

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { digest } from "./lib/digest.ts";
import { hasChrome, onPath } from "./lib/files.ts";

interface Gate {
  readonly name: string;
  readonly what: string;
  /** Shell command lines, run in order. They go through `pnpm exec`, so they work on Windows too. */
  readonly commands: readonly string[];
  /** A program that must be installed. Without it the gate cannot run, and the verdict says so. */
  readonly needs?: string;
  /** Variables of the environment for the commands. */
  readonly env?: Readonly<Record<string, string>>;
}

/**
 * The gates build the web application into a directory of their own. `pnpm start` serves from
 * `.output`, and a build that rewrites those files stops a platform that is running.
 */
const TEST_BUILD = { PHILO_OUTPUT: ".output-test" };

/** Google Chrome is an application, not a program on PATH. */
const CHROME = "Google Chrome";
const installed = (program: string): boolean => (program === CHROME ? hasChrome() : onPath(program));

/**
 * One tsconfig per runtime: the Node packages at the root, one in each app, and one for the
 * tests that run code in a browser.
 */
const projects = [
  "tsconfig.json",
  ...apps().map((app) => `apps/${app}/tsconfig.json`),
  "e2e/tsconfig.json",
].filter((file) => existsSync(file));

const GATES: readonly Gate[] = [
  {
    name: "types",
    what: "TypeScript, strict",
    commands: projects.map((project) => `pnpm exec tsc --noEmit -p ${project}`),
  },
  { name: "lint", what: "Biome: lint, format, import order", commands: ["pnpm exec biome check ."] },
  { name: "unit", what: "Vitest", commands: ["pnpm exec vitest run"] },
  {
    name: "specs",
    what: "every acceptance criterion has a test",
    commands: ["node scripts/spec-coverage.ts"],
  },
  {
    name: "content",
    what: "content rules (spec 001)",
    commands: ["node packages/pipeline/src/cli.ts validate content"],
  },
  {
    name: "okf",
    what: "OKF v0.3 reference validator",
    commands: ["node scripts/okf-conformance.ts"],
    needs: "uv",
  },
  {
    name: "docs",
    what: "links, word limits, diagrams, no mermaid",
    commands: ["node scripts/docs-check.ts"],
  },
  {
    name: "stack",
    what: "the built server answers over HTTP (spec 003)",
    commands: [
      "pnpm --filter @philo-graph/web build",
      "pnpm exec vitest run --config e2e/vitest.config.ts stack",
    ],
    env: TEST_BUILD,
  },
  {
    name: "screens",
    what: "the screens in Chrome (specs 006 to 011)",
    commands: [
      "pnpm --filter @philo-graph/web build",
      "pnpm exec vitest run --config e2e/vitest.config.ts screens",
    ],
    needs: CHROME,
    env: TEST_BUILD,
  },
];

function apps(): string[] {
  return existsSync("apps")
    ? readdirSync("apps", { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    : [];
}

function main(argv: readonly string[]): number {
  if (argv.includes("--list")) {
    for (const gate of GATES) process.stdout.write(`${gate.name.padEnd(9)} ${gate.what}\n`);
    return 0;
  }
  const only = argv.includes("--only") ? (argv[argv.indexOf("--only") + 1] ?? "").split(",") : undefined;
  const unknown = (only ?? []).filter((name) => !GATES.some((gate) => gate.name === name));
  if (unknown.length > 0) {
    process.stderr.write(`Unknown gate: ${unknown.join(", ")}. Run "pnpm gates --list".\n`);
    return 2;
  }
  const selected = GATES.filter((gate) => only === undefined || only.includes(gate.name));

  const failed: string[] = [];
  const missing: string[] = [];
  for (const gate of selected) {
    if (gate.needs !== undefined && !installed(gate.needs)) {
      missing.push(`${gate.name} (needs ${gate.needs})`);
      process.stdout.write(`SKIP  ${gate.name.padEnd(9)} ${gate.needs} is not installed\n`);
      continue;
    }
    const started = Date.now();
    let output = "";
    let passed = true;
    for (const command of gate.commands) {
      const run = spawnSync(command, {
        encoding: "utf8",
        shell: true,
        env: { ...process.env, ...gate.env },
      });
      output += `${run.stdout ?? ""}${run.stderr ?? ""}${run.error?.message ?? ""}`;
      if (run.status !== 0) {
        passed = false;
        break;
      }
    }
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    process.stdout.write(`${passed ? "PASS" : "FAIL"}  ${gate.name.padEnd(9)} ${seconds}s  ${gate.what}\n`);
    if (!passed) {
      failed.push(gate.name);
      process.stdout.write(`${digest(output)}\n`);
    }
  }

  if (failed.length > 0) {
    process.stdout.write(`FAILED: ${failed.join(", ")}\n`);
    return 1;
  }
  if (missing.length > 0) {
    process.stdout.write(`INCOMPLETE: could not run ${missing.join(", ")}\n`);
    return 2;
  }
  if (only !== undefined) {
    process.stdout.write(`INCOMPLETE: subset passed (${selected.length} of ${GATES.length} gates)\n`);
    return 0;
  }
  process.stdout.write(`ALL ${GATES.length} GATES PASSED\n`);
  return 0;
}

process.exitCode = main(process.argv.slice(2));
