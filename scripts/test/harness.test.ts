import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { loadContent, validateContent } from "../../packages/pipeline/src/index.ts";
import { onPath } from "../lib/files.ts";

const FIXTURE = "packages/pipeline/test/fixtures/sample";
const hasUv = onPath("uv");

describe("the committed fixture", () => {
  it("AC-001-01 passes the content rules without an error", () => {
    const report = validateContent(loadContent(FIXTURE));
    expect(report.findings.filter((finding) => finding.level === "error")).toEqual([]);
    expect(report.concepts).toBe(5);
  });

  it.skipIf(!hasUv)(
    "AC-001-15 passes the OKF v0.3 reference validator, and so do the content bundles",
    () => {
      const run = spawnSync(process.execPath, ["scripts/okf-conformance.ts"], { encoding: "utf8" });
      expect(run.stdout.trim().split("\n").at(-1)).toMatch(/^OKF OK: \d+ bundles, 0 not conformant$/);
    },
    // It reads the whole content, so its time grows with it.
    60_000,
  );
});
