/**
 * Regenerates src/providers/openmoji-index.json — the searchable part of
 * the OpenMoji release pinned in src/providers/openmoji-core.ts.
 *
 *   bun run build:openmoji
 *
 * To move to a new release: change OPENMOJI_VERSION, run this, commit both.
 * Skin-tone variants are left out: they repeat their base emoji's words.
 */
import { OPENMOJI_CDN, type OpenMojiRow } from "../src/providers/openmoji-core.js";

interface Source {
  hexcode: string;
  annotation: string;
  tags: string;
  openmoji_tags: string;
  group: string;
  skintone: string;
}

const res = await fetch(`${OPENMOJI_CDN}/data/openmoji.json`);
if (!res.ok) throw new Error(`OpenMoji data download failed: HTTP ${res.status}`);
const source = (await res.json()) as Source[];

const rows: OpenMojiRow[] = source
  .filter((e) => !e.skintone)
  .map((e) => {
    const tags = `${e.tags},${e.openmoji_tags}`.split(",").map((t) => t.trim()).filter(Boolean);
    return [e.hexcode, e.annotation, [...new Set(tags)].join(","), e.group];
  });

const out = new URL("../src/providers/openmoji-index.json", import.meta.url);
await Bun.write(out, `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`);
console.log(`${rows.length} emoji written`);
