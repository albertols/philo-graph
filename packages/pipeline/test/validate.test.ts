import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { canonicalHash, depthTexts, loadContent, validateContent } from "../src/index.ts";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** Writes the given files into a new content directory and returns its path. */
function content(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "philo-content-"));
  roots.push(root);
  mkdirSync(join(root, "en"), { recursive: true });
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}

function concept(frontmatter: string, body = ""): string {
  return `---\n${frontmatter.trim()}\n---\n${body}`;
}

function codes(root: string): string[] {
  return validateContent(loadContent(root))
    .findings.filter((finding) => finding.code !== "translation-missing")
    .map((finding) => finding.code)
    .sort();
}

const HUME = concept(`
type: Thinker
title: David Hume
description: Scottish empiricist.
`);

/** The frontmatter of a thinker with one source, "w", for tests that need a sourced body. */
const SOURCED_HUME = `type: Thinker
title: David Hume
description: Scottish empiricist.
sources: [{ id: w, resource: "https://www.wikidata.org/wiki/Q37160" }]`;

const KANT = concept(
  `
type: Thinker
title: Immanuel Kant
description: German philosopher of the Enlightenment.
sources:
  - id: sep-kant
    resource: https://plato.stanford.edu/entries/kant/
    x-philo-kind: encyclopedia
x-philo-edges:
  - { type: influenced_by, target: /thinkers/hume.md, sources: [sep-kant] }
`,
  "# Intro\n\nKant asked what reason can know.[^sep-kant]\n\n[^sep-kant]: Stanford Encyclopedia of Philosophy.\n",
);

const VALID = { "en/thinkers/kant.md": KANT, "en/thinkers/hume.md": HUME };

describe("canonical bundle", () => {
  it("AC-001-01 passes a bundle that keeps every rule", () => {
    expect(codes(content(VALID))).toEqual([]);
  });

  it("AC-001-01 reports frontmatter that is not valid YAML", () => {
    const root = content({ "en/thinkers/kant.md": "---\ntype: Thinker\ntitle: [unclosed\n---\n" });
    expect(codes(root)).toEqual(["frontmatter-invalid"]);
  });

  it("AC-001-02 warns about an x-philo key that it does not know", () => {
    const root = content({ "en/thinkers/hume.md": HUME.replace("type:", "x-philo-bron: 1711\ntype:") });
    const report = validateContent(loadContent(root));
    expect(report.findings.find((finding) => finding.code === "unknown-extension-key")?.level).toBe(
      "warning",
    );
  });

  it("AC-001-03 reports a concept in the directory of another type", () => {
    expect(codes(content({ "en/schools/hume.md": HUME }))).toEqual(["wrong-directory"]);
  });

  it("AC-001-03 skips Markdown files that are not concepts, as OKF section 3.2 says", () => {
    const root = content({ ...VALID, "en/README.md": "# Notes\n", "en/index.md": "# Thinkers\n" });
    expect(codes(root)).toEqual([]);
  });

  it("AC-001-03 leaves out files and directories whose names start with a dot", () => {
    const root = content({ ...VALID, "en/.drafts/broken.md": "---\ntype: [unclosed\n---\n" });
    expect(codes(root)).toEqual([]);
  });

  it("AC-001-05 reports an edge whose target does not exist", () => {
    expect(codes(content({ "en/thinkers/kant.md": KANT }))).toEqual(["edge-target-missing"]);
  });

  it("AC-001-05 reports an edge that the ontology does not allow between these types", () => {
    const root = content({ ...VALID, "en/thinkers/kant.md": KANT.replace("influenced_by", "member_of") });
    expect(codes(root)).toEqual(["edge-not-allowed"]);
  });

  it("AC-001-06 reports an edge that cites an unknown source", () => {
    const root = content({
      ...VALID,
      "en/thinkers/kant.md": KANT.replace("sources: [sep-kant]", "sources: [iep]"),
    });
    expect(codes(root)).toEqual(["source-unknown"]);
  });

  it("AC-001-06 reports a footnote that cites an unknown source", () => {
    const root = content({
      ...VALID,
      "en/thinkers/hume.md": concept(SOURCED_HUME, "# Intro\n\nA claim.[^nowhere]\n\n[^nowhere]: Nowhere.\n"),
    });
    expect(codes(root)).toEqual(["source-unknown"]);
  });

  it("AC-001-23 reports a work that is older than its author", () => {
    const work = (year: string) => ({
      "en/thinkers/hume.md": concept(`${SOURCED_HUME}
x-philo-born: 1711
x-philo-edges: [{ type: authored, target: /works/treatise.md, sources: [w] }]`),
      "en/works/treatise.md": concept(`type: Work\ntitle: A Treatise\ndescription: A book.\n${year}`),
    });
    expect(codes(content(work("x-philo-year: { year: 1700, circa: true }")))).toEqual(["work-before-author"]);
    expect(codes(content(work("x-philo-year: 1739")))).toEqual([]);
    expect(codes(content(work("")))).toEqual([]);
  });

  it("AC-001-07 reports an edge that is written twice and an edge to its own file", () => {
    const twice = KANT.replace(
      "x-philo-edges:",
      "x-philo-edges:\n  - { type: influenced_by, target: /thinkers/hume.md, sources: [sep-kant] }\n  - { type: influenced_by, target: /thinkers/kant.md, sources: [sep-kant] }",
    );
    expect(codes(content({ ...VALID, "en/thinkers/kant.md": twice }))).toEqual([
      "edge-duplicate",
      "edge-self",
    ]);
  });

  it("AC-001-19 reports a footnote that has no note", () => {
    const root = content({
      ...VALID,
      "en/thinkers/hume.md": concept(
        SOURCED_HUME,
        "# Intro\n\nA claim.[^w] Another.[^v]\n\n[^w]: Wikidata.\n",
      ),
    });
    expect(codes(root)).toEqual(["footnote-undefined", "source-unknown"]);
  });

  it("AC-001-21 takes the writer of a source under x-philo-author and refuses a name under author", () => {
    const withSource = (key: string, value: string) =>
      concept(
        `${SOURCED_HUME.replace(" }]", `, ${key}: "${value}" }]`)}`,
        "# Intro\n\nA claim.[^w]\n\n[^w]: Wikidata.\n",
      );
    const hume = (text: string) => content({ ...VALID, "en/thinkers/hume.md": text });
    expect(codes(hume(withSource("x-philo-author", "William Edward Morris")))).toEqual([]);
    expect(codes(hume(withSource("author", "drafter/1.0")))).toEqual([]);
    // The file is refused whole, so the edge of Kant that leads to it finds no target either.
    expect(codes(hume(withSource("author", "William Edward Morris")))).toContain("frontmatter-invalid");
  });

  it("AC-001-20 reports a link to a concept that does not exist", () => {
    const linked = (target: string) =>
      content({
        ...VALID,
        "en/thinkers/hume.md": concept(
          SOURCED_HUME,
          `# Intro\n\nSee [Kant](${target}).[^w]\n\n[^w]: Wikidata.\n`,
        ),
      });
    expect(codes(linked("kant.md"))).toEqual([]);
    expect(codes(linked("../thinkers/kant.md"))).toEqual([]);
    expect(codes(linked("/thinkers/kant.md"))).toEqual([]);
    expect(codes(linked("https://plato.stanford.edu/entries/kant/"))).toEqual([]);
    expect(codes(linked("locke.md"))).toEqual(["link-target-missing"]);
    expect(codes(linked("../../kant.md"))).toEqual(["link-target-missing"]);
  });

  it("AC-001-08 reports a section that is not a depth, and depths out of order", () => {
    const body = "# Deep\n\nLong.[^w]\n\n# Intro\n\nShort.[^w]\n\n# Biography\n\nLife.\n\n[^w]: Wikidata.\n";
    const root = content({ "en/thinkers/hume.md": concept(SOURCED_HUME, body) });
    expect(codes(root)).toEqual(["section-order", "section-unknown"]);
  });

  it("AC-001-17 reports a depth that is longer than its limit", () => {
    const intro = (words: number) =>
      `# Intro\n\n${"word ".repeat(words - 1)}end.[^w]\n\n[^w]: A long footnote does not count.\n`;
    expect(codes(content({ "en/thinkers/hume.md": concept(SOURCED_HUME, intro(120)) }))).toEqual([]);
    expect(codes(content({ "en/thinkers/hume.md": concept(SOURCED_HUME, intro(121)) }))).toEqual([
      "depth-too-long",
    ]);
  });

  it("AC-001-18 reports a depth text that cites no source", () => {
    const body = "# Intro\n\nHume was an empiricist.[^w]\n\n# Medium\n\nHe doubted causation.\n";
    const report = validateContent(
      loadContent(content({ "en/thinkers/hume.md": concept(SOURCED_HUME, body) })),
    );
    const unsourced = report.findings.filter((finding) => finding.code === "text-unsourced");
    expect(unsourced.map((finding) => finding.message)).toEqual([
      '"# Medium" cites no source; every factual sentence needs a footnote',
    ]);
  });

  it("AC-001-08 reads the text of each depth and ignores headings inside code blocks", () => {
    const body = "# Intro\n\nShort.\n\n```\n# not a heading\n```\n\n# Deep\n\nLong.\n";
    expect(depthTexts(body)).toEqual({ intro: "Short.\n\n```\n# not a heading\n```", deep: "Long." });
  });

  it("AC-001-11 reports an image file that is not in the bundle", () => {
    const withImage = HUME.replace(
      "type:",
      "x-philo-image: { file: /thinkers/hume.jpg, licence: PD, author: Allan Ramsay, source: 'https://commons.wikimedia.org/wiki/File:Hume.jpg' }\ntype:",
    );
    expect(codes(content({ "en/thinkers/hume.md": withImage }))).toEqual(["image-missing"]);
    expect(codes(content({ "en/thinkers/hume.md": withImage, "en/thinkers/hume.jpg": "binary" }))).toEqual(
      [],
    );
  });

  it("AC-001-12 keeps Medium and Deep texts of a living person back until a person reviewed them", () => {
    const living = (extra: string) =>
      concept(
        `type: Thinker\ntitle: A Living Thinker\ndescription: Alive.\nx-philo-living: true\nsources: [{ id: w, resource: "https://example.org" }]\ngenerated: { by: drafter/claude, at: "2026-12-20" }\n${extra}`,
        "# Intro\n\nShort.[^w]\n\n# Deep\n\nLong.[^w]\n\n[^w]: Wikidata.\n",
      );
    expect(codes(content({ "en/thinkers/living.md": living("") }))).toEqual(["living-unreviewed"]);
    const reviewed = living('verified: [{ by: "human:ana", at: "2026-12-21" }]');
    expect(codes(content({ "en/thinkers/living.md": reviewed }))).toEqual([]);
  });

  it("AC-001-14 reports a tour stop that does not exist", () => {
    const tour = concept(
      "type: Tour\ntitle: Empiricism to Kant\ndescription: Two stops.\nx-philo-stops: [/thinkers/hume.md, /thinkers/reid.md]",
    );
    expect(codes(content({ ...VALID, "en/tours/empiricism-to-kant.md": tour }))).toEqual([
      "tour-stop-missing",
    ]);
  });
});

describe("translations", () => {
  function translation(root: string, extra = ""): string {
    const english = loadContent(root).bundles.get("en")?.concepts.get("/thinkers/hume.md");
    const hash = english === undefined ? "" : canonicalHash(english);
    return concept(
      `type: Thinker\ntitle: David Hume\ndescription: Empirista escocés.\nx-philo-translation-of: { sha256: "${hash}" }\n${extra}`,
    );
  }

  it("AC-001-09 passes a translation of an English file", () => {
    const root = content(VALID);
    writeFileSync(join(mkdir(root, "es/thinkers"), "hume.md"), translation(root));
    expect(codes(root)).toEqual([]);
  });

  it("AC-001-09 reports a translation without an English file, with facts, or of another type", () => {
    const root = content(VALID);
    writeFileSync(join(mkdir(root, "es/thinkers"), "locke.md"), translation(root));
    writeFileSync(join(mkdir(root, "fr/thinkers"), "hume.md"), translation(root, "x-philo-born: 1711"));
    writeFileSync(
      join(mkdir(root, "es/thinkers"), "hume.md"),
      translation(root).replace("type: Thinker", "type: School"),
    );
    expect(codes(root)).toEqual(["translation-facts", "translation-orphan", "translation-type"]);
  });

  it("AC-001-22 lets a translation be a quarter longer than the English limit", () => {
    const english = concept(SOURCED_HUME, "# Intro\n\nHume was an empiricist.[^w]\n\n[^w]: A source.\n");
    const root = content({ ...VALID, "en/thinkers/hume.md": english });
    const intro = (words: number) =>
      `${translation(root)}# Intro\n\n${"palabra ".repeat(words - 1)}fin.[^w]\n\n[^w]: Una fuente.\n`;
    const file = join(mkdir(root, "es/thinkers"), "hume.md");
    writeFileSync(file, intro(150));
    expect(codes(root)).toEqual([]);
    writeFileSync(file, intro(151));
    expect(codes(root)).toEqual(["depth-too-long"]);
  });

  it("AC-001-10 warns that a translation is stale after the English text changed", () => {
    const root = content(VALID);
    writeFileSync(join(mkdir(root, "es/thinkers"), "hume.md"), translation(root));
    writeFileSync(
      join(root, "en/thinkers/hume.md"),
      HUME.replace("Scottish empiricist.", "Scottish empiricist and historian."),
    );
    const report = validateContent(loadContent(root));
    const stale = report.findings.find((finding) => finding.code === "translation-stale");
    expect(stale).toMatchObject({ level: "warning", file: "es/thinkers/hume.md" });
  });

  it("AC-001-10 warns about a concept that has no translation yet", () => {
    const report = validateContent(loadContent(content(VALID)));
    const missing = report.findings.filter((finding) => finding.code === "translation-missing");
    expect(missing).toHaveLength(4); // 2 concepts x 2 languages
    expect(missing.every((finding) => finding.level === "warning")).toBe(true);
  });
});

describe("command line", () => {
  const cli = join(dirname(fileURLToPath(import.meta.url)), "../src/cli.ts");

  it("AC-001-13 prints one verdict line and exits with 0 when the content is valid", () => {
    const output = execFileSync(process.execPath, [cli, "validate", content(VALID)], { encoding: "utf8" });
    expect(output.trim().split("\n").at(-1)).toBe(
      "CONTENT OK: 2 concepts, 1 languages, 0 errors, 4 warnings",
    );
  });

  it("AC-001-13 exits with 1 on an error, and with --strict on a warning too", () => {
    const broken = spawnSync(process.execPath, [cli, "validate", content({ "en/thinkers/kant.md": KANT })], {
      encoding: "utf8",
    });
    expect(broken.status).toBe(1);
    expect(broken.stdout.trim().split("\n").at(-1)).toMatch(
      /^CONTENT FAILED: 1 concepts, 1 languages, 1 errors/,
    );
    const strict = spawnSync(process.execPath, [cli, "validate", content(VALID), "--strict"], {
      encoding: "utf8",
    });
    expect(strict.status).toBe(1);
  });
});

describe("hash command", () => {
  const cli = join(dirname(fileURLToPath(import.meta.url)), "../src/cli.ts");

  it("AC-001-16 prints the hash that a translation of the English file records", () => {
    const root = content(VALID);
    const english = loadContent(root).bundles.get("en")?.concepts.get("/thinkers/hume.md");
    const output = execFileSync(process.execPath, [cli, "hash", root, "/thinkers/hume.md"], {
      encoding: "utf8",
    });
    expect(output.trim()).toBe(english === undefined ? "" : canonicalHash(english));
    expect(output.trim()).toMatch(/^[0-9a-f]{64}$/);
    expect(spawnSync(process.execPath, [cli, "hash", root, "/thinkers/nobody.md"]).status).toBe(2);
  });
});

function mkdir(root: string, path: string): string {
  const directory = join(root, path);
  mkdirSync(directory, { recursive: true });
  return directory;
}
