// What a person reads of a gate that failed: the name of every failure, then the end of the output.
// Spec: specs/002-harness.md, AC-002-09

import { stripVTControlCharacters } from "node:util";

/** The lines at the end hold the reason of the last failures, and the verdict of the tool. */
const END = 40;

export function digest(output: string): string {
  const lines = output.trimEnd().split("\n");
  const early = lines
    .slice(0, -END)
    .filter((line) => /^\s*(?:×|FAIL\s)/.test(stripVTControlCharacters(line)));
  return [...new Set(early), ...lines.slice(-END)].join("\n");
}
