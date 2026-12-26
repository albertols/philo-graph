---
id: "003"
title: Stack skeleton
status: accepted
milestone: M0
adr: ["0006", "0007", "0008", "0011"]
---

# Spec 003: stack skeleton

One command starts the whole platform on one port, with Node only. The skeleton carries no
content yet: it proves that the web application, the API and the database work together on
macOS, Windows and Linux. M1 puts the first 30 thinkers through it.

## Acceptance criteria

- **AC-003-01** `GET /api/health` answers 200 with `status: "ok"`, the version of the platform, and the engine and version of the store.
- **AC-003-02** An unknown path under `/api/` answers 404 with a JSON body. A failure inside a handler answers 500 with a JSON body and no stack trace.
- **AC-003-03** The store opens an embedded PostgreSQL in a directory, with no service to install, and opens the same directory again after it was closed.
- **AC-003-04** `GET /api/openapi.json` answers an OpenAPI 3.1 document that lists every route of the API.
- **AC-003-05** The built web server answers `/api/health` on its own port: the API runs inside it.
- **AC-003-06** `/` redirects to `/en`. `/en`, `/es` and `/fr` answer HTML with the matching `lang` attribute. Another first segment answers 404.
- **AC-003-07** The home page shows the version and the state of the store that the API reports.
- **AC-003-08** `pnpm start` builds the database of the content as it is now, in a directory named by its version. When the content has errors, it serves the newest database that exists and says so. With no database at all it stops.
- **AC-003-09** The gates build the web application into a directory of their own, so a platform that is running keeps its files.
- **AC-003-10** One Ctrl+C ends the platform, also after a page has read the database. The server closes the database first.

## Out of scope

- Content in the database, search and the graph (M1).
- A browser-driven test. The checks here read HTML and JSON over HTTP.
