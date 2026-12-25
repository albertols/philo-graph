// Reads the content bundles from disk. One bundle per language: content/en, content/es, content/fr.
// Decision: docs/adr/0002-content-format-okf.md and docs/adr/0004-languages.md

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEPTH_HEADINGS, DEPTHS, type Depth, LANGUAGES, type Language } from "@philo-graph/schema";
import { parse as parseYaml } from "yaml";

/** OKF section 3.1: these names are never concepts. */
const RESERVED = new Set(["index.md", "log.md"]);

export interface ContentFile {
  /** The path from the bundle root, with a leading slash: "/thinkers/kant.md". */
  readonly path: string;
  /** The path from the content root, for messages: "en/thinkers/kant.md". */
  readonly file: string;
  /** Undefined when the file has no frontmatter. */
  readonly frontmatter: Record<string, unknown> | undefined;
  readonly frontmatterError: string | undefined;
  readonly body: string;
}

export interface Bundle {
  readonly language: Language;
  /** The concepts by bundle path. A Markdown file without `type` is not a concept (OKF section 3.2). */
  readonly concepts: ReadonlyMap<string, ContentFile>;
  /** Every other file by bundle path: images and other assets. */
  readonly assets: ReadonlySet<string>;
}

export interface Content {
  readonly root: string;
  readonly bundles: ReadonlyMap<Language, Bundle>;
}

export function splitFrontmatter(text: string): { yaml: string | undefined; body: string } {
  const lines = text.split(/\r?\n/);
  if (lines[0] !== "---") return { yaml: undefined, body: text };
  const end = lines.indexOf("---", 1);
  if (end === -1) return { yaml: undefined, body: text };
  return { yaml: lines.slice(1, end).join("\n"), body: lines.slice(end + 1).join("\n") };
}

/** The frontmatter of a Markdown text as a mapping, or the reason it cannot be read. */
export function parseFrontmatter(text: string): {
  frontmatter: Record<string, unknown> | undefined;
  error: string | undefined;
  body: string;
} {
  const { yaml, body } = splitFrontmatter(text);
  if (yaml === undefined) return { frontmatter: undefined, error: undefined, body };
  try {
    const value: unknown = parseYaml(yaml, { schema: "core", uniqueKeys: true });
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return { frontmatter: undefined, error: "the frontmatter is not a mapping", body };
    }
    return { frontmatter: value as Record<string, unknown>, error: undefined, body };
  } catch (error) {
    const message = error instanceof Error ? (error.message.split("\n")[0] as string) : String(error);
    return { frontmatter: undefined, error: message, body };
  }
}

function readContentFile(absolute: string, path: string, file: string): ContentFile {
  const { frontmatter, error, body } = parseFrontmatter(readFileSync(absolute, "utf8"));
  return { path, file, frontmatter, frontmatterError: error, body };
}

function loadBundle(root: string, language: Language): Bundle {
  const concepts = new Map<string, ContentFile>();
  const assets = new Set<string>();
  const walk = (directory: string, prefix: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue; // OKF section 3.2, rule 4
      const path = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(join(directory, entry.name), path);
      } else if (!entry.name.endsWith(".md")) {
        assets.add(path);
      } else if (!RESERVED.has(entry.name)) {
        const file = readContentFile(join(directory, entry.name), path, `${language}${path}`);
        const isConcept = file.frontmatterError !== undefined || file.frontmatter?.type != null;
        if (isConcept) concepts.set(path, file);
      }
    }
  };
  walk(join(root, language), "");
  return { language, concepts, assets };
}

export function loadContent(root: string): Content {
  const bundles = new Map<Language, Bundle>();
  for (const language of LANGUAGES) {
    if (existsSync(join(root, language))) bundles.set(language, loadBundle(root, language));
  }
  return { root, bundles };
}

/** The first-level sections of a body, by heading text. Fenced code blocks are skipped. */
export function sections(body: string): { heading: string; text: string }[] {
  const result: { heading: string; lines: string[] }[] = [];
  let fence: string | undefined;
  for (const line of body.split(/\r?\n/)) {
    const marker = /^(```+|~~~+)/.exec(line)?.[1];
    if (marker !== undefined) {
      if (fence === undefined) fence = marker;
      else if (marker.startsWith(fence)) fence = undefined;
    }
    const heading = fence === undefined ? /^#\s+(.+?)\s*#*\s*$/.exec(line)?.[1] : undefined;
    if (heading !== undefined) result.push({ heading, lines: [] });
    else result.at(-1)?.lines.push(line);
  }
  return result.map(({ heading, lines }) => ({ heading, text: lines.join("\n").trim() }));
}

/** The text of each depth that the body holds. */
export function depthTexts(body: string): Partial<Record<Depth, string>> {
  const found: Partial<Record<Depth, string>> = {};
  for (const { heading, text } of sections(body)) {
    const depth = DEPTHS.find((candidate) => DEPTH_HEADINGS[candidate] === heading);
    if (depth !== undefined) found[depth] = text;
  }
  return found;
}

/** The labels of the footnotes that the body uses: "[^sep-kant]" gives "sep-kant". */
export function footnoteLabels(body: string): Set<string> {
  const withoutCode = body.replace(/`[^`]*`/g, "");
  return new Set([...withoutCode.matchAll(/\[\^([^\]\s]+)\]/g)].map((match) => match[1] as string));
}

/** The footnote definitions of a body by label: "[^sep-kant]: SEP, section 3." */
export function footnoteDefinitions(body: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const match of body.matchAll(/^\[\^([^\]\s]+)\]:[ \t]*(.*)$/gm)) {
    found.set(match[1] as string, (match[2] as string).trim());
  }
  return found;
}

/** A body without its footnote definitions: the prose that a reader sees. */
export function withoutFootnoteDefinitions(text: string): string {
  return text.replace(/^\[\^[^\]\s]+\]:.*$/gm, "").trim();
}

/**
 * The concepts that a body links to, as bundle paths. A link is relative to the file, as OKF
 * writes it ("hume.md", "../schools/empiricism.md"), or starts at the bundle root ("/thinkers/hume.md").
 */
export function conceptLinks(file: ContentFile): { target: string; path: string | undefined }[] {
  const links: { target: string; path: string | undefined }[] = [];
  const withoutCode = file.body.replace(/`[^`]*`/g, "");
  for (const match of withoutCode.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
    const target = match[1] as string;
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) continue; // a web address or an anchor
    links.push({ target, path: resolveConceptLink(file.path, target) });
  }
  return links;
}

/** The bundle path that a link in the file at `from` points at, or undefined when it leaves the bundle. */
export function resolveConceptLink(from: string, target: string): string | undefined {
  const clean = target.split("#")[0] as string;
  if (!clean.endsWith(".md")) return undefined;
  const parts = clean.startsWith("/") ? [] : from.split("/").slice(1, -1);
  for (const part of clean.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) return undefined;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return `/${parts.join("/")}`;
}

/** The hash a translation records, so a later change of the English text shows as stale. */
export function canonicalHash(file: ContentFile): string {
  const title = typeof file.frontmatter?.title === "string" ? file.frontmatter.title : "";
  const description = typeof file.frontmatter?.description === "string" ? file.frontmatter.description : "";
  return createHash("sha256").update(`${title}\n${description}\n${file.body.trim()}\n`).digest("hex");
}
