// Spec 003: one process, one port, Node only. These tests start the built web server
// (apps/web/.output) on a free port with an empty data directory and talk to it over HTTP.

import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const SERVER = resolve(import.meta.dirname, "../apps/web/.output/server/index.mjs");

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once("error", fail);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() =>
        typeof address === "object" && address ? done(address.port) : fail(new Error("no port")),
      );
    });
  });
}

describe("the stack", () => {
  let server: ChildProcess;
  let origin: string;
  let data: string;
  let log = "";

  beforeAll(async () => {
    if (!existsSync(SERVER)) throw new Error(`No build at ${SERVER}. Run "pnpm build" first.`);
    const port = await freePort();
    origin = `http://127.0.0.1:${port}`;
    data = mkdtempSync(join(tmpdir(), "philo-stack-"));
    server = spawn(process.execPath, [SERVER], {
      env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", PHILO_DATA: join(data, "db") },
      stdio: ["ignore", "pipe", "pipe"],
    });
    server.stdout?.on("data", (chunk) => {
      log += chunk;
    });
    server.stderr?.on("data", (chunk) => {
      log += chunk;
    });
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      if (server.exitCode !== null) throw new Error(`The server stopped at once:\n${log}`);
      const up = await fetch(`${origin}/api/health`).then(
        (response) => response.ok,
        () => false,
      );
      if (up) return;
      await new Promise((wait) => setTimeout(wait, 100));
    }
    throw new Error(`The server did not answer in 30 s:\n${log}`);
  });

  afterAll(async () => {
    if (server && server.exitCode === null) {
      const closed = new Promise((done) => server.once("exit", done));
      server.kill();
      await closed;
    }
    if (data) rmSync(data, { recursive: true, force: true, maxRetries: 5 });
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
