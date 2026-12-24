import { describe, expect, it } from "vitest";
import {
  canonicalFrontmatter,
  EDGE_TYPE_IDS,
  EDGE_TYPES,
  ENTITY_TYPES,
  isEdgeAllowed,
  translationFrontmatter,
  trustTier,
} from "../src/index.ts";

const kant = {
  type: "Thinker",
  title: "Immanuel Kant",
  description: "German philosopher of the Enlightenment.",
};

describe("frontmatter", () => {
  it("AC-001-01 accepts a concept with type, title and description", () => {
    expect(canonicalFrontmatter.safeParse(kant).success).toBe(true);
  });

  it("AC-001-01 reports each missing required key", () => {
    const result = canonicalFrontmatter.safeParse({ type: "Thinker" });
    const paths = result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
    expect(paths.sort()).toEqual(["description", "title"]);
  });

  it("AC-001-02 keeps keys it does not know, as OKF requires", () => {
    const result = canonicalFrontmatter.parse({
      ...kant,
      "x-acme-owner": "ana",
      resource: "https://example.org",
    });
    expect(result).toMatchObject({ "x-acme-owner": "ana", resource: "https://example.org" });
  });

  it("AC-001-05 rejects an edge without a source", () => {
    const edges = [{ type: "influenced_by", target: "/thinkers/hume.md", sources: [] }];
    expect(canonicalFrontmatter.safeParse({ ...kant, "x-philo-edges": edges }).success).toBe(false);
  });

  it("AC-001-05 rejects an edge type that the ontology does not have", () => {
    const edges = [{ type: "admired", target: "/thinkers/hume.md", sources: ["a"] }];
    expect(canonicalFrontmatter.safeParse({ ...kant, "x-philo-edges": edges }).success).toBe(false);
  });

  it("AC-001-11 accepts free image licences and rejects the others", () => {
    const image = (licence: string) => ({
      ...kant,
      "x-philo-image": {
        file: "/thinkers/kant.jpg",
        licence,
        author: "Unknown painter",
        source: "https://commons.wikimedia.org/wiki/File:Kant.jpg",
      },
    });
    for (const licence of ["PD", "CC0-1.0", "CC-BY-4.0", "CC-BY-SA-3.0", "CC-BY-SA-3.0-DE"]) {
      expect(canonicalFrontmatter.safeParse(image(licence)).success, licence).toBe(true);
    }
    for (const licence of ["CC-BY-NC-4.0", "CC-BY-ND-4.0", "fair use", "All rights reserved"]) {
      expect(canonicalFrontmatter.safeParse(image(licence)).success, licence).toBe(false);
    }
  });

  it("AC-001-14 rejects a tour with one stop", () => {
    const tour = {
      type: "Tour",
      title: "A tour",
      description: "One stop.",
      "x-philo-stops": ["/thinkers/kant.md"],
    };
    expect(canonicalFrontmatter.safeParse(tour).success).toBe(false);
  });

  it("reads a year as a number or as a mapping with circa, and BCE as negative", () => {
    const plato = canonicalFrontmatter.parse({
      ...kant,
      "x-philo-born": { year: -427, circa: true },
      "x-philo-died": -347,
    });
    expect(plato).toMatchObject({
      "x-philo-born": { year: -427, circa: true },
      "x-philo-died": { year: -347 },
    });
  });

  it("accepts one verification written without a list, as OKF section 5.2 allows", () => {
    const result = canonicalFrontmatter.parse({ ...kant, verified: { by: "human:ana", at: "2026-12-24" } });
    expect(result.verified).toEqual([{ by: "human:ana", at: "2026-12-24" }]);
  });

  it("AC-001-09 a translation needs the hash of the English text", () => {
    expect(translationFrontmatter.safeParse(kant).success).toBe(false);
    const hash = "a".repeat(64);
    expect(
      translationFrontmatter.safeParse({ ...kant, "x-philo-translation-of": { sha256: hash } }).success,
    ).toBe(true);
  });
});

describe("trust tier", () => {
  const generated = { by: "drafter/claude", at: "2026-12-20T10:00:00Z" };

  it("AC-001-04 is unverified without a verification", () => {
    expect(trustTier({ generated })).toBe("unverified");
  });

  it("AC-001-04 is machine-confirmed when only a tool checked the text", () => {
    expect(
      trustTier({ generated, verified: [{ by: "citation-checker/1", at: "2026-12-21T00:00:00Z" }] }),
    ).toBe("machine-confirmed");
  });

  it("AC-001-04 is human-reviewed when a person checked the current text", () => {
    expect(trustTier({ generated, verified: [{ by: "human:ana", at: "2026-12-21" }] })).toBe(
      "human-reviewed",
    );
  });

  it("AC-001-04 drops a review that is older than the last change of the text", () => {
    expect(trustTier({ generated, verified: [{ by: "human:ana", at: "2026-12-19T00:00:00Z" }] })).toBe(
      "unverified",
    );
  });

  it("AC-001-04 counts a team as a machine, because a team does not name the reviewer", () => {
    expect(trustTier({ generated, verified: [{ by: "team:lecturers", at: "2026-12-22" }] })).toBe(
      "machine-confirmed",
    );
  });
});

describe("ontology", () => {
  it("AC-001-05 allows an edge only between the entity types of its definition", () => {
    expect(isEdgeAllowed("student_of", "Thinker", "Thinker")).toBe(true);
    expect(isEdgeAllowed("student_of", "Thinker", "School")).toBe(false);
    expect(isEdgeAllowed("member_of", "Thinker", "School")).toBe(true);
    expect(isEdgeAllowed("authored", "School", "Work")).toBe(false);
  });

  it("names only known entity types in every edge definition", () => {
    for (const id of EDGE_TYPE_IDS) {
      const { from, to } = EDGE_TYPES[id];
      for (const type of [...from, ...to]) expect(ENTITY_TYPES).toContain(type);
    }
  });
});
