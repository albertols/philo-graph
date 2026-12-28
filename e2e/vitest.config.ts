import { availableParallelism } from "node:os";
import { defineConfig } from "vitest/config";

// The stack gate: these tests talk to the built server over HTTP. Run by `pnpm gates`.
export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ["**/*.test.ts"],
    // The limits only matter to a test that fails, or to a slow machine: a wait ends when its
    // state is there. A machine without a graphics card draws WebGL on the processor.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    expect: { poll: { timeout: 8_000 } },
    // Each file starts a server and a Chrome. More than four at a time slow each other down, and
    // a hosted runner has three or four cores: there it is two.
    maxWorkers: Math.min(4, Math.ceil(availableParallelism() / 2)),
  },
});
