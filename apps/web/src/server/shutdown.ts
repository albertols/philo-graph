// Nitro calls this once at start. On Ctrl+C the server closes its port and then this database.
// Without it the process never ends (AC-003-10).

import { definePlugin } from "nitro";
import { closeApi } from "./api.ts";

export default definePlugin((app) => {
  app.hooks.hook("close", closeApi);
});
