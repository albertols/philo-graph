# Architecture decisions

One file per decision, 500 words at most. How to write one: the `adr` skill.
Why this form: [ADR 0001](0001-record-decisions.md).

| ADR | Decision | Evidence |
| :-- | :-- | :-- |
| [0001](0001-record-decisions.md) | Record decisions as short ADRs | |
| [0002](0002-content-format-okf.md) | The content is OKF v0.3 bundles in git; NVIDIA Auto Ontology rejected | OKF spec, spec 001 |
| [0003](0003-ontology.md) | Eight kinds of node, ten kinds of edge | |
| [0004](0004-languages.md) | English is canonical; Spanish and French are prose overlays | |
| [0005](0005-content-trust.md) | Every text shows where it came from and who checked it | |
| [0006](0006-database.md) | PGlite holds the content and the search index | spike `database` |
| [0007](0007-api.md) | One Hono application; the graph is walked in memory | spike `database` |
| [0008](0008-web-framework.md) | TanStack Start for the web application | spike `web-framework` |
| [0009](0009-graph-renderer.md) | sigma draws the 2D explorer; 3D loads on demand | spike `renderer` |
| [0010](0010-licences.md) | Apache-2.0 for code, CC BY-SA 4.0 for content, free images only | |
| [0011](0011-run-mode.md) | The whole stack starts with Node only | |
| [0012](0012-harness.md) | Specs first, tests first, one verdict line | spec 002 |
| [0013](0013-documentation.md) | Figures first, one owner per fact, no mermaid | |
| [0014](0014-open-data-sources.md) | Open data sources and how far to trust them | spike `seed-data` |
| [0015](0015-baked-layout.md) | The pipeline bakes the layout, with thinkers on a time axis | spike `renderer`, spec 004 |
| [0016](0016-design-system.md) | One design system from the three prototypes: three panes, serif reading, two themes | prototypes of M0 |
| [0017](0017-api-finds-paths.md) | The API finds a path, and the explorer asks it | spec 008 |
