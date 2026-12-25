/** API keys on /mcp: who gets in, and what is counted. Seam: HTTP to the bundled Worker. */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { ADMIN, startWorker, type TestWorker } from "./worker.js";

let w: TestWorker;
beforeEach(async () => { w = await startWorker(); });
afterEach(() => w.stop());

const KEYS = "/dashboard/api/keys";

describe("calling /mcp", () => {
  test("clients without a key keep working, and are counted", async () => {
    const res = await w.call("search_icons", { query: "home" });
    expect(res.status).toBe(200);
    expect(res.json.result.content[0].text).toContain("iconify:mdi:home");
    expect(await w.usage(1)).toMatchObject({
      tools: [{ id: "search_icons", ok: 1, errors: 0 }],
      keys: [{ id: "anonymous", ok: 1, errors: 0 }],
    });
  });

  test("a token that is not one of ours is ignored, as before", async () => {
    expect((await w.call("list_providers", {}, "somebody-elses-token")).status).toBe(200);
    expect((await w.usage(1)).keys).toEqual([{ id: "anonymous", ok: 1, errors: 0 }]);
  });

  test("a key counts its own calls, failed ones apart", async () => {
    const { id, token } = await w.addKey({ name: "Laptop" });
    await w.call("search_icons", { query: "home" }, token);
    await w.call("search_vectors", { query: "home" }, token); // its only source is down
    await w.call("list_providers");
    expect((await w.usage(3)).keys).toEqual([{ id, ok: 1, errors: 1 }, { id: "anonymous", ok: 1, errors: 0 }]);
    expect((await w.usage(2, `&key=${id}`)).tools).toEqual([
      { id: "search_icons", ok: 1, errors: 0 },
      { id: "search_vectors", ok: 0, errors: 1 },
    ]);
    expect((await w.request("GET", KEYS)).json.keys).toMatchObject([{ name: "Laptop", requests30d: 2, errors30d: 1 }]);
  });

  test("names that are not tools are not counted: anyone could fill the list", async () => {
    await w.call("no_such_tool");
    await w.call("list_providers");
    expect((await w.usage(1)).tools).toEqual([{ id: "list_providers", ok: 1, errors: 0 }]);
  });

  test("every call of a batch is counted", async () => {
    const one = (id: number, name: string, args = {}) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
    const res = await w.request("POST", "/mcp", [one(1, "list_providers"), one(2, "search_vectors", { query: "x" })],
      { authorization: "", accept: "application/json, text/event-stream" });
    expect(res.status).toBe(200);
    expect((await w.usage(2)).tools).toEqual([
      { id: "list_providers", ok: 1, errors: 0 },
      { id: "search_vectors", ok: 0, errors: 1 },
    ]);
  });

  test("the key also works in the URL; the admin token never does", async () => {
    const { id, token } = await w.addKey({ name: "Phone" });
    await w.call("list_providers", {}, undefined, `/mcp?token=${token}`);
    await w.call("list_providers", {}, undefined, `/mcp?token=${ADMIN}`);
    expect((await w.usage(2)).keys.map((k: { id: string }) => k.id).sort()).toEqual([id, "anonymous"].sort());
  });

  test("browsers may send a key from another site", async () => {
    const res = await w.request("OPTIONS", "/mcp", undefined, { origin: "https://client.test" });
    expect(res.headers.get("access-control-allow-headers")).toContain("Authorization");
  });
});

test("REQUIRE_API_KEY closes /mcp to everyone without a working key", async () => {
  const closed = await startWorker({ bindings: { REQUIRE_API_KEY: "true" } });
  try {
    const { token } = await closed.addKey({ name: "k" });
    const status = async (t?: string) => (await closed.call("list_providers", {}, t)).status;
    expect([await status(), await status("somebody-elses-token"), await status(token), await status(ADMIN)]).toEqual([401, 401, 200, 200]);
    // The public pages and the health check stay open.
    expect((await closed.request("GET", "/health", undefined, { authorization: "" })).status).toBe(200);
  } finally {
    await closed.stop();
  }
});

describe("managing keys", () => {
  const status = async (t: string) => (await w.call("list_providers", {}, t)).status;

  test("disable, regenerate, expire, delete: a key that stopped working is refused", async () => {
    const { id, token } = await w.addKey({ name: "k" });
    const path = `${KEYS}/${id}`;
    expect(await status(token)).toBe(200);
    await w.request("PATCH", path, { enabled: false });
    expect(await status(token)).toBe(401);
    await w.request("PATCH", path, { enabled: true });
    const fresh = (await w.request("POST", `${path}/regenerate`)).json.token;
    expect([await status(token), await status(fresh)]).toEqual([401, 200]);

    expect((await w.request("PATCH", path, { expiresAt: "2020-01-01" })).status).toBe(400);
    await w.request("PATCH", path, { expiresAt: new Date(Date.now() + 300).toISOString() });
    await Bun.sleep(350);
    expect(await status(fresh)).toBe(401);
    await w.request("PATCH", path, { expiresAt: null });
    expect(await status(fresh)).toBe(200);

    expect((await w.request("DELETE", path)).status).toBe(200);
    expect(await status(fresh)).toBe(401);
    expect((await w.request("DELETE", path)).status).toBe(404);
  });

  test("lists show a masked key; the whole one comes only when asked for, uncached", async () => {
    const { id, token } = await w.addKey({ name: "k" });
    const list = await w.request("GET", KEYS);
    expect(list.text).not.toContain(token);
    expect(list.headers.get("cache-control")).toBe("no-store");
    const whole = await w.request("GET", `${KEYS}/${id}/token`);
    expect(whole.json.token).toBe(token);
    expect(whole.headers.get("cache-control")).toBe("no-store");
  });

  test("a key needs a name", async () => {
    expect((await w.request("POST", KEYS, {})).status).toBe(400);
    expect((await w.request("POST", KEYS, { name: "x".repeat(61) })).status).toBe(400);
  });

  test("an API key never opens the dashboard", async () => {
    const { token } = await w.addKey({ name: "k" });
    for (const authorization of [`Bearer ${token}`, ""]) {
      expect((await w.request("GET", KEYS, undefined, { authorization })).status).toBe(401);
    }
  });

  test("other sites get no access to the dashboard's data", async () => {
    for (const method of ["GET", "OPTIONS"]) {
      const res = await w.request(method, KEYS, undefined, { origin: "https://evil.test" });
      expect(res.headers.get("access-control-allow-origin")).toBeNull();
    }
  });
});

test("nothing is stored without ENCRYPTION_KEY", async () => {
  const bare = await startWorker({ bindings: { ENCRYPTION_KEY: "" } });
  try {
    expect((await bare.request("POST", KEYS, { name: "a" })).status).toBe(503);
    expect((await bare.call("list_providers")).status).toBe(200);
  } finally {
    await bare.stop();
  }
});
