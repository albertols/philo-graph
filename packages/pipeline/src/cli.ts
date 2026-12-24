#!/usr/bin/env node
// The command line of the pipeline. From M1 it also ingests, bakes and seeds.

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { CANONICAL_LANGUAGE } from "@philo-graph/schema";
import { canonicalHash, loadContent } from "./bundle.ts";
import { validateContent, verdict } from "./validate.ts";

const USAGE = `Usage:
  philo validate <content directory> [--strict] [--json]
  philo hash <content directory> <path>      the hash that a translation records, for "/thinkers/kant.md"

  --strict   warnings fail too (used for a release)
  --json     print the findings as JSON
`;

function main(argv: readonly string[]): number {
  const [command, ...rest] = argv;
  const flags = new Set(rest.filter((argument) => argument.startsWith("--")));
  const directory = rest.find((argument) => !argument.startsWith("--"));
  if ((command !== "validate" && command !== "hash") || directory === undefined) {
    process.stderr.write(USAGE);
    return 2;
  }
  const root = resolve(directory);
  if (!existsSync(root)) {
    process.stderr.write(`No such directory: ${root}\n`);
    return 2;
  }
  if (command === "hash") {
    const path = rest.filter((argument) => !argument.startsWith("--"))[1];
    const file = loadContent(root)
      .bundles.get(CANONICAL_LANGUAGE)
      ?.concepts.get(path ?? "");
    if (file === undefined) {
      process.stderr.write(
        `No English concept at "${path ?? ""}". Give a bundle path such as /thinkers/kant.md\n`,
      );
      return 2;
    }
    process.stdout.write(`${canonicalHash(file)}\n`);
    return 0;
  }
  const report = validateContent(loadContent(root));
  const result = verdict(report, flags.has("--strict"));
  if (flags.has("--json")) {
    process.stdout.write(`${JSON.stringify({ ...report, ok: result.ok }, null, 2)}\n`);
  } else {
    for (const finding of report.findings) {
      process.stdout.write(
        `${finding.level.padEnd(7)} ${finding.code.padEnd(22)} ${finding.file}: ${finding.message}\n`,
      );
    }
  }
  process.stdout.write(`${result.line}\n`);
  return result.ok ? 0 : 1;
}

process.exitCode = main(process.argv.slice(2));
