import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { checksFor, runChecks } from "../hooks/after-edit.ts";
import { humanActors, refusal } from "../hooks/guard.ts";

const DRAFT = `---
type: Thinker
title: Immanuel Kant
description: German philosopher.
generated: { by: drafter/claude, at: "2026-12-24" }
sources:
  - { id: prolegomena, resource: "https://www.gutenberg.org/ebooks/52821", author: "human:immanuel-kant" }
---
`;

describe("edit guard", () => {
  it("AC-002-05 refuses a generated or vendored file and names the source to edit", () => {
    expect(refusal("docs/assets/diagrams/context.svg", "", {})).toMatch(/edit the \.d2 source/);
    expect(refusal("pnpm-lock.yaml", "", {})).toMatch(/pnpm install/);
    expect(refusal("third_party/okf/validate.py", "", {})).toMatch(/unchanged copy/);
    expect(refusal("apps/web/src/routeTree.gen.ts", "", {})).toMatch(/generator/);
    expect(refusal("packages/schema/src/trust.ts", "", {})).toBeUndefined();
  });

  it("AC-002-06 refuses a content edit that adds a human review", () => {
    const reviewed = DRAFT.replace("sources:", 'verified: [{ by: "human:ana", at: "2026-12-25" }]\nsources:');
    expect(refusal("content/en/thinkers/kant.md", DRAFT, { content: reviewed })).toMatch(/only a person/);
    const edit = {
      old_string: "sources:",
      new_string: 'verified: { by: "human:ana", at: "2026-12-25" }\nsources:',
    };
    expect(refusal("content/en/thinkers/kant.md", DRAFT, edit)).toMatch(/human:ana/);
  });

  it("AC-002-06 refuses a content edit that claims a human wrote the text", () => {
    const edit = { old_string: "drafter/claude", new_string: '"human:ana"' };
    expect(refusal("content/en/thinkers/kant.md", DRAFT, edit)).toMatch(/only a person/);
  });

  it("AC-002-06 allows a human author of a source, a machine review, and edits that keep a review", () => {
    expect(humanActors(DRAFT)).toEqual([]);
    const machine = {
      old_string: "sources:",
      new_string: 'verified: [{ by: checker/1, at: "2026-12-25" }]\nsources:',
    };
    expect(refusal("content/en/thinkers/kant.md", DRAFT, machine)).toBeUndefined();
    const reviewed = DRAFT.replace("sources:", 'verified: [{ by: "human:ana", at: "2026-12-25" }]\nsources:');
    const typo = {
      old_string: "German philosopher.",
      new_string: "German philosopher of the Enlightenment.",
    };
    expect(refusal("content/en/thinkers/kant.md", reviewed, typo)).toBeUndefined();
  });

  it("AC-002-06 answers the hook protocol with a deny decision", () => {
    const payload = {
      tool_name: "Write",
      tool_input: {
        file_path: "content/en/thinkers/zz-hook-test.md",
        content: DRAFT.replace("drafter/claude", '"human:ana"'),
      },
    };
    const run = spawnSync(process.execPath, ["scripts/hooks/guard.ts"], {
      input: JSON.stringify(payload),
      encoding: "utf8",
    });
    expect(JSON.parse(run.stdout).hookSpecificOutput).toMatchObject({
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
    });
  });
});

describe("after-edit check", () => {
  const broken = "packages/schema/src/zz-hook-test.ts";
  afterEach(() => rmSync(broken, { force: true }));

  it("AC-002-07 chooses the checks from the path of the edit", () => {
    expect(checksFor("packages/schema/src/trust.ts").map((check) => check.name)).toEqual(["lint", "types"]);
    expect(checksFor("apps/web/src/main.tsx")[1]?.command).toContain("apps/web/tsconfig.json");
    expect(checksFor("content/en/thinkers/kant.md").map((check) => check.name)).toEqual(["content"]);
    expect(checksFor("docs/assets/diagrams/context.d2").map((check) => check.name)).toEqual(["diagram"]);
    expect(checksFor("spikes/renderer/bench.ts")).toEqual([]);
    expect(checksFor("README.md")).toEqual([]);
  });

  it("AC-002-08 shows only the findings of the entity that was edited", () => {
    const keep = checksFor("content/es/thinkers/kant.md")[0]?.keep as (line: string) => boolean;
    expect(keep('error   source-unknown         en/thinkers/kant.md: "x" is cited')).toBe(true);
    expect(keep("error   translation-orphan     es/thinkers/kant.md: there is no English file")).toBe(true);
    expect(keep('error   source-unknown         en/thinkers/hume.md: "x" is cited')).toBe(false);
    expect(keep("warning translation-missing    en/thinkers/kant.md: no fr translation yet")).toBe(false);
    expect(keep("CONTENT FAILED: 3 concepts, 1 languages, 1 errors, 0 warnings")).toBe(false);
  });

  it("AC-002-07 says nothing after a sound edit", () => {
    const payload = { tool_name: "Edit", tool_input: { file_path: "packages/schema/src/trust.ts" } };
    const run = spawnSync(process.execPath, ["scripts/hooks/after-edit.ts"], {
      input: JSON.stringify(payload),
      encoding: "utf8",
    });
    expect(run.stdout).toBe("");
    expect(run.status).toBe(0);
  });

  it("AC-002-07 gives a short reason after an edit that breaks the types", () => {
    writeFileSync(broken, 'export const broken: number = "text";\n');
    const reason = runChecks(broken);
    expect(reason).toMatch(/types failed after the edit/);
    expect(reason).toMatch(/TS2322/);
    expect(reason?.split("\n").length).toBeLessThan(20);
  });
});
