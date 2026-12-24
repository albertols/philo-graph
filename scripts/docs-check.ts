// The documentation rules: links resolve, no mermaid, each document keeps to its word limit,
// each diagram states its claim and is rendered. Decision: docs/adr/0013-documentation.md

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { markdownFiles } from "./lib/files.ts";
import { DIAGRAMS, diagramSources, staleDiagrams } from "./render-diagrams.ts";

/** Word limits by document kind, as `wc -w` counts them. The first pattern that matches wins. */
const WORD_LIMITS: readonly (readonly [RegExp, number])[] = [
  [/^README\.md$/, 1200],
  [/^CLAUDE\.md$/, 900],
  [/^docs\/adr\/\d{4}-.*\.md$/, 500],
  [/^specs\/\d{3}-.*\.md$/, 700],
  [/^\.claude\/skills\/[^/]+\/SKILL\.md$/, 900],
  [/^docs\/howto\/.*\.md$/, 800],
];

const DOCUMENTS = markdownFiles([
  "README.md",
  "CLAUDE.md",
  "CHANGELOG.md",
  "docs",
  "specs",
  ".claude",
  "content",
]);
const problems: string[] = [];

function withoutCode(text: string): string {
  return text.replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, "").replace(/`[^`\n]*`/g, "");
}

for (const file of DOCUMENTS) {
  const text = readFileSync(file, "utf8");

  if (/^```\s*mermaid/m.test(text)) problems.push(`${file}: a mermaid block; draw it in D2 or draw.io`);

  const limit = WORD_LIMITS.find(([pattern]) => pattern.test(file))?.[1];
  const words = text.split(/\s+/).filter(Boolean).length;
  if (limit !== undefined && words > limit) {
    problems.push(
      `${file}: ${words} words, the limit is ${limit}; split it or link the page that owns the rest`,
    );
  }

  const prose = withoutCode(text);
  const targets = [
    ...prose.matchAll(/!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?[^)]*\)/g), // [text](target) and ![alt](target)
    ...prose.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g), // a figure with a width
  ];
  for (const match of targets) {
    const target = (match[1] as string).split("#")[0] as string;
    if (target === "" || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue; // an anchor or a URL
    const resolved = target.startsWith("/") ? join(".", target) : normalize(join(dirname(file), target));
    if (file.startsWith("content/")) continue; // bundle links follow OKF rules; `philo validate` owns them
    if (!existsSync(decodeURIComponent(resolved))) problems.push(`${file}: broken link to ${target}`);
  }
}

const everything = DOCUMENTS.map((file) => readFileSync(file, "utf8")).join("\n");
for (const name of diagramSources()) {
  const source = readFileSync(join(DIAGRAMS, name), "utf8");
  if (!/^# Claim: \S/m.test(source)) problems.push(`${DIAGRAMS}/${name}: no "# Claim:" comment`);
  if (!/^# Code: \S/m.test(source)) problems.push(`${DIAGRAMS}/${name}: no "# Code:" comment`);
  const svg = name.replace(/\.d2$/, ".svg");
  if (!everything.includes(svg)) problems.push(`${DIAGRAMS}/${svg}: no document shows this figure`);
}
for (const name of staleDiagrams()) {
  problems.push(`${DIAGRAMS}/${name}: not rendered; run "node scripts/render-diagrams.ts --fix"`);
}

const adrs = markdownFiles(["docs/adr"]).filter((file) => /\/\d{4}-/.test(file));
const index = existsSync("docs/adr/README.md") ? readFileSync("docs/adr/README.md", "utf8") : "";
for (const file of adrs) {
  const name = file.split("/").at(-1) as string;
  if (!index.includes(name)) problems.push(`docs/adr/README.md: does not list ${name}`);
}

for (const problem of problems) process.stdout.write(`${problem}\n`);
const ok = problems.length === 0;
process.stdout.write(
  `${ok ? "DOCS OK" : "DOCS FAILED"}: ${DOCUMENTS.length} documents, ${diagramSources().length} diagrams, ${problems.length} problems\n`,
);
process.exitCode = ok ? 0 : 1;
