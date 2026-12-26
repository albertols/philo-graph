#!/usr/bin/env node
// The command line of the pipeline: validate the content, refresh what comes from Wikimedia,
// build the database.

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { CANONICAL_LANGUAGE } from "@philo-graph/schema";
import { buildStore } from "@philo-graph/store";
import { canonicalHash, loadContent } from "./bundle.ts";
import { buildDataset, datasetVersion } from "./dataset.ts";
import { validateContent, verdict } from "./validate.ts";
import { ingest, politeFetch, readWikimedia } from "./wikimedia.ts";

const USAGE = `Usage:
  philo validate <content directory> [--strict] [--json]
  philo hash <content directory> <path>      the hash that a translation records, for "/thinkers/kant.md"
  philo ingest <content directory>           refresh names and summaries from Wikidata and Wikipedia (network)
  philo build <content directory> <database directory>
                                             build a new database from the content

  --strict   warnings fail too (used for a release)
  --json     print the findings as JSON
`;

const COMMANDS = new Set(["validate", "hash", "ingest", "build"]);

async function main(argv: readonly string[]): Promise<number> {
  const [command, ...rest] = argv;
  const flags = new Set(rest.filter((argument) => argument.startsWith("--")));
  const [directory, second] = rest.filter((argument) => !argument.startsWith("--"));
  if (command === undefined || !COMMANDS.has(command) || directory === undefined) {
    process.stderr.write(USAGE);
    return 2;
  }
  const root = resolve(directory);
  if (!existsSync(root)) {
    process.stderr.write(`No such directory: ${root}\n`);
    return 2;
  }
  const content = loadContent(root);

  if (command === "hash") {
    const file = content.bundles.get(CANONICAL_LANGUAGE)?.concepts.get(second ?? "");
    if (file === undefined) {
      process.stderr.write(
        `No English concept at "${second ?? ""}". Give a bundle path such as /thinkers/kant.md\n`,
      );
      return 2;
    }
    process.stdout.write(`${canonicalHash(file)}\n`);
    return 0;
  }

  if (command === "ingest") {
    const report = await ingest(root, content, politeFetch());
    for (const problem of report.problems) process.stdout.write(`problem ${problem}\n`);
    process.stdout.write(`INGEST DONE: ${report.entities} entities, ${report.problems.length} problems\n`);
    return 0;
  }

  const report = validateContent(content);
  const result = verdict(report, flags.has("--strict"));

  if (command === "build") {
    if (second === undefined) {
      process.stderr.write(USAGE);
      return 2;
    }
    if (!result.ok) {
      for (const finding of report.findings.filter((entry) => entry.level === "error")) {
        process.stdout.write(`error   ${finding.code.padEnd(22)} ${finding.file}: ${finding.message}\n`);
      }
      process.stdout.write(`${result.line}\nDATASET FAILED: the content has errors; nothing was written\n`);
      return 1;
    }
    const dataset = buildDataset({ content, wikimedia: readWikimedia(root), version: datasetVersion(root) });
    await buildStore(resolve(second), dataset);
    process.stdout.write(
      `DATASET OK: ${dataset.entities.en.length} entities, ${dataset.graphs.en.edges.length} edges, ${dataset.assets.length} images, version ${dataset.version}\n`,
    );
    return 0;
  }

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

process.exitCode = await main(process.argv.slice(2));
