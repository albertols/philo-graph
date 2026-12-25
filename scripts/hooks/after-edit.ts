// PostToolUse hook for Edit and Write. It checks only what the edit can have broken and
// says nothing when the check passes, so a good edit costs no tokens.
//   code      lint errors of that file, then the types of its project
//   content   the content rules (spec 001)
//   diagram   renders the figure again
// It never rewrites the edited file. Formatting is one command before the gates: pnpm format.
// Spec: specs/002-harness.md

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const BIN = "node_modules/.bin";
const MAX_LINES = 14;
const WINDOWS = process.platform === "win32";

/** Quotes an argument for a shell command line when it needs it. */
const quote = (argument: string) =>
  /[\s"&|<>^()]/.test(argument) ? `"${argument.replaceAll('"', '\\"')}"` : argument;

/**
 * Starts one check. On Windows an entry of node_modules/.bin is a .cmd file, and Node starts a
 * .cmd file only through a shell.
 */
function start(program: string, rest: readonly string[]) {
  if (WINDOWS && program.startsWith(BIN)) {
    const line = [`${program.split("/").join("\\")}.cmd`, ...rest].map(quote).join(" ");
    return spawnSync(line, { cwd: ROOT, encoding: "utf8", shell: true });
  }
  return spawnSync(program, [...rest], { cwd: ROOT, encoding: "utf8" });
}

interface Check {
  readonly name: string;
  readonly command: readonly string[];
  /** Keeps the lines worth showing. */
  readonly keep?: (line: string) => boolean;
  /** True when a failure with no line kept is somebody else's: the check then says nothing. */
  readonly scoped?: boolean;
}

/** The checks for one edited path, relative to the repository root. */
export function checksFor(path: string): Check[] {
  if (/^(spikes|node_modules|third_party)\//.test(path)) return [];
  if (/\.(ts|tsx|mts|js|mjs|jsx)$/.test(path)) {
    const own = /^(apps\/[^/]+|prototypes|e2e)\//.exec(path)?.[1]; // a browser project has its own tsconfig
    const project = own !== undefined ? `${own}/tsconfig.json` : "tsconfig.json";
    return [
      { name: "lint", command: [`${BIN}/biome`, "lint", "--diagnostic-level=error", path] },
      {
        name: "types",
        command: [`${BIN}/tsc`, "--noEmit", "-p", project],
        keep: (line) => line.includes("error TS"),
      },
    ];
  }
  if (/^content\//.test(path)) {
    // "content/es/thinkers/kant.md" is the entity "/thinkers/kant.md" in every language. Only its
    // findings are shown, so that two agents can draft two entities side by side.
    const entity = /^content\/[a-z]+(\/.+\.md)$/.exec(path)?.[1];
    return [
      {
        name: "content",
        command: [process.execPath, "packages/pipeline/src/cli.ts", "validate", "content"],
        keep: (line) => line.startsWith("error") && (entity === undefined || line.includes(`${entity}:`)),
        scoped: true,
      },
    ];
  }
  if (/^docs\/assets\/diagrams\/.*\.d2$/.test(path)) {
    return [{ name: "diagram", command: [process.execPath, "scripts/render-diagrams.ts", "--fix"] }];
  }
  return [];
}

export function runChecks(path: string): string | undefined {
  const failures: string[] = [];
  for (const check of checksFor(path)) {
    const [program, ...rest] = check.command as [string, ...string[]];
    if (program.startsWith(BIN) && !existsSync(resolve(ROOT, program))) continue; // before `pnpm install`
    const run = start(program, rest);
    if (run.status === 0) continue;
    if (run.error !== undefined) {
      failures.push(`${check.name} could not run after the edit of ${path}: ${run.error.message}`);
      continue;
    }
    const lines = `${run.stdout ?? ""}${run.stderr ?? ""}`
      .split("\n")
      .filter((line) => line.trim() !== "" && (check.keep?.(line) ?? true));
    if (check.scoped === true && lines.length === 0) continue;
    const shown = lines.slice(0, MAX_LINES);
    if (lines.length > shown.length) shown.push(`... ${lines.length - shown.length} more lines`);
    failures.push(`${check.name} failed after the edit of ${path}:\n${shown.join("\n")}`);
  }
  return failures.length === 0 ? undefined : failures.join("\n\n");
}

function main(): void {
  let filePath: string | undefined;
  try {
    filePath = (JSON.parse(readFileSync(0, "utf8")) as { tool_input?: { file_path?: string } }).tool_input
      ?.file_path;
  } catch {
    return;
  }
  if (filePath === undefined) return;
  const path = relative(ROOT, resolve(ROOT, filePath)).split("\\").join("/");
  if (path.startsWith("..")) return;
  const reason = runChecks(path);
  if (reason !== undefined) process.stdout.write(JSON.stringify({ decision: "block", reason }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
