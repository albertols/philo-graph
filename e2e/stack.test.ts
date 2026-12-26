// Spec 003: one process, one port, Node only. These tests start the built web server
// on a free port with an empty data directory and talk to it over HTTP.
// The screens on a database with content are in screens.test.ts.

import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BUILD, type Running, startServer } from "./lib/server.ts";

describe("the stack", () => {
  let server: Running | undefined;
  let origin: string;
  let data: string;

  beforeAll(async () => {
    data = mkdtempSync(join(tmpdir(), "philo-stack-"));
    server = await startServer(join(data, "db"));
    origin = server.origin;
  });

  afterAll(async () => {
    await server?.stop();
    if (data) rmSync(data, { recursive: true, force: true, maxRetries: 5 });
  });

  it("AC-003-09 runs the gates on a build of their own, beside the one of the platform", () => {
    expect(existsSync(join(BUILD, "server/index.mjs"))).toBe(true);
    // `pnpm gates` names the directory. A test that is run by hand uses the build of `pnpm build`.
    if (process.env.PHILO_OUTPUT !== undefined) expect(basename(BUILD)).not.toBe(".output");
  });

  it("AC-003-10 ends on one stop signal after it has read the database", async () => {
    const own = await startServer(join(data, "stop"));
    expect((await fetch(`${own.origin}/api/health`)).status).toBe(200);
    const ended = await Promise.race([
      own.stop().then(() => true),
      new Promise((late) => setTimeout(() => late(false), 5_000)),
    ]);
    if (!ended) own.kill();
    expect(ended).toBe(true);
  });

  it("AC-003-05 answers /api/health on the port of the web server", async () => {
    const response = await fetch(`${origin}/api/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "ok", store: { engine: "PostgreSQL" } });
  });

  it("AC-003-05 answers an unknown API path with the JSON 404 of the API", async () => {
    const response = await fetch(`${origin}/api/no-such-route`);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_found" });
  });

  it("AC-003-06 redirects / to the canonical language", async () => {
    const response = await fetch(`${origin}/`, { redirect: "manual" });
    expect(response.status).toBeGreaterThanOrEqual(301);
    expect(response.status).toBeLessThanOrEqual(308);
    expect(new URL(response.headers.get("location") ?? "", origin).pathname).toBe("/en");
  });

  it.each(["en", "es", "fr"])("AC-003-06 answers /%s as HTML in that language", async (language) => {
    const response = await fetch(`${origin}/${language}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(await response.text()).toContain(`<html lang="${language}"`);
  });

  it("AC-003-06 answers another first segment with a 404", async () => {
    expect((await fetch(`${origin}/de`)).status).toBe(404);
  });

  it("AC-003-07 shows on the home page what the API reports", async () => {
    const health = (await (await fetch(`${origin}/api/health`)).json()) as {
      version: string;
      store: { engine: string; version: string };
    };
    const html = await (await fetch(`${origin}/es`)).text();
    const status = /<dl[^>]*data-testid="status"[^>]*>(.*?)<\/dl>/s.exec(html)?.[1] ?? "";
    const text = status.replace(/<!--.*?-->/gs, "").replace(/<[^>]+>/g, " ");
    expect(text).toContain("Versión");
    expect(text).toContain(health.version);
    expect(text).toMatch(new RegExp(`${health.store.engine}\\s+${health.store.version.replace(".", "\\.")}`));
  });
});
