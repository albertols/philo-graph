import { defineConfig } from "vitest/config";

// The stack gate: these tests talk to the built server over HTTP. Run by `pnpm gates`.
export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ["**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Each file starts a server and a Chrome. More than four at a time slow each other down.
    maxWorkers: 4,
  },
});
