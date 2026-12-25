import { describe, test, expect } from "bun:test";
import { createProviders } from "../src/providers/registry.js";
import { loadConfig } from "../src/config.js";

describe("createProviders — the registry", () => {
  test("assembles all eleven providers with unique names", () => {
    const providers = createProviders(loadConfig({}));
    const names = providers.map((p) => p.name);
    expect(names).toEqual([
      "iconify",
      "svgrepo",
      "openmoji",
      "wikimedia",
      "storyset",
      "flaticon",
      "flaticon-web",
      "pexels",
      "unsplash",
      "pixabay",
      "logo-dev",
    ]);
    expect(new Set(names).size).toBe(names.length);
  });

  test("keyless providers are available; keyed ones wait for config", () => {
    const byName = new Map(createProviders(loadConfig({})).map((p) => [p.name, p.available]));
    for (const name of ["iconify", "openmoji", "wikimedia", "storyset"]) {
      expect(byName.get(name)).toBe(true);
    }
    for (const name of ["flaticon", "pexels", "unsplash", "pixabay", "logo-dev"]) {
      expect(byName.get(name)).toBe(false);
    }
  });

  const available = (env: Record<string, string>) =>
    createProviders(loadConfig(env)).filter((p) => p.available).map((p) => p.name);

  test("experimental providers are off until EXPERIMENTAL_PROVIDERS names them", () => {
    const off = available({});
    expect(off).not.toContain("svgrepo");
    expect(off).not.toContain("flaticon-web");
    expect(available({ EXPERIMENTAL_PROVIDERS: "svgrepo" })).toEqual(["iconify", "svgrepo", "openmoji", "wikimedia", "storyset"]);
    expect(available({ EXPERIMENTAL_PROVIDERS: " Flaticon-Web, svgrepo," })).toEqual(
      expect.arrayContaining(["svgrepo", "flaticon-web"]),
    );
  });

  test("EXPERIMENTAL_PROVIDERS turns on nothing else", () => {
    expect(available({ EXPERIMENTAL_PROVIDERS: "pexels,flaticon,nope" })).toEqual(available({}));
    expect(available({ EXPERIMENTAL_PROVIDERS: "" })).toEqual(available({}));
  });

  test.each(["svgrepo", "flaticon-web"])("%s's note says how to turn it on", (name) => {
    const provider = createProviders(loadConfig({})).find((p) => p.name === name)!;
    expect(provider.note).toContain(`Off by default: add "${name}" to EXPERIMENTAL_PROVIDERS`);
  });

  test("svgrepo carries its experimental note", () => {
    const svgrepo = createProviders(loadConfig({})).find((p) => p.name === "svgrepo");
    expect(svgrepo!.note).toContain("Experimental");
    expect(svgrepo!.note).toContain("no official API");
  });

  test("flaticon-web carries its experimental note", () => {
    const web = createProviders(loadConfig({})).find((p) => p.name === "flaticon-web");
    expect(web!.note).toContain("Experimental");
    expect(web!.note).toContain("no API key");
  });
});
