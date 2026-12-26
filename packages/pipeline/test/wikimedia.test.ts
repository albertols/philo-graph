import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { type FetchJson, ingest, loadContent, readWikimedia, summarise } from "../src/index.ts";

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), "fixtures/sample");
const roots: string[] = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});
function copy(): string {
  const root = mkdtempSync(join(tmpdir(), "philo-ingest-"));
  roots.push(root);
  cpSync(FIXTURE, root, { recursive: true });
  return root;
}

/** A network that knows Kant and Hume, has no French page for Hume and fails for the Spanish Wikipedia. */
const network: FetchJson = async (address) => {
  const url = new URL(address);
  if (url.host === "www.wikidata.org") {
    expect(url.searchParams.get("ids")?.split("|").sort()).toEqual(["Q130553", "Q220002", "Q37160", "Q9312"]);
    return {
      entities: {
        Q9312: {
          labels: {
            en: { value: "Immanuel Kant" },
            es: { value: "Immanuel Kant" },
            fr: { value: "Emmanuel Kant" },
          },
          descriptions: {
            en: { value: "German philosopher (1724–1804)" },
            fr: { value: "philosophe prussien" },
          },
          sitelinks: {
            enwiki: { title: "Immanuel Kant" },
            eswiki: { title: "Immanuel Kant" },
            frwiki: { title: "Emmanuel Kant" },
          },
        },
        Q37160: {
          labels: { en: { value: "David Hume" } },
          sitelinks: { enwiki: { title: "Hume" }, eswiki: { title: "David Hume" } },
        },
        Q220002: { missing: "" },
      },
    };
  }
  if (url.host === "es.wikipedia.org") throw new Error("HTTP 503 from es.wikipedia.org");
  const pages = {
    "en.wikipedia.org": [
      {
        title: "Immanuel Kant",
        extract: "Kant was a German philosopher.\nSecond paragraph.",
        revisions: [{ revid: 42, timestamp: "2026-12-20T10:00:00Z" }],
      },
      { title: "David Hume", extract: "Hume was a Scottish philosopher.", revisions: [{ revid: 43 }] },
    ],
    "fr.wikipedia.org": [
      { title: "Emmanuel Kant", extract: "Kant est un philosophe prussien.", revisions: [{ revid: 77 }] },
    ],
  }[url.host];
  return { query: { redirects: [{ from: "Hume", to: "David Hume" }], pages } };
};

describe("philo ingest", () => {
  it("AC-004-10 stores the label, the description and the summary of each entity in each language", async () => {
    const root = copy();
    const report = await ingest(root, loadContent(root), network);
    const stored = readWikimedia(root);

    expect(stored.fr.entities["thinkers/kant"]).toEqual({
      label: "Emmanuel Kant",
      description: "philosophe prussien",
      wikipedia: {
        title: "Emmanuel Kant",
        extract: "Kant est un philosophe prussien.",
        url: "https://fr.wikipedia.org/wiki/Emmanuel_Kant",
        revision: "77",
      },
    });
    // The first paragraph only, with the revision and its time. A redirect is followed.
    expect(stored.en.entities["thinkers/kant"]?.wikipedia).toEqual({
      title: "Immanuel Kant",
      extract: "Kant was a German philosopher.",
      url: "https://en.wikipedia.org/wiki/Immanuel_Kant",
      revision: "42",
      timestamp: "2026-12-20T10:00:00Z",
    });
    expect(stored.en.entities["thinkers/hume"]?.wikipedia?.title).toBe("David Hume");
    expect(report.entities).toBe(4);
    expect(JSON.parse(readFileSync(join(root, "wikimedia/en.json"), "utf8")).licence).toBe("CC BY-SA 4.0");
  });

  it("AC-004-10 keeps what was stored before when an entity or a service fails", async () => {
    const root = copy();
    const before = readWikimedia(root);
    const report = await ingest(root, loadContent(root), network);
    const after = readWikimedia(root);

    // The Spanish Wikipedia failed: the old summary stays.
    expect(after.es.entities["thinkers/hume"]?.wikipedia).toEqual(
      before.es.entities["thinkers/hume"]?.wikipedia,
    );
    // Wikidata did not know the work: the old names stay.
    expect(after.es.entities["works/critique-of-pure-reason"]).toEqual(
      before.es.entities["works/critique-of-pure-reason"],
    );
    expect([...report.problems].sort()).toEqual([
      "es.wikipedia: HTTP 503 from es.wikipedia.org",
      "schools/empiricism: Wikidata has no item Q130553",
      "works/critique-of-pure-reason: Wikidata has no item Q220002",
    ]);
  });

  it("AC-004-10 cuts a long summary at the end of a sentence", () => {
    const text = `${"One two three four five. ".repeat(30)}\nSecond paragraph.`;
    const short = summarise(text, 12);
    expect(short).toBe("One two three four five. One two three four five.");
    expect(summarise("Short one.\nNext.", 12)).toBe("Short one.");
  });
});
