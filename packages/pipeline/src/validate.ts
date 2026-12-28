// The content rules. Spec: specs/001-content-format.md

import {
  CANONICAL_LANGUAGE,
  type CanonicalFrontmatter,
  canonicalFrontmatter,
  DEPTH_HEADINGS,
  DEPTHS,
  depthWordLimit,
  ENTITY_DIRECTORIES,
  type EntityType,
  FACT_KEYS,
  isEdgeAllowed,
  KNOWN_EXTENSION_KEYS,
  LANGUAGES,
  type Language,
  type SchemaError,
  translationFrontmatter,
  trustTier,
} from "@philo-graph/schema";
import {
  type Bundle,
  type Content,
  type ContentFile,
  canonicalHash,
  conceptLinks,
  depthTexts,
  footnoteDefinitions,
  footnoteLabels,
  sections,
  withoutFootnoteDefinitions,
} from "./bundle.ts";

export interface Finding {
  readonly level: "error" | "warning";
  readonly code: string;
  readonly file: string;
  readonly message: string;
}

export interface Report {
  readonly findings: readonly Finding[];
  readonly concepts: number;
  readonly languages: readonly Language[];
}

type Parsed = { file: ContentFile; data: CanonicalFrontmatter };

function schemaFindings(file: ContentFile, error: SchemaError): Finding[] {
  return error.issues.map((issue) => ({
    level: "error",
    code: "frontmatter-invalid",
    file: file.file,
    message: `${issue.path.join(".") || "frontmatter"}: ${issue.message}`,
  }));
}

function extensionKeyFindings(file: ContentFile): Finding[] {
  return Object.keys(file.frontmatter ?? {})
    .filter((key) => key.startsWith("x-philo-") && !KNOWN_EXTENSION_KEYS.has(key))
    .map((key) => ({
      level: "warning",
      code: "unknown-extension-key",
      file: file.file,
      message: `"${key}" is not a key of this project; check the spelling`,
    }));
}

function sectionFindings(file: ContentFile, language: Language): Finding[] {
  const findings: Finding[] = [];
  const allowed = DEPTHS.map((depth) => DEPTH_HEADINGS[depth]);
  let last = -1;
  for (const { heading } of sections(file.body)) {
    const position = allowed.indexOf(heading);
    if (position === -1) {
      findings.push({
        level: "error",
        code: "section-unknown",
        file: file.file,
        message: `"# ${heading}" is not a depth; use ${allowed.map((name) => `"# ${name}"`).join(", ")}`,
      });
    } else if (position <= last) {
      findings.push({
        level: "error",
        code: "section-order",
        file: file.file,
        message: `"# ${heading}" is repeated or out of order; the order is ${allowed.join(", ")}`,
      });
    } else {
      last = position;
    }
  }
  for (const depth of DEPTHS) {
    const text = depthTexts(file.body)[depth];
    if (text === undefined || text === "") continue;
    const prose = withoutFootnoteDefinitions(text);
    const words = prose.split(/\s+/).filter(Boolean).length;
    const limit = depthWordLimit(depth, language);
    if (words > limit) {
      findings.push({
        level: "error",
        code: "depth-too-long",
        file: file.file,
        message: `"# ${DEPTH_HEADINGS[depth]}" has ${words} words; the most is ${limit}`,
      });
    }
    if (footnoteLabels(prose).size === 0) {
      findings.push({
        level: "error",
        code: "text-unsourced",
        file: file.file,
        message: `"# ${DEPTH_HEADINGS[depth]}" cites no source; every factual sentence needs a footnote`,
      });
    }
  }
  return findings;
}

/** A footnote that the text uses needs its note, and a link to a concept needs its file. */
function referenceFindings(file: ContentFile, concepts: ReadonlySet<string>): Finding[] {
  const findings: Finding[] = [];
  const defined = footnoteDefinitions(file.body);
  for (const label of footnoteLabels(withoutFootnoteDefinitions(file.body))) {
    if (!defined.has(label)) {
      findings.push({
        level: "error",
        code: "footnote-undefined",
        file: file.file,
        message: `"[^${label}]" is used but the body has no note "[^${label}]: ..."`,
      });
    }
  }
  for (const { target, path } of conceptLinks(file)) {
    if (path === undefined || !concepts.has(path)) {
      findings.push({
        level: "error",
        code: "link-target-missing",
        file: file.file,
        message: `the link "${target}" does not lead to a concept of the bundle`,
      });
    }
  }
  return findings;
}

function sourceFindings(
  file: ContentFile,
  sourceIds: readonly string[],
  edgeSources: readonly string[],
): Finding[] {
  const findings: Finding[] = [];
  const known = new Set(sourceIds);
  if (known.size !== sourceIds.length) {
    const repeated = sourceIds.filter((id, index) => sourceIds.indexOf(id) !== index);
    findings.push({
      level: "error",
      code: "source-duplicate-id",
      file: file.file,
      message: `source id used twice: ${[...new Set(repeated)].join(", ")}`,
    });
  }
  for (const id of new Set([...edgeSources, ...footnoteLabels(file.body)])) {
    if (!known.has(id)) {
      findings.push({
        level: "error",
        code: "source-unknown",
        file: file.file,
        message: `"${id}" is cited but is not an id in "sources"`,
      });
    }
  }
  return findings;
}

function canonicalFindings(bundle: Bundle, parsed: ReadonlyMap<string, Parsed>): Finding[] {
  const findings: Finding[] = [];
  const typeOf = (path: string): EntityType | undefined => parsed.get(path)?.data.type;

  for (const [path, { file, data }] of parsed) {
    const error = (code: string, message: string): void => {
      findings.push({ level: "error", code, file: file.file, message });
    };

    const directory = ENTITY_DIRECTORIES[data.type];
    if (!new RegExp(`^/${directory}/[a-z0-9][a-z0-9-]*\\.md$`).test(path)) {
      error(
        "wrong-directory",
        `a ${data.type} belongs in "${directory}/" with a lower-case, hyphenated name`,
      );
    }

    const edges = data["x-philo-edges"] ?? [];
    const seen = new Set<string>();
    for (const edge of edges) {
      const key = `${edge.type} ${edge.target}`;
      if (seen.has(key)) error("edge-duplicate", `the edge "${key}" is written twice`);
      seen.add(key);
      if (edge.target === path) {
        error("edge-self", `the edge "${edge.type}" points at its own file`);
        continue;
      }
      const target = typeOf(edge.target);
      if (target === undefined) {
        error(
          "edge-target-missing",
          `the edge "${edge.type}" points at "${edge.target}", which does not exist`,
        );
      } else if (!isEdgeAllowed(edge.type, data.type, target)) {
        error("edge-not-allowed", `"${edge.type}" cannot join a ${data.type} to a ${target}`);
      } else if (edge.type === "authored") {
        const work = parsed.get(edge.target)?.data;
        const year = work?.type === "Work" ? work["x-philo-year"]?.year : undefined;
        const born = data.type === "Thinker" ? data["x-philo-born"]?.year : undefined;
        if (year !== undefined && born !== undefined && year < born) {
          error("work-before-author", `"${edge.target}" has the year ${year}, before the birth in ${born}`);
        }
      }
    }

    findings.push(
      ...sourceFindings(
        file,
        (data.sources ?? []).map((source) => source.id),
        edges.flatMap((edge) => edge.sources),
      ),
      ...sectionFindings(file, CANONICAL_LANGUAGE),
      ...referenceFindings(file, new Set(parsed.keys())),
      ...extensionKeyFindings(file),
    );

    const image = data["x-philo-image"];
    if (image !== undefined && !bundle.assets.has(image.file)) {
      error("image-missing", `the image "${image.file}" is not in the bundle`);
    }

    if (data.type === "Tour") {
      for (const stop of data["x-philo-stops"]) {
        if (typeOf(stop) === undefined) error("tour-stop-missing", `the stop "${stop}" does not exist`);
      }
    }

    if (data.type === "Thinker" && data["x-philo-living"] === true && trustTier(data) !== "human-reviewed") {
      const longer = sections(file.body).filter(({ heading }) => heading !== DEPTH_HEADINGS.intro);
      if (longer.length > 0) {
        error(
          "living-unreviewed",
          "a living person gets a Medium or Deep text only after a person has reviewed it",
        );
      }
    }
  }
  return findings;
}

function translationFindings(bundle: Bundle, canonical: ReadonlyMap<string, Parsed>): Finding[] {
  const findings: Finding[] = [];
  for (const [path, file] of bundle.concepts) {
    const error = (code: string, message: string): void => {
      findings.push({ level: "error", code, file: file.file, message });
    };
    if (file.frontmatterError !== undefined) {
      error("frontmatter-invalid", file.frontmatterError);
      continue;
    }
    const result = translationFrontmatter.safeParse(file.frontmatter);
    if (!result.success) {
      findings.push(...schemaFindings(file, result.error));
      continue;
    }
    const facts = Object.keys(file.frontmatter ?? {}).filter((key) => FACT_KEYS.has(key));
    if (facts.length > 0) {
      error("translation-facts", `facts live in the English file only; remove ${facts.join(", ")}`);
    }
    findings.push(
      ...sectionFindings(file, bundle.language),
      ...referenceFindings(file, new Set(canonical.keys())),
      ...extensionKeyFindings(file),
    );

    const original = canonical.get(path);
    if (original === undefined) {
      error("translation-orphan", `there is no English file at "${CANONICAL_LANGUAGE}${path}"`);
      continue;
    }
    if (original.data.type !== result.data.type) {
      error(
        "translation-type",
        `the type is ${result.data.type} but the English file is a ${original.data.type}`,
      );
    }
    if (result.data["x-philo-translation-of"].sha256 !== canonicalHash(original.file)) {
      findings.push({
        level: "warning",
        code: "translation-stale",
        file: file.file,
        message: "the English text changed after this translation was made",
      });
    }
    const known = new Set((original.data.sources ?? []).map((source) => source.id));
    for (const label of footnoteLabels(file.body)) {
      if (!known.has(label))
        error("source-unknown", `"${label}" is cited but is not a source of the English file`);
    }
  }
  return findings;
}

export function validateContent(content: Content): Report {
  const findings: Finding[] = [];
  const canonicalBundle = content.bundles.get(CANONICAL_LANGUAGE);
  const parsed = new Map<string, Parsed>();

  if (canonicalBundle === undefined) {
    findings.push({
      level: "error",
      code: "bundle-missing",
      file: CANONICAL_LANGUAGE,
      message: `the canonical bundle "${CANONICAL_LANGUAGE}/" is missing`,
    });
  } else {
    for (const [path, file] of canonicalBundle.concepts) {
      if (file.frontmatterError !== undefined) {
        findings.push({
          level: "error",
          code: "frontmatter-invalid",
          file: file.file,
          message: file.frontmatterError,
        });
        continue;
      }
      const result = canonicalFrontmatter.safeParse(file.frontmatter);
      if (result.success) parsed.set(path, { file, data: result.data });
      else findings.push(...schemaFindings(file, result.error));
    }
    findings.push(...canonicalFindings(canonicalBundle, parsed));
  }

  for (const language of LANGUAGES) {
    if (language === CANONICAL_LANGUAGE) continue;
    const bundle = content.bundles.get(language);
    if (bundle !== undefined) findings.push(...translationFindings(bundle, parsed));
    for (const [path, { file, data }] of parsed) {
      if (data["x-philo-stub"] === true || bundle?.concepts.has(path)) continue;
      findings.push({
        level: "warning",
        code: "translation-missing",
        file: file.file,
        message: `no ${language} translation yet`,
      });
    }
  }

  return { findings, concepts: parsed.size, languages: [...content.bundles.keys()] };
}

/** One line that says whether the content passed. The gates print it as it is. */
export function verdict(report: Report, strict: boolean): { ok: boolean; line: string } {
  const errors = report.findings.filter((finding) => finding.level === "error").length;
  const warnings = report.findings.length - errors;
  const ok = errors === 0 && (!strict || warnings === 0);
  const counts = `${report.concepts} concepts, ${report.languages.length} languages, ${errors} errors, ${warnings} warnings`;
  return { ok, line: `${ok ? "CONTENT OK" : "CONTENT FAILED"}: ${counts}` };
}
