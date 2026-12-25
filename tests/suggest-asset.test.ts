import { describe, test, expect } from "bun:test";
import { registerSuggestTool } from "../src/tools/suggest-asset.js";
import type { Provider } from "../src/types.js";
import { asset, call, connectTools, failingProvider, stubProvider } from "./helpers.js";

const connect = (providers: Provider[]) =>
  connectTools((server) => registerSuggestTool(server, providers));

/** Matches only the exact queries it is given, like a strict keyword API. */
const matching = (name: string, ...known: string[]) =>
  stubProvider(name, ({ query }) => (known.includes(query) ? [asset(`${name}:hit`)] : []));

const allProviders = () =>
  ["iconify", "svgrepo", "openmoji", "wikimedia", "storyset", "pexels", "logo-dev"].map((n) => matching(n));

const searched = (providers: { name: string; queries: string[] }[]) =>
  providers.filter((p) => p.queries.length > 0).map((p) => p.name);

describe("suggest_asset: from sentence to query", () => {
  test.each([
    ["modern minimalist icon for a settings menu in blue", "iconify", "settings menu"],
    ["cute cat emoji", "openmoji", "cat"],
    ["a friendly illustration of a team working", "storyset", "team"],
    ["Stripe company logo", "logo-dev", "Stripe"],
    ["build a start button", "iconify", "start"],
    ["أيقونة منزل", "iconify", "منزل"],
  ])("%p reaches %s as %p", async (description, provider, query) => {
    const stub = matching(provider, query);
    const { text } = await call(await connect([stub]), "suggest_asset", { description });
    expect(text).toContain(`${provider}:hit`);
  });

  test("the fullest wording is tried first, and searching stops at the first match", async () => {
    const stub = stubProvider("iconify", () => [asset("iconify:hit")]);
    await call(await connect([stub]), "suggest_asset", { description: "an icon of a red panda" });
    expect(stub.queries).toEqual(["red panda"]);
  });

  test("a hint that is part of the subject stays in the query", async () => {
    const stub = stubProvider("iconify", () => [asset("iconify:hit")]);
    await call(await connect([stub]), "suggest_asset", { description: "art supplies icon" });
    expect(stub.queries).toEqual(["art supplies"]);
  });

  test("a hopeless description costs at most four searches per provider", async () => {
    const stub = matching("iconify");
    await call(await connect([stub]), "suggest_asset", {
      description: "icon of modern quantum flux capacitor schematic overview dashboard",
    });
    expect(stub.queries.length).toBeLessThanOrEqual(4);
    expect(new Set(stub.queries).size).toBe(stub.queries.length);
  });

  test("a description made only of type words still searches", async () => {
    const stub = matching("iconify");
    await call(await connect([stub]), "suggest_asset", { description: "icon" });
    expect(stub.queries).toEqual(["icon"]);
  });
});

describe("suggest_asset: choosing providers", () => {
  test("type words match whole words only: 'build' and 'start' are not 'ui' and 'art'", async () => {
    const providers = allProviders();
    await call(await connect(providers), "suggest_asset", { description: "start building emoji" });
    expect(searched(providers)).toEqual(["openmoji"]);
  });

  test("'company' describes a photo here; it does not ask for a logo", async () => {
    const providers = allProviders();
    await call(await connect(providers), "suggest_asset", { description: "company office photo" });
    expect(searched(providers)).toEqual(["pexels"]);
  });

  test("with no type word, every source but logos is searched", async () => {
    const providers = allProviders();
    await call(await connect(providers), "suggest_asset", { description: "teamwork" });
    expect(searched(providers)).toEqual(["iconify", "svgrepo", "openmoji", "wikimedia", "storyset", "pexels"]);
  });

  test("preferred_type wins over the wording", async () => {
    const providers = allProviders();
    await call(await connect(providers), "suggest_asset", {
      description: "photo of a team",
      preferred_type: "illustration",
    });
    expect(searched(providers)).toEqual(["svgrepo", "wikimedia", "storyset"]);
  });

  test("an illustration request does not reach Pixabay, whose search mixes in photos", async () => {
    const providers = [stubProvider("storyset", () => []), stubProvider("pixabay", () => [])];
    await call(await connect(providers), "suggest_asset", { description: "illustration of a team" });
    expect(searched(providers)).toEqual(["storyset"]);
  });

  test("an unknown preferred_type is an error naming the valid ones", async () => {
    const { text, isError } = await call(await connect(allProviders()), "suggest_asset", {
      description: "team",
      preferred_type: "banana",
    });
    expect(isError).toBe(true);
    expect(text).toContain("stock-photo");
  });
});

describe("suggest_asset: honest reporting", () => {
  test("failures are shown even when nothing was found", async () => {
    const client = await connect([matching("wikimedia"), failingProvider("svgrepo", "HTTP 429")]);
    const { text } = await call(client, "suggest_asset", { description: "vector of an arrow" });
    expect(text).toContain('Provider "svgrepo" failed: HTTP 429');
  });

  test("a requested type with no configured provider is named", async () => {
    const pexels = stubProvider("pexels", () => [], { available: false });
    const { text } = await call(await connect([matching("iconify"), pexels]), "suggest_asset", {
      description: "company office photo",
    });
    expect(text).toContain("No stock-photo provider is configured (pexels)");
    expect(text).toContain("list_providers");
  });

  test("the license filter applies before giving up on a wording", async () => {
    const stub = stubProvider("iconify", ({ query }) => [
      asset(`iconify:${query}`, query === "gear" ? "mit" : "cc-by-sa"),
    ]);
    const { text } = await call(await connect([stub]), "suggest_asset", {
      description: "blue gear icon",
      license: "mit",
    });
    expect(text).toContain("iconify:gear");
  });
});
