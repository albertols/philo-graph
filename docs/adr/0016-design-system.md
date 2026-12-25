# ADR 0016: one design system from the three prototypes

- **Status:** accepted, 2026-12-25
- **Evidence:** the three prototypes of M0, and the owner's choice of 2026-12-25
- **Code:** `apps/web/src/styles.css`, `apps/web/src/styles/`

## Context

M0 showed three directions: A, a night sky; B, a serif reading page; C, three
panes for work. The owner asked for a mix: the layout of C, the reading column of B
for the longer texts, and A as the dark theme. The platform runs on a laptop with
no network, and a reader spends most of the time in long text beside a dense graph.

## Decision

1. **Three panes** on the explorer: what to show, the graph, the text. Each side
   pane folds. On a narrow screen the panes stack.
2. **Two type families.** Inter for the interface. Source Serif 4 for the Medium
   and Deep texts, on a warm paper column of about 68 characters.
3. **Light by default, a night sky behind a toggle.** The choice is kept in the
   browser and applied before the first paint.
4. **Tokens, not values.** A screen uses the custom properties of `tokens.css`
   only: surfaces, text, lines, accent, one colour for each era and each kind of
   node, three for the kinds of link. The graph reads the same properties, so the
   canvas and the page change theme together.
5. **Colour never stands alone.** A kind of node also has a shape, and a kind of
   link also has a word in the reading pane.
6. **Plain CSS**, one file for each area, no framework and no runtime.
7. **Fonts come from this server**, as packages. A page loads nothing from another site.

## Consequences

- A new screen needs no new colour and no new font size scale.
- A third theme is one more block of tokens.
- The prototypes have done their work and leave the repository.
- Plain CSS has no scoping. Class names must stay specific, and the lint rule on
  the order of selectors stays on.
- A page in a Latin script loads three font files, about 150 kB, that the browser caches.

## Alternatives

- **One prototype as it stood:** each lacked what the owner liked in the others.
- **Tailwind or a component library:** faster at the start, but a dependency that
  shapes every screen, for an interface of five screens.
- **CSS modules:** scoping for free, but the reading text is HTML from the
  pipeline, which needs global rules anyway.
- **System fonts only:** no download, but the reading column then differs on each system.

## Exit

A component library becomes worth its weight when the screens pass about twenty,
or when a second person designs. The tokens then map onto the library's theme, and
the class names go screen by screen.
