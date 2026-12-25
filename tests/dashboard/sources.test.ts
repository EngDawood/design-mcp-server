/** The Sources page: what each provider needs, and whether it answers. Seam: HTTP to the bundled Worker. */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { startWorker, type TestWorker } from "./worker.js";

let w: TestWorker;
beforeEach(async () => { w = await startWorker({ bindings: { PEXELS_API_KEY: "pexels-secret-value" } }); });
afterEach(() => w.stop());

const SOURCES = "/dashboard/api/sources";

test("lists every source with what turns it on, never a key", async () => {
  const res = await w.request("GET", SOURCES);
  const byName = Object.fromEntries(res.json.sources.map((s: { name: string }) => [s.name, s]));
  expect(Object.keys(byName)).toHaveLength(11);
  expect(byName.iconify).toMatchObject({ available: true, needs: null });
  expect(byName.pexels).toMatchObject({ available: true, needs: "PEXELS_API_KEY" });
  expect(byName.unsplash).toMatchObject({ available: false, needs: "UNSPLASH_ACCESS_KEY", keyUrl: "https://unsplash.com/developers" });
  expect(byName.svgrepo).toMatchObject({ available: false, needs: "EXPERIMENTAL_PROVIDERS" });
  expect(res.text).not.toContain("pexels-secret-value");
});

test("a test asks the source itself: working, failing, or not set up", async () => {
  const ask = async (name: string) => (await w.request("POST", `${SOURCES}/${name}/test`)).json;
  expect(await ask("iconify")).toMatchObject({ ok: true, found: 1, ms: expect.any(Number) });
  expect(await ask("pexels")).toMatchObject({ ok: false, error: expect.stringContaining("503") });
  expect((await w.request("POST", `${SOURCES}/unsplash/test`)).status).toBe(409);
  expect((await w.request("POST", `${SOURCES}/nope/test`)).status).toBe(404);
});

test("a test is not answered from the cache", async () => {
  await w.request("POST", `${SOURCES}/iconify/test`);
  w.state.upstream = () => ({ status: 500, body: "broken" });
  expect((await w.request("POST", `${SOURCES}/iconify/test`)).json.ok).toBe(false);
});

test("sources need a login", async () => {
  expect((await w.request("GET", SOURCES, undefined, { authorization: "" })).status).toBe(401);
});
