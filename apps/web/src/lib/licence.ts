// The licence of an image, as a reader knows it. The content writes short codes: docs/adr/0010-licences.md

import type { Strings } from "../i18n.ts";

export function licenceOf(code: string, t: Strings): { readonly name: string; readonly url?: string } {
  if (code === "PD") return { name: t.publicDomain };
  if (code.startsWith("CC0")) {
    return { name: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/" };
  }
  const [, kind, version] = /^CC[- ](BY(?:-SA)?)[- ](\d\.\d)$/.exec(code) ?? [];
  if (kind === undefined || version === undefined) return { name: code };
  return {
    name: `CC ${kind} ${version}`,
    url: `https://creativecommons.org/licenses/${kind.toLowerCase()}/${version}/`,
  };
}
