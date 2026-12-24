// Spec-driven development: every acceptance criterion of an accepted spec has a test that names it,
// and no test names a criterion that does not exist. Decision: docs/adr/0012-harness.md

import { readFileSync } from "node:fs";
import { frontmatterOf, markdownFiles, sourceFiles } from "./lib/files.ts";

const CRITERION = /AC-\d{3}-\d{2}/g;

const required = new Map<string, string>(); // criterion -> spec file
const declared = new Set<string>();
for (const file of markdownFiles(["specs"])) {
  const text = readFileSync(file, "utf8");
  const ids = [...text.matchAll(/\*\*(AC-\d{3}-\d{2})\*\*/g)].map((match) => match[1] as string);
  for (const id of ids) declared.add(id);
  if (frontmatterOf(text)?.status === "accepted") for (const id of ids) required.set(id, file);
}

const tested = new Set<string>();
for (const file of sourceFiles(["packages", "apps", "scripts", "e2e"], /\.(test|spec)\.tsx?$/)) {
  for (const match of readFileSync(file, "utf8").matchAll(CRITERION)) tested.add(match[0]);
}

const untested = [...required].filter(([id]) => !tested.has(id));
const unknown = [...tested].filter((id) => !declared.has(id));
for (const [id, file] of untested) process.stdout.write(`untested  ${id}  ${file}\n`);
for (const id of unknown) process.stdout.write(`unknown   ${id}  named by a test, in no spec\n`);

const ok = untested.length === 0 && unknown.length === 0;
const covered = required.size - untested.length;
process.stdout.write(
  `${ok ? "SPECS OK" : "SPECS FAILED"}: ${required.size} criteria, ${covered} with a test\n`,
);
process.exitCode = ok ? 0 : 1;
