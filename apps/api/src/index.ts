import root from "../../../package.json" with { type: "json" };

export { buildStore, memoryStore, openStore, type Store, type StoreInfo } from "@philo-graph/store";
export { type AppOptions, createApp, errorSchema, type Health, healthSchema } from "./app.ts";

/** The version of the platform: one number for the whole repository. */
export const VERSION: string = root.version;
