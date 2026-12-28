// What a screen asks the server for. Each function runs on the server, also when the browser
// navigates: the browser then calls it over HTTP.

import { ENTITY_ID, LANGUAGES, type Language, type PathVia, SEARCH_LIMIT } from "@philo-graph/schema";
import { createServerFn } from "@tanstack/react-start";
import {
  readCard,
  readCredits,
  readEntity,
  readGraph,
  readHealth,
  readPaths,
  readSearch,
} from "../server/api.ts";

const isLanguage = (value: unknown): value is Language => LANGUAGES.some((language) => language === value);

function language(input: unknown): Language {
  if (!isLanguage(input)) throw new Error("Unknown language");
  return input;
}

export const getHealth = createServerFn({ method: "GET" }).handler(() => readHealth());

export const getGraph = createServerFn({ method: "GET" })
  .validator(language)
  .handler(({ data }) => readGraph(data));

export const getCredits = createServerFn({ method: "GET" })
  .validator(language)
  .handler(({ data }) => readCredits(data));

const entityInLanguage = (input: { id: string; language: Language }) => {
  if (!ENTITY_ID.test(input.id)) throw new Error("Unknown entity");
  return { id: input.id, language: language(input.language) };
};

export const getEntity = createServerFn({ method: "GET" })
  .validator(entityInLanguage)
  .handler(({ data }) => readEntity(data.id, data.language));

export const getCard = createServerFn({ method: "GET" })
  .validator(entityInLanguage)
  .handler(({ data }) => readCard(data.id, data.language));

export const getSearch = createServerFn({ method: "GET" })
  .validator((input: { query: string; language: Language; kind?: string }) => {
    if (typeof input.query !== "string") throw new Error("No question");
    return {
      query: input.query.slice(0, SEARCH_LIMIT),
      language: language(input.language),
      ...(typeof input.kind === "string" ? { kind: input.kind } : {}),
    };
  })
  .handler(({ data }) => readSearch(data.query, data.language, data.kind));

export const getPaths = createServerFn({ method: "GET" })
  .validator((input: { from: string; to: string; language: Language; via?: PathVia; hide?: string }) => {
    if (!ENTITY_ID.test(input.from) || !ENTITY_ID.test(input.to)) throw new Error("Unknown entity");
    return {
      from: input.from,
      to: input.to,
      lang: language(input.language),
      via: input.via === "influence" ? "influence" : "any",
      ...(typeof input.hide === "string" && input.hide !== "" ? { hide: input.hide } : {}),
    };
  })
  .handler(({ data }) => readPaths(data));
