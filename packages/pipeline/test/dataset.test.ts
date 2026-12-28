import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { entityDocument, graphDocument } from "@philo-graph/schema";
import { afterAll, describe, expect, it } from "vitest";
import {
  buildDataset,
  datasetVersion,
  layout,
  loadContent,
  readWikimedia,
  renderDepth,
  timeAxis,
} from "../src/index.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, "fixtures/sample");
const CLI = join(HERE, "../src/cli.ts");

const roots: string[] = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/** A copy of the fixture that a test may change. */
function copy(): string {
  const root = mkdtempSync(join(tmpdir(), "philo-dataset-"));
  roots.push(root);
  cpSync(FIXTURE, root, { recursive: true });
  return root;
}

function build(root = FIXTURE) {
  return buildDataset({
    content: loadContent(root),
    wikimedia: readWikimedia(root),
    version: datasetVersion(root),
  });
}

const dataset = build();
const entity = (language: "en" | "es" | "fr", id: string) => {
  const found = dataset.entities[language].find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`no entity ${id}`);
  return found;
};

describe("the dataset", () => {
  it("AC-004-02 holds every entity once per language, in the shape that the API promises", () => {
    for (const language of ["en", "es", "fr"] as const) {
      expect(dataset.entities[language].map((item) => item.id)).toEqual([
        "eras/early-modern",
        "schools/empiricism",
        "thinkers/hume",
        "thinkers/kant",
        "works/critique-of-pure-reason",
      ]);
      for (const item of dataset.entities[language]) expect(() => entityDocument.parse(item)).not.toThrow();
      expect(() => graphDocument.parse(dataset.graphs[language])).not.toThrow();
    }
    const kant = entity("en", "thinkers/kant");
    expect(kant).toMatchObject({
      born: { year: 1724 },
      died: { year: 1804 },
      wikidata: "Q9312",
      stub: false,
    });
    expect(Object.keys(kant.texts)).toEqual(["intro", "medium"]);
  });

  it("AC-004-02 gives the English text, and says so, where there is no translation", () => {
    const translated = entity("es", "thinkers/hume");
    expect(translated).toMatchObject({ textLanguage: "es", fallback: false, stale: false });
    expect(translated.texts.intro?.html).toContain("Hume sostuvo");
    expect(translated.description).toBe("Filósofo escocés de la Ilustración y empirista central.");

    const missing = entity("es", "thinkers/kant");
    expect(missing).toMatchObject({ language: "es", textLanguage: "en", fallback: true });
    expect(missing.texts.intro?.html).toContain("Kant asked");
  });

  it("AC-004-02 marks a translation as stale when the English text changed after it", () => {
    const root = copy();
    const file = join(root, "en/thinkers/hume.md");
    writeFileSync(
      file,
      readFileSync(file, "utf8").replace("come from impressions", "derive from impressions"),
    );
    const changed = build(root).entities.es.find((item) => item.id === "thinkers/hume");
    expect(changed?.stale).toBe(true);
  });

  it("AC-004-03 numbers the footnotes of a depth and keeps each note with its source", () => {
    const medium = entity("en", "thinkers/kant").texts.medium;
    expect(medium?.notes).toEqual([
      { number: 1, source: "prolegomena", html: "Kant, <em>Prolegomena</em>, preface." },
      {
        number: 2,
        source: "sep",
        html: "Stanford Encyclopedia of Philosophy, <em>Immanuel Kant</em>, section 1.",
      },
    ]);
    // The same note is cited twice and keeps its number.
    expect(medium?.html.match(/data-note="1"/g)).toHaveLength(2);
    expect(medium?.html).toContain(
      '<sup class="cite"><a href="#note-medium-1" id="cite-medium-1-1" data-note="1">1</a></sup>',
    );
    expect(medium?.html).toContain("<h2>Debates</h2>");
    expect(medium?.html).not.toContain("[^");
  });

  it("AC-004-03 shows HTML that was written in a text as text", () => {
    const rendered = renderDepth('A <script>alert(1)</script> claim.[^w]\n\n<img src=x onerror="go()">', {
      path: "/thinkers/kant.md",
      language: "en",
      anchor: "intro",
      definitions: new Map([["w", "A <b>note</b>."]]),
      exists: () => false,
    });
    expect(rendered.html).not.toMatch(/<script|<img/);
    expect(rendered.html).toContain("&lt;script&gt;");
    expect(rendered.notes[0]?.html).toBe("A &lt;b&gt;note&lt;/b&gt;.");
  });

  it("AC-004-13 keeps the spaces of French punctuation on the line", () => {
    const text = "Kant demande : « que puis-je *savoir* ? »[^w] Voici ; oui !";
    const context = { path: "/thinkers/kant.md", anchor: "intro", exists: () => false };
    const definitions = new Map([["w", "Voir : Kant."]]);
    const french = renderDepth(text, { ...context, language: "fr", definitions });
    expect(french.html).toContain("demande\u00a0: «\u00a0que puis-je <em>savoir</em>\u00a0?\u00a0»<sup");
    expect(french.html).toContain("Voici\u00a0; oui\u00a0!");
    expect(french.notes[0]?.html).toBe("Voir\u00a0: Kant.");
    expect(renderDepth(text, { ...context, language: "en", definitions }).html).not.toContain("\u00a0");
  });

  it("AC-004-04 turns a link to a concept into a link to the entity in the language of the text", () => {
    const english = entity("en", "thinkers/kant").texts.medium?.html;
    expect(english).toContain('<a href="/en/thinkers/hume" data-entity="thinkers/hume">Hume</a>');
    expect(entity("fr", "thinkers/kant").texts.medium?.html).toContain('href="/fr/thinkers/hume"');
    expect(entity("en", "thinkers/hume").texts.intro?.html).toContain(
      '<a href="/en/schools/empiricism" data-entity="schools/empiricism">empiricists</a>',
    );
    expect(english).toContain(
      '<a href="https://plato.stanford.edu/entries/kant/" target="_blank" rel="noopener noreferrer">',
    );
  });

  it("AC-004-05 turns an edge the way the idea travels and marks an edge that only Wikidata states", () => {
    const edges = dataset.graphs.en.edges;
    expect(edges).toContainEqual({
      id: "influenced_by:thinkers/kant:thinkers/hume",
      type: "influenced_by",
      source: "thinkers/hume",
      target: "thinkers/kant",
      unverified: false,
    });
    expect(edges).toContainEqual({
      id: "member_of:thinkers/hume:schools/empiricism",
      type: "member_of",
      source: "thinkers/hume",
      target: "schools/empiricism",
      unverified: true,
    });
    const links = entity("es", "thinkers/hume").links;
    expect(links).toContainEqual(
      expect.objectContaining({
        relation: "influenced_by",
        direction: "in",
        entity: { id: "thinkers/kant", type: "Thinker", label: "Immanuel Kant" },
        unverified: false,
        note: "Kant wrote that Hume interrupted his dogmatic slumber.",
      }),
    );
    expect(links.find((link) => link.relation === "influenced_by")?.sources[0]?.id).toBe("prolegomena");
  });

  it("AC-004-06 gives every entity a position, and the same content gives the same positions", () => {
    const again = build();
    expect(again.graphs.en.nodes).toEqual(dataset.graphs.en.nodes);
    for (const node of dataset.graphs.en.nodes) {
      expect(Number.isFinite(node.x) && Number.isFinite(node.y)).toBe(true);
    }
    const places = new Set(dataset.graphs.en.nodes.map((node) => `${node.x},${node.y}`));
    expect(places.size).toBe(dataset.graphs.en.nodes.length);
  });

  it("AC-004-06 stands thinkers from left to right in the order of their birth", () => {
    const thinkers = [
      { id: "thinkers/sartre", year: 1905 },
      { id: "thinkers/plato", year: -428 },
      { id: "thinkers/kant", year: 1724 },
      { id: "thinkers/hume", year: 1711 },
      { id: "thinkers/aristotle", year: -384 },
    ].map((thinker) => ({ ...thinker, anchored: true, degree: 2 }));
    const others = [{ id: "schools/empiricism", anchored: false, degree: 1 }];
    const positions = layout(
      [...thinkers, ...others],
      [{ source: "thinkers/hume", target: "schools/empiricism" }],
    );
    const order = [...thinkers]
      .sort((a, b) => a.year - b.year)
      .map((thinker) => positions.get(thinker.id)?.x as number);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(order.length);
    // Two thousand years do not push the moderns off the screen: the step has a limit.
    const axis = timeAxis(thinkers);
    expect((axis.get("thinkers/hume") as number) - (axis.get("thinkers/aristotle") as number)).toBeLessThan(
      200,
    );
  });

  it("AC-004-07 gives a thinker the era that holds the year 45 years after the birth", () => {
    expect(entity("en", "thinkers/kant").era).toEqual({
      id: "eras/early-modern",
      label: "Early modern philosophy",
    });
    expect(dataset.graphs.en.nodes.find((node) => node.id === "thinkers/hume")?.era).toBe(
      "eras/early-modern",
    );
    expect(dataset.graphs.en.eras).toEqual([
      { id: "eras/early-modern", label: "Early modern philosophy", from: 1500, to: 1800 },
    ]);
    // A work stands in the era of its year.
    expect(dataset.graphs.en.nodes.find((node) => node.id === "works/critique-of-pure-reason")?.era).toBe(
      "eras/early-modern",
    );
  });

  it("AC-004-14 leaves the years of a life out of the description", () => {
    const written = loadContent(FIXTURE).bundles.get("en")?.concepts.get("/thinkers/kant.md")
      ?.frontmatter?.description;
    expect(written).toMatch(/ \(1724-1804\)$/);
    expect(entity("en", "thinkers/kant").description).toBe(String(written).replace(" (1724-1804)", ""));
  });

  it("AC-009-02 gives the graph the end of each life, for the timeline", () => {
    const nodeOf = (id: string) => dataset.graphs.en.nodes.find((node) => node.id === id);
    expect(nodeOf("thinkers/kant")).toMatchObject({ year: 1724, died: { year: 1804 } });
    expect(nodeOf("works/critique-of-pure-reason")).not.toHaveProperty("died");
  });

  it("AC-004-08 names a stub in Spanish and French from Wikidata, and falls back to English", () => {
    expect(entity("es", "works/critique-of-pure-reason")).toMatchObject({
      title: "Crítica de la razón pura",
      description: "Obra de Immanuel Kant",
      stub: true,
      fallback: false,
    });
    expect(dataset.graphs.fr.nodes.find((node) => node.id === "works/critique-of-pure-reason")?.label).toBe(
      "Critique de la raison pure",
    );
    expect(entity("fr", "schools/empiricism").title).toBe("Empiricism");
    expect(
      entity("es", "thinkers/hume").links.find((link) => link.relation === "member_of")?.entity.label,
    ).toBe("Empiricism");
  });

  it("AC-004-09 states the words and the reading time of each depth", () => {
    const intro = entity("en", "thinkers/kant").texts.intro;
    expect(intro).toMatchObject({ words: 8, minutes: 1 });
    const long = renderDepth(`${"word ".repeat(500)}[^w]`, {
      path: "/thinkers/kant.md",
      language: "en",
      anchor: "deep",
      definitions: new Map([["w", "Note."]]),
      exists: () => false,
    });
    expect(long).toMatchObject({ words: 500, minutes: 3 });
  });

  it("AC-004-12 stores the image of an entity with its type, author, licence and source", () => {
    expect(entity("en", "thinkers/hume").image).toEqual({
      path: "images/thinkers/hume.png",
      author: "Allan Ramsay",
      licence: "PD",
      source: "https://commons.wikimedia.org/wiki/File:David_Hume_Ramsay.jpg",
    });
    expect(dataset.graphs.en.nodes.find((node) => node.id === "thinkers/hume")?.image).toBe(
      "images/thinkers/hume.png",
    );
    expect(dataset.assets.map((asset) => [asset.path, asset.mediaType, asset.bytes.length > 0])).toEqual([
      ["images/thinkers/hume.png", "image/png", true],
    ]);
  });

  it("AC-004-02 shows the Wikipedia summary of the language, or the English one", () => {
    expect(entity("es", "thinkers/hume").wikipedia).toEqual({
      language: "es",
      title: "David Hume",
      extract: "David Hume fue un filósofo escocés.",
      url: "https://es.wikipedia.org/wiki/David_Hume",
      revision: "2001",
      licence: "CC BY-SA 4.0",
    });
    expect(entity("es", "thinkers/kant").wikipedia).toMatchObject({ language: "en", revision: "1002" });
    expect(entity("en", "schools/empiricism").wikipedia).toBeUndefined();
  });

  it("AC-004-02 carries the trust state of the text that is shown", () => {
    expect(entity("en", "thinkers/kant").trust).toEqual({
      tier: "human-reviewed",
      humanAuthored: true,
      generatedBy: "human:fixture-author",
      generatedAt: "2026-12-24T12:00:00Z",
      verifiedBy: ["human:fixture-author"],
    });
    expect(entity("es", "thinkers/hume").trust).toMatchObject({ tier: "unverified", verifiedBy: [] });
  });
});

describe("the version of the dataset", () => {
  it("AC-004-11 changes when a text, a Wikimedia file or an image changes, and only then", () => {
    const root = copy();
    const before = datasetVersion(root);
    expect(before).toMatch(/^[0-9a-f]{16}$/);
    expect(datasetVersion(root)).toBe(before);
    expect(before).toBe(datasetVersion(FIXTURE));
    const changes: [string, (text: string) => string][] = [
      ["es/thinkers/hume.md", (text) => text.replace("sostuvo", "afirmó")],
      ["wikimedia/fr.json", (text) => text.replace("raison pure", "raison")],
      ["en/images/thinkers/hume.png", (text) => `${text}x`],
    ];
    const seen = new Set([before]);
    for (const [file, change] of changes) {
      writeFileSync(join(root, file), change(readFileSync(join(root, file), "latin1")), "latin1");
      seen.add(datasetVersion(root));
    }
    expect(seen.size).toBe(4);
  });
});

describe("philo build", () => {
  it("AC-004-01 writes a database from valid content and prints its counts", () => {
    const target = join(mkdtempSync(join(tmpdir(), "philo-db-")), "db");
    roots.push(dirname(target));
    const run = spawnSync(process.execPath, [CLI, "build", FIXTURE, target], { encoding: "utf8" });
    expect(run.stdout.trim()).toMatch(/^DATASET OK: 5 entities, 3 edges, 1 images, version [0-9a-f]{16}$/);
    expect(run.status).toBe(0);
    expect(existsSync(join(target, "PG_VERSION"))).toBe(true);
  }, 60_000);

  it("AC-004-01 writes nothing when the content has an error", () => {
    const root = copy();
    writeFileSync(join(root, "en/thinkers/locke.md"), "---\ntype: Thinker\n---\n");
    const target = join(mkdtempSync(join(tmpdir(), "philo-db-")), "db");
    roots.push(dirname(target));
    const run = spawnSync(process.execPath, [CLI, "build", root, target], { encoding: "utf8" });
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/DATASET FAILED/);
    expect(existsSync(target)).toBe(false);
  });
});
