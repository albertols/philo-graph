// The search index: the names of every entity in every language, and the words of its texts.
// A name is found by its beginning and by a spelling that is almost right; a text is found by the
// stems of its words. The spike compared the designs: spikes/database/RESULTS.md
// Decision: docs/adr/0006-database.md. Spec: specs/007-search.md

import type { PGlite, Transaction } from "@electric-sql/pglite";
import { fuzzystrmatch } from "@electric-sql/pglite/contrib/fuzzystrmatch";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import {
  type Dataset,
  DEPTHS,
  type Depth,
  ENTITY_TYPES,
  type EntityType,
  type GraphNode,
  LANGUAGES,
  type Language,
  plainText,
  type SearchDocument,
  type SearchHit,
} from "@philo-graph/schema";

export const EXTENSIONS = { fuzzystrmatch, pg_trgm, unaccent };

const STEMMERS: Record<Language, string> = { en: "english", es: "spanish", fr: "french" };
const WORDS = "asciiword, asciihword, hword_asciipart, word, hword, hword_part";

/** The marks around a found word. No text holds them: they are characters of private use. */
const [OPEN, CLOSE] = ["\ue000", "\ue001"];

// `unaccent` runs before the stemmer, so "educacion" finds "educación".
const configuration = (language: Language): string => `
  do $$ begin
    if not exists (select from pg_ts_config where cfgname = 'philo_${language}') then
      create text search configuration philo_${language} (copy = ${STEMMERS[language]});
      alter text search configuration philo_${language}
        alter mapping for ${WORDS} with unaccent, ${STEMMERS[language]}_stem;
    end if;
  end $$;`;

export const SEARCH_SCHEMA = `
  create extension if not exists fuzzystrmatch;
  create extension if not exists pg_trgm;
  create extension if not exists unaccent;
  ${LANGUAGES.map(configuration).join("\n")}
  create table if not exists search_name (
    id       text not null,
    language text not null,
    type     text not null,
    degree   int  not null,
    label    text not null,
    norm     text not null,
    primary key (id, language)
  );
  create or replace function philo_letters(word text) returns text language sql immutable strict as
    $$ select string_agg(letter, '' order by letter) from regexp_split_to_table(word, '') as letter $$;
  create table if not exists search_word (
    word     text not null,
    letters  text not null,
    id       text not null,
    language text not null,
    primary key (word, id, language)
  );
  create index if not exists search_word_start on search_word (word text_pattern_ops);
  create index if not exists search_word_letters on search_word (letters);
  create index if not exists search_word_near on search_word using gin (word gin_trgm_ops);
  create table if not exists search_text (
    id       text not null,
    language text not null,
    depth    text not null,
    body     text not null,
    words    tsvector not null,
    primary key (id, language, depth)
  );
  create index if not exists search_text_words on search_text using gin (words);
  set pg_trgm.similarity_threshold = 0.2;
`;

/** Fills the index. It runs inside the transaction that writes the dataset. */
export async function writeSearch(transaction: Transaction, dataset: Dataset): Promise<void> {
  for (const language of LANGUAGES) {
    const degrees = new Map(dataset.graphs[language].nodes.map((node) => [node.id, node.degree]));
    for (const entity of dataset.entities[language]) {
      await transaction.query(
        `insert into search_name (id, language, type, degree, label, norm)
         values ($1, $2, $3, $4, $5,
                 trim(regexp_replace(lower(unaccent($5)), '[^[:alnum:]]+', ' ', 'g')))`,
        [entity.id, language, entity.type, degrees.get(entity.id) ?? 0, entity.title],
      );
      // A text that is not translated is in the index of the language that it is written in.
      if (entity.textLanguage !== language) continue;
      for (const depth of DEPTHS) {
        const text = entity.texts[depth];
        if (text === undefined) continue;
        await transaction.query(
          `insert into search_text (id, language, depth, body, words)
           values ($1, $2, $3, $4, to_tsvector('philo_${language}', $4))`,
          [entity.id, language, depth, plainText(text.html).replaceAll(OPEN, "").replaceAll(CLOSE, "")],
        );
      }
    }
  }
  await transaction.exec(`
    insert into search_word (word, letters, id, language)
    select distinct word, philo_letters(word), id, language from search_name, regexp_split_to_table(norm, ' ') as word
    where word <> ''`);
}

// Every word of the question must stand in the same name: whole, as a beginning, or almost.
// "Almost" is two letters that changed places, one other change in a word of 5 or 6 letters, and
// two in a longer one. In a word of 4 letters another change makes another word: "mill", "will".
const FIND_NAMES = `
  with asked as (
    select place, word, philo_letters(word) as letters,
           case when length(word) >= 7 then 2 when length(word) >= 5 then 1 else 0 end as allowed
    from (select row_number() over () as place, lower(unaccent(word)) as word
          from unnest($1::text[]) as word) as w
  ),
  met as (
    select w.id, w.language, asked.place, case when w.word = asked.word then 0 else 1 end as cost
    from asked join search_word w on w.word like asked.word || '%'
    union all
    select w.id, w.language, asked.place, 11
    from asked join search_word w on length(asked.word) >= 4 and w.letters = asked.letters
     and levenshtein_less_equal(w.word, asked.word, 2) <= 2
    union all
    select w.id, w.language, asked.place, 10 + levenshtein(w.word, asked.word)
    from asked join search_word w on asked.allowed > 0 and w.word % asked.word
     and levenshtein_less_equal(w.word, asked.word, asked.allowed) <= asked.allowed
  ),
  found as (
    select id, language, place, min(cost) as cost from met group by id, language, place
  ),
  named as (
    select n.id, n.type, n.degree,
           min(case when n.norm = (select string_agg(word, ' ' order by place) from asked) then 0
                    when f.worst = 0 then 1
                    when f.worst = 1 then 2
                    else f.total end) as cost
    from (select id, language, max(cost) as worst, sum(cost) as total
          from found group by id, language
          having count(*) = (select count(*) from asked)) f
    join search_name n using (id, language)
    group by n.id, n.type, n.degree
  )
  select id, type, cost::int as cost from named
  order by cost, array_position($2::text[], type), degree desc, id`;

const findTexts = (language: Language): string => `
  select distinct on (id) t.id, n.type, t.depth,
         -- The word itself counts before a longer word that begins like it, and words that stand
         -- close together count before words that are far apart.
         (t.words @@ whole)::int as whole, ts_rank_cd(t.words, asked, 1) as rank
  from search_text t
  join search_name n using (id, language),
       to_tsquery('philo_${language}', $1) as asked, to_tsquery('philo_${language}', $2) as whole
  where t.language = '${language}' and t.words @@ asked
  order by id, whole desc, rank desc, t.depth`;

const passages = (language: Language): string => `
  select t.id, ts_headline('philo_${language}', t.body, to_tsquery('philo_${language}', $1),
           'StartSel=${OPEN}, StopSel=${CLOSE}, MaxFragments=1, MinWords=12, MaxWords=24, ShortWord=2') as passage
  from search_text t
  join unnest($2::text[], $3::text[]) as wanted(id, depth) using (id, depth)
  where t.language = '${language}'`;

export interface SearchOptions {
  readonly language: Language;
  /** Keep these types only. Without it, all of them. */
  readonly types?: readonly EntityType[];
  readonly limit?: number;
}

/** The words of a question. Nothing else of it reaches the database. */
export function wordsOf(query: string): string[] {
  return query.normalize("NFKC").match(/[\p{L}\p{N}]+/gu) ?? [];
}

const partsOf = (marked: string) =>
  marked
    .split(OPEN)
    .flatMap((piece, index) => {
      if (index === 0) return [{ text: piece, marked: false }];
      const [word = "", rest = ""] = piece.split(CLOSE);
      return [
        { text: word, marked: true },
        { text: rest, marked: false },
      ];
    })
    .filter((part) => part.text !== "");

export async function search(
  database: PGlite,
  nodes: (language: Language) => Promise<ReadonlyMap<string, GraphNode>>,
  query: string,
  { language, types, limit = 20 }: SearchOptions,
): Promise<SearchDocument> {
  const words = wordsOf(query);
  if (words.length === 0) return { query, language, counts: {}, hits: [] };

  type Found = { id: string; type: EntityType; match: SearchHit["match"]; depth?: Depth };
  const named = await database.query<{ id: string; type: EntityType; cost: number }>(FIND_NAMES, [
    words,
    ENTITY_TYPES,
  ]);
  const found: Found[] = named.rows.map(({ id, type, cost }) => ({
    id,
    type,
    match: cost < 10 ? "name" : "close",
  }));

  // The last word may still be in the making, so its beginning is enough.
  const whole = words.map((word) => `'${word}'`).join(" & ");
  const asked = `${whole}:*`;
  const read = await database.query<{
    id: string;
    type: EntityType;
    depth: Depth;
    whole: number;
    rank: number;
  }>(findTexts(language), [asked, whole]);
  const known = new Set(found.map((hit) => hit.id));
  found.push(
    ...read.rows
      .filter((row) => !known.has(row.id))
      .sort((a, b) => b.whole - a.whole || b.rank - a.rank || (a.id < b.id ? -1 : 1))
      .map(({ id, type, depth }) => ({ id, type, depth, match: "text" as const })),
  );

  const counts: SearchDocument["counts"] = {};
  for (const { type } of found) counts[type] = (counts[type] ?? 0) + 1;

  const shown = found.filter((hit) => types === undefined || types.includes(hit.type)).slice(0, limit);
  const texts = shown.flatMap((hit) => (hit.depth === undefined ? [] : [{ id: hit.id, depth: hit.depth }]));
  const marked = new Map<string, string>();
  if (texts.length > 0) {
    const result = await database.query<{ id: string; passage: string }>(passages(language), [
      asked,
      texts.map((text) => text.id),
      texts.map((text) => text.depth),
    ]);
    for (const { id, passage } of result.rows) marked.set(id, passage);
  }

  const drawn = await nodes(language);
  const labels = await database.query<{ id: string; label: string }>(
    "select id, label from search_name where language = $1 and id = any($2::text[])",
    [language, shown.map((hit) => hit.id)],
  );
  const label = new Map(labels.rows.map((row) => [row.id, row.label]));
  const hits = shown.map(({ id, type, match, depth }): SearchHit => {
    const node = drawn.get(id);
    return {
      id,
      type,
      label: label.get(id) ?? id,
      ...(node?.era === undefined ? {} : { era: node.era }),
      ...(node?.year === undefined ? {} : { year: node.year }),
      ...(node?.image === undefined ? {} : { image: node.image }),
      match,
      ...(depth === undefined ? {} : { passage: { depth, parts: partsOf(marked.get(id) ?? "") } }),
    };
  });
  return { query, language, counts, hits };
}
