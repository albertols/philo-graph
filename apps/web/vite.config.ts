import { resolve } from "node:path";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

// The gates build into a directory of their own (PHILO_OUTPUT), so that they never rewrite the
// files of a platform that is running from `.output`.
const output = process.env.PHILO_OUTPUT;

// Decision: docs/adr/0008-web-framework.md
export default defineConfig({
  plugins: [
    tanstackStart(),
    // Nitro turns the build into one Node server: node .output/server/index.mjs
    nitro({
      // The database is WebAssembly with data files next to it. It stays a package,
      // copied whole into the output, so that it finds them.
      traceDeps: ["@electric-sql/pglite*"],
      plugins: [resolve(import.meta.dirname, "src/server/shutdown.ts")],
      ...(output === undefined ? {} : { output: { dir: resolve(import.meta.dirname, output) } }),
    }),
    // The React plugin comes after the Start plugin.
    viteReact(),
  ],
});
