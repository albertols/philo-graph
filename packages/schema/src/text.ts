// From the HTML that the pipeline renders to plain text: for the search and for a card.

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };

/**
 * The words of a rendered text, without its tags and without the numbers of its footnotes. A
 * heading ends like a sentence, so that it does not run into the text below it.
 */
export function plainText(html: string): string {
  return html
    .replace(/<sup\b[^>]*>.*?<\/sup>/gs, "")
    .replace(/([.!?:…]?)<\/h[1-6]>/g, (_, end: string) => `${end === "" ? "." : end} `)
    .replace(/<\/(?:p|li|blockquote)>/g, " ")
    .replace(/<[^>]*>/g, "")
    .replace(
      /&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi,
      (whole, hex?: string, decimal?: string, name?: string) => {
        if (hex !== undefined) return String.fromCodePoint(Number.parseInt(hex, 16));
        if (decimal !== undefined) return String.fromCodePoint(Number(decimal));
        return NAMED[name ?? ""] ?? whole;
      },
    )
    .replace(/[ \t\r\n]+/g, " ")
    .trim();
}
