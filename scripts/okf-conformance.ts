// Runs the OKF v0.3 reference validator on every bundle. Spec: specs/001-content-format.md, AC-001-15.
// The English bundle must pass with --strict. A translation must pass without errors: its footnotes
// cite the sources of the English file, which the reference validator reports as a warning.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CANONICAL_LANGUAGE, LANGUAGES } from "../packages/schema/src/index.ts";

const ROOTS = ["content", "packages/pipeline/test/fixtures/sample"];
const VALIDATOR = "third_party/okf/validate.py";

let failures = 0;
let checked = 0;
for (const root of ROOTS) {
  for (const language of LANGUAGES) {
    const bundle = join(root, language);
    if (!existsSync(bundle)) continue;
    const strict = language === CANONICAL_LANGUAGE ? ["--strict"] : [];
    const run = spawnSync(
      "uv",
      ["run", "--no-project", "--quiet", "--with", "pyyaml", "python", "-I", VALIDATOR, bundle, ...strict],
      { encoding: "utf8" },
    );
    checked += 1;
    const lines = `${run.stdout}${run.stderr}`.trim().split("\n");
    if (run.status !== 0) {
      failures += 1;
      process.stdout.write(`${lines.join("\n")}\n`);
    }
    process.stdout.write(`${run.status === 0 ? "ok  " : "FAIL"}  ${bundle}  ${lines.at(-1) ?? ""}\n`);
  }
}
process.stdout.write(
  `${failures === 0 ? "OKF OK" : "OKF FAILED"}: ${checked} bundles, ${failures} not conformant\n`,
);
process.exitCode = failures === 0 ? 0 : 1;
