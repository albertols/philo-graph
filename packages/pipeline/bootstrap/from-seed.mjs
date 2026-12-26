#!/usr/bin/env node
// One-off bootstrap of milestone M1: writes the English entity files from the data of the seed
// spike and from manifest.json. It writes facts only (identity, dates, portraits, Wikidata links);
// the texts are drafted afterwards with the draft-content skill.
//   node packages/pipeline/bootstrap/from-seed.mjs            dry run, prints a report
//   node packages/pipeline/bootstrap/from-seed.mjs --write    writes content/en
// It never overwrites a file that has a body, so a drafted text is safe.
// Decision: docs/adr/0014-open-data-sources.md

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const SEED_DIR = join(ROOT, "spikes/seed-data");
const OUT = join(ROOT, "content/en");
const CACHE = join(ROOT, ".cache/bootstrap.json");
const UA = "kg-content-bootstrap/0.2 (educational knowledge-graph project)";
const WRITE = process.argv.includes("--write");
const NOW = new Date().toISOString().replace(/\.\d+Z$/, "Z");
const GENERATED = `{ by: "philo-bootstrap/0.2.0", at: "${NOW}" }`;

const seed = JSON.parse(readFileSync(join(SEED_DIR, "seed.json"), "utf8"));
const manifest = JSON.parse(readFileSync(join(HERE, "manifest.json"), "utf8"));
const byId = new Map(seed.nodes.map((node) => [node.id, node]));
const bySlug = new Map(seed.nodes.map((node) => [`${node.type}:${node.slug}`, node]));
const problems = [];

// ---------- Wikidata, one title per request so that a redirect cannot mix two answers ----------

const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : {};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function resolveTitle(spec) {
  if (cache[spec] !== undefined) return cache[spec];
  const [site, title] = spec.startsWith("es:") ? ["eswiki", spec.slice(3)] : ["enwiki", spec];
  const url = new URL("https://www.wikidata.org/w/api.php");
  url.search = new URLSearchParams({
    action: "wbgetentities",
    sites: site,
    titles: title,
    normalize: "1",
    props: "labels|descriptions|claims|sitelinks",
    languages: "en|es|fr",
    sitefilter: "enwiki|eswiki|frwiki",
    format: "json",
  }).toString();
  for (let attempt = 0; ; attempt += 1) {
    await sleep(1200);
    const response = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
    if ((response.status === 429 || response.status >= 500) && attempt < 6) {
      const asked = Number(response.headers.get("retry-after"));
      await sleep(Number.isFinite(asked) && asked > 0 ? asked * 1000 + 1000 : 5000 * 2 ** attempt);
      continue;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${spec}`);
    const entity = Object.values((await response.json()).entities ?? {})[0];
    const found = entity === undefined || entity.missing !== undefined ? null : slim(entity);
    cache[spec] = found;
    mkdirSync(dirname(CACHE), { recursive: true });
    writeFileSync(CACHE, JSON.stringify(cache));
    return found;
  }
}

function slim(entity) {
  const ids = (property) =>
    (entity.claims?.[property] ?? [])
      .filter((claim) => claim.rank !== "deprecated")
      .map((claim) => claim.mainsnak?.datavalue?.value?.id)
      .filter(Boolean);
  const years = (entity.claims?.P577 ?? [])
    .filter((claim) => claim.rank !== "deprecated")
    .map((claim) => claim.mainsnak?.datavalue?.value?.time)
    .filter(Boolean)
    .map((time) => Number(time.slice(0, 5)));
  return {
    id: entity.id,
    label: entity.labels?.en?.value ?? entity.labels?.es?.value,
    description: entity.descriptions?.en?.value,
    wikipedia: entity.sitelinks?.enwiki?.title,
    instanceOf: ids("P31"),
    authors: ids("P50"),
    years: [...new Set(years)].sort((a, b) => a - b),
  };
}

// ---------- writing ----------

const q = (text) => JSON.stringify(text);
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const written = [];

function emit(path, lines) {
  const file = join(OUT, path);
  if (existsSync(file)) {
    const body = readFileSync(file, "utf8").split(/^---$/m).slice(2).join("---").trim();
    if (body !== "") {
      written.push(`kept   ${path} (it has a text)`);
      return;
    }
  }
  written.push(`write  ${path}`);
  if (!WRITE) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `---\n${lines.filter((line) => line !== undefined).join("\n")}\n---\n`);
}

const wikidataSource = (id, label) =>
  `  - { id: wikidata, resource: "https://www.wikidata.org/wiki/${id}", title: ${q(`Wikidata: ${label}`)}, x-philo-kind: wikidata }`;

function yearValue(date) {
  if (date == null || typeof date.year !== "number") return undefined;
  return date.circa || date.approximate ? `{ year: ${date.year}, circa: true }` : String(date.year);
}

function stub(type, directory, slug, entity, extra = []) {
  if (entity.description === undefined)
    problems.push(`no English description: ${directory}/${slug} (${entity.id})`);
  emit(`${directory}/${slug}.md`, [
    `type: ${type}`,
    `title: ${q(entity.label)}`,
    `description: ${q(capital(entity.description ?? `${type} in the history of philosophy`))}`,
    "status: draft",
    "sources:",
    wikidataSource(entity.id, entity.label),
    `generated: ${GENERATED}`,
    `x-philo-wikidata: ${entity.id}`,
    ...extra,
    "x-philo-stub: true",
  ]);
}

// ---------- schools ----------

const schools = new Map(); // slug -> { id, label, description }
for (const slug of manifest.schools.fromSeed) {
  const node = bySlug.get(`school:${slug}`);
  if (node === undefined) problems.push(`school not in the seed: ${slug}`);
  else schools.set(slug, { id: node.id, label: node.label.en, description: node.description?.en });
}
for (const [slug, title] of Object.entries(manifest.schools.byTitle)) {
  const entity = await resolveTitle(title);
  if (entity === null) problems.push(`school not found on Wikipedia: ${title}`);
  else schools.set(slug, entity);
}
const schoolSlugById = new Map([...schools].map(([slug, entity]) => [entity.id, slug]));

// ---------- works ----------

const works = new Map(); // slug -> { id, label, year, authors: [thinker slug] }
const rename = manifest.works.rename;
for (const [thinker, slugs] of Object.entries(manifest.works.fromSeed)) {
  for (const seedSlug of slugs) {
    const node = bySlug.get(`work:${seedSlug}`);
    if (node === undefined) {
      problems.push(`work not in the seed: ${seedSlug}`);
      continue;
    }
    const slug = rename[seedSlug] ?? seedSlug;
    const years = node.publication?.distinctYears ?? [];
    const work = works.get(slug) ?? {
      id: node.id,
      label: node.label.en,
      years,
      authors: [],
      statedOnWork: false,
    };
    work.authors.push(thinker);
    works.set(slug, work);
  }
}
for (const [thinker, entries] of Object.entries(manifest.works.byTitle)) {
  const author = bySlug.get(`thinker:${thinker}`);
  for (const [slug, title] of Object.entries(entries)) {
    const entity = await resolveTitle(title);
    if (entity === null) {
      problems.push(`work not found on Wikipedia: ${title}`);
      continue;
    }
    if (!entity.authors.includes(author.id)) {
      problems.push(`Wikidata does not name ${thinker} as author (P50) of ${title} (${entity.id}); left out`);
      continue;
    }
    works.set(slug, {
      id: entity.id,
      label: entity.label,
      years: entity.years,
      authors: [thinker],
      statedOnWork: true,
    });
  }
}

// ---------- concepts and terms ----------

const ideas = [];
for (const [type, directory, entries] of [
  ["Concept", "concepts", manifest.concepts],
  ["Term", "terms", manifest.terms],
]) {
  for (const [slug, title] of Object.entries(entries)) {
    const entity = await resolveTitle(title);
    if (entity === null) problems.push(`${type} not found on Wikipedia: ${title}`);
    else ideas.push({ type, directory, slug, entity, title });
  }
}

// ---------- thinkers ----------

const LICENCES = { pd: "PD" };
const licence = (code) => LICENCES[code] ?? code.toUpperCase();
const thinkers = seed.nodes.filter((node) => node.type === "thinker");
const slugOf = (id) => byId.get(id)?.slug;

for (const node of thinkers) {
  const sources = [wikidataSource(node.id, node.label.en)];
  const edges = [];
  const edge = (type, target, source = "wikidata") =>
    edges.push(`  - { type: ${type}, target: ${target}, sources: [${source}] }`);

  for (const item of seed.edges) {
    if (item.type === "influenced" && item.to === node.id && byId.get(item.from)?.type === "thinker") {
      edge("influenced_by", `/thinkers/${slugOf(item.from)}.md`);
    }
    if (item.type === "student_of" && item.from === node.id)
      edge("student_of", `/thinkers/${slugOf(item.to)}.md`);
    if (item.type === "member_of" && item.from === node.id && schoolSlugById.has(item.to)) {
      edge("member_of", `/schools/${schoolSlugById.get(item.to)}.md`);
    }
  }
  for (const [slug, work] of works) {
    if (!work.authors.includes(node.slug)) continue;
    if (work.statedOnWork) {
      const id = `wikidata-${slug}`;
      sources.push(
        `  - { id: ${id}, resource: "https://www.wikidata.org/wiki/${work.id}", title: ${q(`Wikidata: ${work.label}`)}, x-philo-kind: wikidata }`,
      );
      edge("authored", `/works/${slug}.md`, id);
    } else {
      edge("authored", `/works/${slug}.md`);
    }
  }

  const image = seed.images[node.id];
  const usable =
    image?.accepted === true &&
    image.downloaded === true &&
    image.localPath != null &&
    image.publicDomainBasis !== "country-specific"; // held back until the owner accepts it
  let imageLines = [];
  if (usable) {
    const file = `/images/thinkers/${node.slug}${extname(image.localPath)}`;
    imageLines = [
      "x-philo-image:",
      `  file: ${file}`,
      `  licence: ${licence(image.licenceCode)}`,
      `  author: ${q(image.author)}`,
      `  source: ${q(image.descriptionUrl)}`,
    ];
    if (WRITE) {
      mkdirSync(dirname(join(OUT, file)), { recursive: true });
      copyFileSync(join(SEED_DIR, image.localPath), join(OUT, file));
    }
  }
  const resources = ["en", "es", "fr"]
    .map((language) => [language, seed.summaries[node.id]?.[language]])
    .filter(([, summary]) => summary?.url !== undefined)
    .map(
      ([language, summary]) =>
        `  - { title: ${q(`${summary.title} (Wikipedia)`)}, url: ${q(summary.url)}, kind: wikipedia, lang: ${language} }`,
    );

  emit(`thinkers/${node.slug}.md`, [
    "type: Thinker",
    `title: ${q(node.label.en)}`,
    `description: ${q(capital(node.description.en))}`,
    "status: draft",
    "sources:",
    ...sources,
    `generated: ${GENERATED}`,
    `x-philo-wikidata: ${node.id}`,
    yearValue(node.birth) && `x-philo-born: ${yearValue(node.birth)}`,
    yearValue(node.death) && `x-philo-died: ${yearValue(node.death)}`,
    node.death == null ? "x-philo-living: true" : undefined,
    ...imageLines,
    edges.length > 0 ? "x-philo-edges:" : undefined,
    ...edges,
    resources.length > 0 ? "x-philo-resources:" : undefined,
    ...resources,
  ]);
}

// ---------- stubs ----------

for (const [slug, entity] of schools) stub("School", "schools", slug, entity);
const names = (slugs) => slugs.map((slug) => bySlug.get(`thinker:${slug}`).label.en).join(" and ");
for (const [slug, work] of works) {
  // Several dates on Wikidata, or a date that the manifest distrusts: say none. An ancient date is a guess.
  const year = work.years.length === 1 && !manifest.works.noYear.includes(slug) ? work.years[0] : undefined;
  if (work.years.length > 1)
    problems.push(`several publication years, none written: ${slug} ${work.years.join(", ")}`);
  stub(
    "Work",
    "works",
    slug,
    {
      id: work.id,
      label: manifest.works.titles[slug] ?? work.label,
      description: `Work by ${names(work.authors)}`,
    },
    year === undefined ? [] : [`x-philo-year: ${year < 0 ? `{ year: ${year}, circa: true }` : year}`],
  );
}
for (const { type, directory, slug, entity } of ideas) stub(type, directory, slug, entity);

// ---------- report ----------

const line = (label, entity) =>
  `${label.padEnd(34)} ${String(entity.id).padEnd(11)} ${String(entity.label).padEnd(44)} ${entity.description ?? "(no description)"}`;
console.log("Resolved by Wikipedia title. Read every line: the item must be the idea that was meant.\n");
for (const [slug, title] of Object.entries(manifest.schools.byTitle)) {
  if (schools.has(slug)) console.log(line(`schools/${slug}`, schools.get(slug)), `<- ${title}`);
}
for (const { directory, slug, entity } of ideas) console.log(line(`${directory}/${slug}`, entity));
console.log("\nWorks");
for (const [slug, work] of works) {
  console.log(
    `${`works/${slug}`.padEnd(52)} ${work.id.padEnd(11)} ${String(work.label).padEnd(50)} ${work.years.join(",")} ${work.authors.join("+")}`,
  );
}
console.log(
  `\n${written.length} files (${WRITE ? "written" : "dry run"}): ${thinkers.length} thinkers, ${schools.size} schools, ${works.size} works, ${ideas.length} concepts and terms`,
);
for (const item of written.filter((entry) => entry.startsWith("kept"))) console.log(item);
console.log(`\n${problems.length} problems`);
for (const problem of problems) console.log(`  ${problem}`);
