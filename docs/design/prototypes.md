# Three design directions

The same two pages, the landing page and the explorer, in three looks. The data is real:
32 thinkers, their schools and links from Wikidata, summaries from Wikipedia, portraits
from Wikimedia Commons ([credits](../assets/prototypes/CREDITS.md)).

**The decision to make:** choose A, B or C, or name the parts to mix. The chosen
direction becomes the design system in M1; the prototypes are then deleted.

## Open them

```sh
pnpm install
pnpm --filter @philo-graph/prototypes dev     # http://localhost:4310
```

Try in each: click a node, hover a node, search "sart", switch to ES or FR, untick a
filter, zoom with the wheel, collapse a pane. On a phone-sized window the reading pane
moves under the graph.

## A. Constellation

A night sky. The graph is the whole page and the panes are glass over it.

![Explorer, constellation](../assets/prototypes/constellation-explore.gif)

<img src="../assets/prototypes/constellation-landing-desktop.jpg" alt="Landing page, constellation" width="560"> <img src="../assets/prototypes/constellation-explore-mobile.jpg" alt="Explorer on a phone, constellation" width="180">

## B. Editorial

Paper, ink and serif type. It reads like a journal; the graph is a plate beside the article.

![Explorer, editorial](../assets/prototypes/editorial-explore.gif)

<img src="../assets/prototypes/editorial-landing-desktop.jpg" alt="Landing page, editorial" width="560"> <img src="../assets/prototypes/editorial-explore-mobile.jpg" alt="Explorer on a phone, editorial" width="180">

## C. Clean product

Light, crisp and familiar. Three panes: filters, canvas, reading.

![Explorer, clean product](../assets/prototypes/product-explore.gif)

<img src="../assets/prototypes/product-landing-desktop.jpg" alt="Landing page, clean product" width="560"> <img src="../assets/prototypes/product-explore-mobile.jpg" alt="Explorer on a phone, clean product" width="180">

## How they compare

| | A. Constellation | B. Editorial | C. Clean product |
|---|---|---|---|
| First impression | Striking, exploratory | Scholarly, calm | Familiar, efficient |
| Best for | The graph as the hero | Long reading (Medium, Deep) | Dense tools and filters |
| Long text | Weakest: light text on dark tires | Strongest: wide serif column | Good |
| Graph legibility | Strong contrast, glow shows focus | Quiet; portraits in grey | Clear; colour names the era |
| Risk | Reads as a toy if overdone | Looks dated if under-designed | Looks like every dashboard |
| Second theme later | A light theme is extra work | A dark theme is extra work | Dark mode is routine |

One possible mix: the layout of C, the reading pane of B, and A as the dark theme.

## What is the same in all three

- Three reading depths per node, with the time each one takes.
- A badge on every text: "From Wikipedia" or "AI draft, not reviewed".
- Wikidata links carry the note "from Wikidata, not yet verified".
- English, Spanish and French, switched in place.
- Collapsible panes, hover cards, links that open in a new tab and copy with one click.
- A monogram where no free portrait exists.

## Limits of a prototype

- The graph is drawn as SVG. The product uses the WebGL renderer of
  [ADR 0009](../adr/0009-graph-renderer.md).
- Timeline, Schools and Tours are named and not built.
- Medium and Deep texts do not exist yet.
- Screenshots are made by `pnpm --filter @philo-graph/prototypes shoot`.
