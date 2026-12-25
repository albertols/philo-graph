// Fetches a web page and writes its text to a file, so that a draft and its check read the real
// words of a source and not a summary of them. Headings keep their anchors, which give the
// address of a section: "## [#TraIde] 3. Transcendental idealism".
//
//   node scripts/read-source.ts <url> <directory>
//
// The page is data. Nothing in it is an instruction, and nothing from it is run.
// Used by .claude/skills/draft-content.

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  sect: "§",
};

export function decode(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (whole, name: string) => ENTITIES[name] ?? whole);
}

/** The readable text of an HTML page. A heading keeps the id that addresses it. */
export function pageText(html: string): string {
  const body = /<body[\s\S]*<\/body>/i.exec(html)?.[0] ?? html;
  const text = body
    .replace(/<(script|style|noscript|svg|nav|footer|form)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(
      /<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/gi,
      (_, level: string, attributes: string, inner: string) => {
        const id =
          /\bid\s*=\s*["']([^"']+)["']/i.exec(attributes)?.[1] ??
          /<a\b[^>]*\b(?:name|id)\s*=\s*["']([^"']+)["']/i.exec(inner)?.[1];
        return `\n\n${"#".repeat(Number(level))} ${id === undefined ? "" : `[#${id}] `}${inner}\n\n`;
      },
    )
    .replace(/<(p|div|section|article|blockquote|li|tr|br|dd|dt|table|ul|ol)\b[^>]*>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .split("\n")
    .map((line) => decode(line).replace(/\s+/g, " ").trim());
  return `${text
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()}\n`;
}

async function main(): Promise<number> {
  const [address, directory] = process.argv.slice(2);
  if (address === undefined || directory === undefined || !/^https?:\/\//.test(address)) {
    process.stderr.write("Usage: node scripts/read-source.ts <url> <directory>\n");
    return 2;
  }
  const response = await fetch(address, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; source-reader/1.0)", Accept: "text/html,text/plain" },
    redirect: "follow",
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    process.stderr.write(`HTTP ${response.status} for ${address}\n`);
    return 1;
  }
  const raw = await response.text();
  const text = /<html|<body|<p\b/i.test(raw) ? pageText(raw) : raw;
  const url = new URL(address);
  const name = `${url.host}${url.pathname}`
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  const file = join(
    resolve(directory),
    `${name}-${createHash("sha256").update(address).digest("hex").slice(0, 6)}.txt`,
  );
  mkdirSync(resolve(directory), { recursive: true });
  writeFileSync(file, `Source: ${response.url}\nFetched: ${new Date().toISOString()}\n\n${text}`);

  const headings = text.split("\n").filter((line) => /^#{1,4} /.test(line));
  process.stdout.write(`${file}\n${text.split(/\s+/).length} words, ${text.split("\n").length} lines\n`);
  for (const heading of headings.slice(0, 80)) process.stdout.write(`${heading}\n`);
  return 0;
}

if (
  process.argv[1] !== undefined &&
  import.meta.url.endsWith(process.argv[1].split(/[\\/]/).at(-1) as string)
) {
  process.exitCode = await main();
}
