// File helpers that the scripts share.

import { existsSync, readdirSync } from "node:fs";
import { delimiter, join } from "node:path";
import { parseFrontmatter } from "../../packages/pipeline/src/bundle.ts";

const SKIPPED = new Set([
  "node_modules",
  "dist",
  ".git",
  ".output",
  ".output-test",
  "spikes",
  "third_party",
  "fixtures",
]);

/** Every file under the given roots whose path matches, without dependencies and build output. */
export function sourceFiles(roots: readonly string[], pattern: RegExp): string[] {
  const found: string[] = [];
  const walk = (path: string): void => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const child = join(path, entry.name).split("\\").join("/"); // the same path on Windows
      if (entry.isDirectory()) {
        if (!SKIPPED.has(entry.name)) walk(child);
      } else if (pattern.test(child)) {
        found.push(child);
      }
    }
  };
  for (const root of roots) {
    if (!existsSync(root)) continue;
    if (pattern.test(root)) found.push(root);
    else walk(root);
  }
  return found.sort();
}

export function markdownFiles(roots: readonly string[]): string[] {
  return sourceFiles(roots, /\.md$/);
}

/** The frontmatter of a Markdown text, or undefined when it has none or it does not parse. */
export function frontmatterOf(text: string): Record<string, unknown> | undefined {
  return parseFrontmatter(text).frontmatter;
}

/** True when a program of that name is on PATH. Works on Windows too. */
export function onPath(program: string): boolean {
  const extensions = process.platform === "win32" ? (process.env.PATHEXT ?? ".EXE;.CMD").split(";") : [""];
  return (process.env.PATH ?? "")
    .split(delimiter)
    .some((directory) => extensions.some((extension) => existsSync(join(directory, program + extension))));
}

/** True when Google Chrome is installed where Playwright looks for its "chrome" channel. */
export function hasChrome(): boolean {
  const places: Record<string, string[]> = {
    darwin: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"],
    linux: ["/opt/google/chrome/chrome"],
    win32: [process.env.LOCALAPPDATA, process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"]]
      .filter((directory) => directory !== undefined)
      .map((directory) => join(directory, "Google", "Chrome", "Application", "chrome.exe")),
  };
  return (places[process.platform] ?? []).some((file) => existsSync(file));
}
