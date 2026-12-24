# ADR 0010: Apache-2.0 for code, CC BY-SA 4.0 for content, free images only

- **Status:** accepted, 2026-12-24
- **Code:** `FREE_LICENCE` in `packages/schema/src/frontmatter.ts`

## Context

The repository is public. Peers clone it and run it; later anyone may. It shows
Wikipedia text and portraits from Wikimedia Commons, which have conditions.

## Decision

- **Code: Apache-2.0** (`LICENSE`). Permissive, with a patent grant.
- **Content: CC BY-SA 4.0** (`content/LICENSE.md`). Wikipedia text is CC BY-SA, so
  a page that shows it beside our text is simplest to reuse under the same terms.
- **Images: free licences only.** Public domain, CC0, CC BY and CC BY-SA. The
  schema rejects any other value. No "fair use", no non-commercial, no no-derivatives.
- **Every image records** its licence, its author and its source page, and the
  screen shows them.
- **Thumbnails are committed** to the English bundle, about 256 px, so the
  application works offline right after cloning. The full image stays at its source.
- **No free image: a generated monogram.** Never a copyrighted photograph.
- **Linked, never copied:** the Stanford Encyclopedia of Philosophy, the Internet
  Encyclopedia of Philosophy, PhilPapers, videos and any other copyrighted work.
- **Third-party code** keeps its licence and its notice: `third_party/` and `NOTICE`.

## Consequences

- Anyone may reuse the content with attribution and the same licence.
- Some living thinkers will have a monogram, because no free portrait exists.
- A share-alike licence means a closed derivative of the content is not allowed.
  That is intended.
- The licence of an image is checked at the gate, not by memory.

## Alternatives

- **MIT for code.** Equally fine; Apache-2.0 adds the patent grant. One line to change.
- **CC BY 4.0 for content.** More permissive, but then each Wikipedia excerpt would
  need a separate licence notice on the page.
- **Hotlinking images from Commons.** Nothing to store, but no offline use, and
  every page view calls a third party.
- **Download on first run.** A smaller repository, but the first start would need
  the network and many requests to Commons.

## Exit

The code licence can change while the owner holds all the copyright. Contributions
from others make that harder; decide before accepting the first outside pull request.
