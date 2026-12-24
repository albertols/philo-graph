// PreToolUse hook for Edit and Write. It refuses two kinds of edit and allows the rest:
//   1. a generated or vendored file, which has a source that must be edited instead;
//   2. a content file that gains a "human:" actor in `generated` or `verified`.
//      Only a person records a human review. Decision: docs/adr/0005-content-trust.md
// Spec: specs/002-harness.md

import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseFrontmatter } from "../../packages/pipeline/src/bundle.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const GENERATED: readonly (readonly [RegExp, string])[] = [
  [
    /^docs\/assets\/diagrams\/.*\.svg$/,
    "edit the .d2 source, then run: node scripts/render-diagrams.ts --fix",
  ],
  [/^docs\/assets\/diagrams\/rendered\.json$/, "run: node scripts/render-diagrams.ts --fix"],
  [/\.gen\.ts$/, "edit the schema or the generator that writes this file"],
  [/^pnpm-lock\.yaml$/, "change package.json and run: pnpm install"],
  [/^third_party\//, "this is an unchanged copy; see the README beside it for how to update it"],
];

export interface EditInput {
  readonly file_path?: string;
  readonly content?: string;
  readonly old_string?: string;
  readonly new_string?: string;
  readonly replace_all?: boolean;
}

/** The human actors that vouch for a content file: its author and its reviewers. */
export function humanActors(text: string): string[] {
  const { frontmatter } = parseFrontmatter(text);
  if (frontmatter === undefined) return [];
  const { generated, verified } = frontmatter;
  const events = [generated, ...(Array.isArray(verified) ? verified : [verified])];
  return events.flatMap((event) => {
    const by = (event as { by?: unknown } | null | undefined)?.by;
    const at = (event as { at?: unknown } | null | undefined)?.at;
    return typeof by === "string" && by.startsWith("human:") ? [`${by} ${String(at ?? "")}`] : [];
  });
}

/** The text of the file after the edit. */
export function textAfter(before: string, input: EditInput): string {
  if (input.content !== undefined) return input.content;
  if (input.old_string === undefined || input.new_string === undefined) return before;
  return input.replace_all === true
    ? before.split(input.old_string).join(input.new_string)
    : before.replace(input.old_string, () => input.new_string as string);
}

/** The reason to refuse the edit, or undefined to allow it. */
export function refusal(path: string, before: string, input: EditInput): string | undefined {
  const generated = GENERATED.find(([pattern]) => pattern.test(path));
  if (generated !== undefined) return `${path} is generated or vendored: ${generated[1]}.`;

  if (/^content\/.*\.md$/.test(path)) {
    const known = new Set(humanActors(before));
    const added = humanActors(textAfter(before, input)).filter((actor) => !known.has(actor));
    if (added.length > 0) {
      return `${path}: only a person may record a human author or a human review (${added.join(", ")}). Leave "generated" and "verified" to name the tool that did the work, and ask the user to review.`;
    }
  }
  return undefined;
}

function main(): void {
  let input: EditInput;
  try {
    input = (JSON.parse(readFileSync(0, "utf8")) as { tool_input?: EditInput }).tool_input ?? {};
  } catch {
    return; // not a payload this hook understands: allow
  }
  if (input.file_path === undefined) return;
  const absolute = resolve(ROOT, input.file_path);
  const path = relative(ROOT, absolute).split("\\").join("/");
  if (path.startsWith("..")) return;
  const before = existsSync(absolute) ? readFileSync(absolute, "utf8") : "";
  const reason = refusal(path, before, input);
  if (reason === undefined) return;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      },
    }),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
