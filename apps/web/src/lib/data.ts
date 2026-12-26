// What a screen asks the server for. Each function runs on the server, also when the browser
// navigates: the browser then calls it over HTTP.

import { ENTITY_ID, LANGUAGES, type Language } from "@philo-graph/schema";
import { createServerFn } from "@tanstack/react-start";
import { readEntity, readGraph, readHealth } from "../server/api.ts";

const isLanguage = (value: unknown): value is Language => LANGUAGES.some((language) => language === value);

function language(input: unknown): Language {
  if (!isLanguage(input)) throw new Error("Unknown language");
  return input;
}

export const getHealth = createServerFn({ method: "GET" }).handler(() => readHealth());

export const getGraph = createServerFn({ method: "GET" })
  .validator(language)
  .handler(({ data }) => readGraph(data));

export const getEntity = createServerFn({ method: "GET" })
  .validator((input: { id: string; language: Language }) => {
    if (!ENTITY_ID.test(input.id)) throw new Error("Unknown entity");
    return { id: input.id, language: language(input.language) };
  })
  .handler(({ data }) => readEntity(data.id, data.language));
