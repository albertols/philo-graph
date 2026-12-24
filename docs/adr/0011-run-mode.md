# ADR 0011: the whole stack starts with Node only

- **Status:** accepted, 2026-12-24

## Context

For now the platform runs on the laptops of the owner, peer students and lecturers.
Many of them have no Docker and will not install a database server. Later the same
code may serve a public audience.

## Decision

- **One prerequisite: Node 22.18 or newer**, with pnpm through Corepack.
- **Two commands:** `pnpm install`, then `pnpm start`. `start` checks the content,
  builds the database when the content has changed, and starts one local process:
  the web application with the API inside ([ADR 0007](0007-api.md)).
- **The database is embedded** in that process ([ADR 0006](0006-database.md)). It
  is a directory under `.philo/`, which git ignores. Deleting it loses nothing.
- **No native compilation.** A dependency must ship prebuilt binaries for macOS,
  Windows and Linux, or be pure JavaScript or WebAssembly.
- **TypeScript runs as it is.** Node strips the types; the Node packages have no build step.
- **No network at run time.** The application works offline after `pnpm install`.
  Only the pipeline's ingest step calls Wikidata, Wikipedia and Commons, and its
  results are committed.
- **Docker is optional** and arrives with the scale milestone: a Compose file with
  a real Postgres, for a public deployment.

## Consequences

- A peer is running in two commands, on any of the three systems.
- CI runs the gates on macOS, Windows and Linux, because "it works on my Mac" is
  the main risk of this decision.
- The repository carries the thumbnails and the ingested open data, so it is
  larger than a code-only repository.
- An embedded database serves one process. Many processes need the Docker path.

## Alternatives

- **Docker Compose only.** Closest to a production stack. Rejected as the only way
  in: it puts a large install in front of a philosophy student. On the owner's
  machine the Compose plugin was not even installed.
- **A hosted instance.** Nothing to install, but the owner asked for local services
  for now, and a host must be paid for and kept safe.
- **A static site with no server.** At 3,000 nodes it would be enough. The owner
  chose a full stack so that search over long texts, larger graphs and a public
  audience do not need a rewrite.

## Exit

The API speaks to the database through one adapter. Moving to a server database
is a new adapter and a Compose file, not a change of the application.
