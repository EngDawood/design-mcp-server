import { describe, test, expect } from "bun:test";
import { OpenMojiProvider } from "../src/providers/openmoji.js";

const titles = async (query: string, limit = 10) =>
  (await new OpenMojiProvider().search({ query, limit })).assets.map((a) => a.title);

describe("OpenMojiProvider.search", () => {
  test("finds the rocket first, ahead of emoji that merely mention rockets", async () => {
    const result = await new OpenMojiProvider().search({ query: "rocket", limit: 3 });
    expect(result.assets[0]).toMatchObject({
      id: "openmoji:1F680",
      type: "emoji",
      title: "rocket",
      url: "https://cdn.jsdelivr.net/npm/openmoji@17.0.0/color/svg/1F680.svg",
      format: "svg",
      license: "cc-by-sa",
      source: "OpenMoji",
    });
    // The astronaut is tagged "rocket" too.
    expect(result.total).toBeGreaterThan(1);
  });

  test("every word must match, across name and tags", async () => {
    expect(await titles("happy face", 50)).toContain("grinning face");
    expect(await titles("rocket broccoli")).toEqual([]);
  });

  test("a name match outranks a tag match", async () => {
    expect((await titles("fire"))[0]).toBe("fire");
    expect((await titles("cat"))[0]).toBe("cat");
  });

  test("words match from their start, never from the middle", async () => {
    expect(await titles("rock", 50)).toContain("rocket");
    expect(await titles("ocket", 50)).toEqual([]);
  });

  test("ignores case and punctuation", async () => {
    expect((await titles("Thumbs-Up!"))[0]).toBe("thumbs up");
  });

  test("offset pages through one stable ranking", async () => {
    const provider = new OpenMojiProvider();
    const all = await provider.search({ query: "heart", limit: 6 });
    const second = await provider.search({ query: "heart", limit: 3, offset: 3 });
    expect(second.assets).toHaveLength(3);
    expect(second.assets).toEqual(all.assets.slice(3));
    expect(second.total).toBe(all.total);
  });

  test("a query with no words matches nothing", async () => {
    expect(await titles("?!")).toEqual([]);
  });
});

describe("OpenMojiProvider.getById", () => {
  test("resolves an id from search", async () => {
    const asset = await new OpenMojiProvider().getById("openmoji:1F680");
    expect(asset?.title).toBe("rocket");
  });

  test("hex codes are case-insensitive", async () => {
    expect((await new OpenMojiProvider().getById("openmoji:1f680"))?.id).toBe("openmoji:1F680");
  });

  test("an unknown id is null", async () => {
    expect(await new OpenMojiProvider().getById("openmoji:FFFFFF")).toBeNull();
  });
});
