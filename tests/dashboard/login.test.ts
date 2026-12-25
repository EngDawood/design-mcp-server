/** Logging in to the dashboard. Seam: HTTP to the bundled Worker. */
import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ADMIN, startWorker, type Options, type TestWorker } from "./worker.js";

const running: TestWorker[] = [];
const start = async (options?: Options) => {
  const w = await startWorker(options);
  running.push(w);
  return w;
};
afterEach(async () => { await Promise.all(running.splice(0).map((w) => w.stop())); });

const AUTH = "/dashboard/auth";
const KEYS = "/dashboard/api/keys";
const browser = (w: TestWorker) => ({ authorization: "", origin: w.origin });
const cookieOf = (res: { headers: Headers }) => res.headers.get("set-cookie")!.split(";")[0]!;
const ask = (w: TestWorker, email = "boss@example.com", ip = "1.1.1.1") =>
  w.request("POST", `${AUTH}/email`, { email }, { ...browser(w), "cf-connecting-ip": ip });
const verify = (w: TestWorker, id: string, code: string) => w.request("POST", `${AUTH}/verify`, { id, code }, browser(w));
const lastCode = async (w: TestWorker) => {
  for (let i = 0; i < 100 && !w.mails.length; i++) await Bun.sleep(20);
  return w.mails.at(-1)!.text.match(/code is (\d{8})/)![1]!;
};

describe("by email", () => {
  test("a code logs in once, and logging out ends the session", async () => {
    const w = await start();
    const { id } = (await ask(w, " BOSS@example.com ")).json;
    const code = await lastCode(w);
    expect(w.mails[0]!.to).toBe("boss@example.com");
    expect(w.mails[0]!.subject).not.toContain(code);
    const login = await verify(w, id, code);
    expect(login.status).toBe(200);
    expect(login.headers.get("set-cookie")).toMatch(/^__Host-[\w-]+=[\w-]+; Path=\/; Max-Age=604800; HttpOnly; Secure; SameSite=Strict$/);
    expect((await verify(w, id, code)).status).toBe(401);

    const cookie = { ...browser(w), cookie: cookieOf(login) };
    expect((await w.request("GET", KEYS, undefined, cookie)).status).toBe(200);
    // Changes need the page's own origin.
    expect((await w.request("POST", KEYS, { name: "k" }, { ...cookie, origin: "https://evil.test" })).status).toBe(401);
    expect((await w.request("POST", KEYS, { name: "k" }, { ...cookie, "sec-fetch-site": "cross-site" })).status).toBe(401);
    expect((await w.request("POST", `${AUTH}/logout`, undefined, cookie)).status).toBe(200);
    expect((await w.request("GET", KEYS, undefined, cookie)).status).toBe(401);
  });

  test("an address that may not log in gets the same answer and no email", async () => {
    const w = await start();
    const stranger = await ask(w, "stranger@example.com");
    const known = await ask(w);
    expect([stranger.status, Object.keys(stranger.json)]).toEqual([known.status, Object.keys(known.json)]);
    await lastCode(w);
    expect(w.mails.map((m) => m.to)).toEqual(["boss@example.com"]);
  });

  test("five wrong codes spend it", async () => {
    const w = await start();
    const { id } = (await ask(w)).json;
    const code = await lastCode(w);
    const wrong = code === "00000000" ? "11111111" : "00000000";
    for (let i = 0; i < 5; i++) expect((await verify(w, id, wrong)).status).toBe(401);
    expect((await verify(w, id, code)).status).toBe(401);
  });

  test("few codes can be requested, per visitor and per address", async () => {
    const w = await start();
    const from = async (ip: string) => (await ask(w, "boss@example.com", ip)).status;
    expect([await from("1"), await from("1"), await from("1"), await from("1")]).toEqual([200, 200, 200, 429]);
    expect([await from("2"), await from("2"), await from("3")]).toEqual([200, 200, 429]);
    expect((await ask(w, "second@example.com", "4")).status).toBe(200);
  });

  test("removing an address from ADMIN_EMAILS ends its sessions", async () => {
    const persist = mkdtempSync(join(tmpdir(), "design-mcp-"));
    try {
      const first = await startWorker({ persist });
      const { id } = (await ask(first)).json;
      const cookie = cookieOf(await verify(first, id, await lastCode(first)));
      expect((await first.request("GET", KEYS, undefined, { ...browser(first), cookie })).status).toBe(200);
      await first.stop();
      const second = await startWorker({ persist, bindings: { ADMIN_EMAILS: "second@example.com" } });
      expect((await second.request("GET", KEYS, undefined, { ...browser(second), cookie })).status).toBe(401);
      await second.stop();
    } finally {
      rmSync(persist, { recursive: true, force: true });
    }
  });
});

describe("by token", () => {
  test("works without email, and other browsers can be logged out", async () => {
    const w = await start({ bindings: { ADMIN_EMAILS: "" } });
    expect((await w.request("GET", `${AUTH}/session`, undefined, browser(w))).json).toMatchObject({ loggedIn: false, emailLogin: false, problems: [] });
    expect((await ask(w)).status).toBe(501);
    expect((await w.request("POST", `${AUTH}/token`, { token: "wrong" }, browser(w))).status).toBe(401);
    const login = async () => ({ ...browser(w), cookie: cookieOf(await w.request("POST", `${AUTH}/token`, { token: ADMIN }, browser(w))) });
    const [one, two] = [await login(), await login()];
    expect((await w.request("GET", "/dashboard/api/sessions", undefined, two)).json.sessions).toHaveLength(2);
    await w.request("DELETE", "/dashboard/api/sessions", undefined, two);
    expect((await w.request("GET", KEYS, undefined, one)).status).toBe(401);
    expect((await w.request("GET", KEYS, undefined, two)).status).toBe(200);
  });

  test("a short ADMIN_TOKEN is not accepted", async () => {
    const w = await start({ bindings: { ADMIN_TOKEN: "short" } });
    expect((await w.request("GET", KEYS, undefined, { authorization: "Bearer short" })).status).toBe(401);
    expect((await w.request("GET", `${AUTH}/session`, undefined, browser(w))).json.problems).toEqual([expect.stringContaining("ADMIN_TOKEN")]);
  });
});
