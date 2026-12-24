# Draw a diagram

Source and output share one name in `docs/assets/diagrams/`. Commit both.

## D2: services, flows, decisions, sequences

```d2
# Claim: the database is rebuilt from the content files; nothing is edited in it.
# Code: packages/pipeline/src/cli.ts
...@_style
direction: right

content: "Content bundles\nMarkdown + YAML" {class: content}
pipeline: "Pipeline\nvalidate, bake, seed" {class: pipeline}
db: "Database\nrebuildable" {class: db}

content -> pipeline: "reads" {class: flow}
pipeline -> db: "seeds" {class: flow}
```

The first two comments are required: the claim, and the code to read when the
figure must change. `...@_style` brings the colours, the font sizes and the layout
engine (ELK, which ships with D2 and needs no licence).

| Class | For |
| :-- | :-- |
| `content` | the Markdown bundles and their assets |
| `pipeline` | build-time code: ingest, validate, bake, seed |
| `db` | the database and the search index |
| `api` | the API process |
| `web` | the browser application |
| `external` | a system we do not run: Wikidata, Wikipedia, Commons |
| `data` | a value, a file, a decision or an outcome |
| `actor` | a person: student, lecturer, reviewer |
| `group` | add it to a titled box around other boxes |
| `flow` | every arrow |
| `wait` | a dashed arrow: build time, a manual step, or a later milestone |

- A sequence starts with `shape: sequence_diagram`.
- For panels that do not connect, set `grid-columns: 1` at the top level and give
  each panel one `group`.
- A decision is `shape: diamond` with class `data`. Label its arrows `yes` and `no`.
- An SVG wider than 900 px gets small on a page. Prefer `direction: down` then.
- `left`, `right`, `top`, `bottom`, `shape`, `label` and `icon` are reserved: do not
  use them as box names.

## draw.io: when position carries meaning

Use it when the place of a box says something that a layout engine would lose.
Use the fills and borders of `_style.d2`. Export the SVG beside the `.drawio` file.

## Look at it

Render, then open the figure at the width of a page. Use `#0d1117` to see it on dark.

```bash
node scripts/render-diagrams.ts --fix
echo "<body style='background:#fff'><img style='max-width:900px' \
  src='file://$PWD/docs/assets/diagrams/<name>.svg'>" > <scratch>/figure.html
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --allow-file-access-from-files --window-size=940,900 \
  --screenshot=<scratch>/figure.png "file://<scratch>/figure.html"
```

| You see | Do |
| :-- | :-- |
| An arrow crosses a label | shorten the label, or change `direction` |
| Arrows cross each other | draw one arrow from the group, not one per box |
| Text is smaller than the page's text | remove boxes, or use `direction: down` |
| A fill you did not choose | the box has no class |
