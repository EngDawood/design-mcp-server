import { describe, test, expect } from "bun:test";
import { IconifyProvider } from "../src/providers/iconify.js";
import type { LicenseType } from "../src/types.js";
import { fakeFetch } from "./helpers.js";

/** Trimmed from real api.iconify.design responses. */
const MDI = {
  name: "Material Design Icons",
  total: 7447,
  license: {
    title: "Apache 2.0",
    spdx: "Apache-2.0",
    url: "https://github.com/Templarian/MaterialDesign/blob/master/LICENSE",
  },
};

describe("IconifyProvider.search: licenses", () => {
  test.each([
    ["Apache-2.0", "free-for-commercial"],
    ["ISC", "free-for-commercial"],
    ["BSD-3-Clause", "free-for-commercial"],
    ["MPL-2.0", "free-for-commercial"],
    ["OFL-1.1", "free-for-commercial"],
    ["GPL-3.0-or-later", "free-for-commercial"],
    ["Unlicense", "cc0"],
    ["CC0-1.0", "cc0"],
    ["MIT", "mit"],
    ["CC-BY-4.0", "cc-by"],
    ["CC-BY-SA-4.0", "cc-by-sa"],
    ["CC-BY-NC-SA-4.0", "cc-by-nc"],
    ["Made-Up-1.0", "unknown"],
  ] as [string, LicenseType][])("%s is %s", async (spdx, expected) => {
    const { fetchFn } = fakeFetch(() => ({
      icons: ["set:home"],
      total: 1,
      collections: { set: { name: "Set", total: 1, license: { title: spdx, spdx } } },
    }));
    const { assets } = await new IconifyProvider({ fetchFn }).search({ query: `license ${spdx}` });
    expect(assets[0]?.license).toBe(expected);
  });

  test("the exact license name stays readable, since the enum is coarser", async () => {
    const { fetchFn } = fakeFetch(() => ({ icons: ["mdi:home"], total: 1, collections: { mdi: MDI } }));
    const { assets } = await new IconifyProvider({ fetchFn }).search({ query: "exact license" });
    expect(assets[0]?.description).toBe("Material Design Icons icon set (Apache 2.0)");
  });
});

describe("IconifyProvider.getById", () => {
  const api = () =>
    fakeFetch((url) => {
      if (url.pathname === "/collections") {
        return url.searchParams.get("prefixes") === "mdi" ? { mdi: MDI } : {};
      }
      if (url.pathname !== "/mdi.json") return new Response("404", { status: 404 });
      const name = url.searchParams.get("icons")!;
      if (name === "home") return { prefix: "mdi", icons: { home: { body: "<path/>" } }, aliases: {} };
      if (name === "house") return { prefix: "mdi", icons: { home: {} }, aliases: { house: { parent: "home" } } };
      return { prefix: "mdi", icons: {}, aliases: {}, not_found: [name] };
    });

  test("resolves an icon with its set's license", async () => {
    const asset = await new IconifyProvider(api()).getById("iconify:mdi:home");
    expect(asset).toMatchObject({
      id: "iconify:mdi:home",
      title: "mdi:home",
      url: "https://api.iconify.design/mdi/home.svg",
      license: "free-for-commercial",
      licenseUrl: MDI.license.url,
      sourceUrl: "https://icon-sets.iconify.design/mdi/",
    });
  });

  test("an alias is a real icon", async () => {
    expect((await new IconifyProvider(api()).getById("iconify:mdi:house"))?.title).toBe("mdi:house");
  });

  test.each(["iconify:mdi:no-such-icon", "iconify:no-such-set:home", "iconify:mdi", "iconify:mdi:a,b", "iconify:../x:home"])(
    "%s does not exist",
    async (id) => {
      expect(await new IconifyProvider(api()).getById(id)).toBeNull();
    },
  );

  test("an API failure is an error, not a missing icon", async () => {
    const { fetchFn } = fakeFetch(() => new Response("", { status: 503 }));
    await expect(new IconifyProvider({ fetchFn }).getById("iconify:mdi:home")).rejects.toThrow("503");
  });
});
