import root from "../../../package.json" with { type: "json" };

export { type AppOptions, createApp, errorSchema, type Health, healthSchema } from "./app.ts";
export { openStore, type Store, type StoreInfo } from "./store.ts";

/** The version of the platform: one number for the whole repository. */
export const VERSION: string = root.version;
