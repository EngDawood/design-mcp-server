/**
 * Turning a described need into a search plan.
 *
 * The sources match keywords, not sentences: "modern minimalist icon for a
 * settings menu in blue" finds nothing anywhere, "settings menu" does.
 * `planSuggestion` hides the whole reading of a description — which asset
 * types it asks for, and which wordings to try, fullest first.
 */
import type { AssetType } from "../types.js";

export interface SuggestionPlan {
  /** Types the description asks for; empty when it names none. */
  types: AssetType[];
  /** Distinct wordings to try in order until one matches. Never empty. */
  queries: string[];
}

/** Bounds the work per provider: Workers cap subrequests per request. */
const MAX_QUERIES = 4;

const list = (words: string) => new Set(words.split(/\s+/).filter(Boolean));

/** Words that name an asset type and say nothing about its subject. */
const TYPE_NOUNS: [AssetType[], Set<string>][] = [
  [["icon"], list("icon icons glyph glyphs symbol symbols ui")],
  [["logo"], list("logo logos logotype")],
  [["emoji"], list("emoji emojis emoticon emoticons")],
  [["stock-photo"], list("photo photos photograph photographs photography picture pictures image images")],
  [["vector", "illustration"], list("vector vectors illustration illustrations drawing drawings clipart artwork")],
];

/** Words that hint at a type but are also part of the subject. */
const TYPE_HINTS: [AssetType[], Set<string>][] = [
  [["icon"], list("menu button navigation")],
  [["logo"], list("brand")],
  [["emoji"], list("smiley")],
  [["stock-photo"], list("background wallpaper realistic headshot")],
  [["vector", "illustration"], list("art")],
];

const STOPWORDS = list(`
  a an the this that these those it its is are be as i we me my our you your
  of to in on at by for from with without and or but which who where when
  need needs want wants looking find get give show showing make build create
  use used using please some any something
`);

/** Style and colour words: tried first, dropped when they match nothing. */
const MODIFIERS = list(`
  modern minimalist minimal simple clean flat cute friendly professional
  beautiful nice elegant sleek stylish colorful colourful detailed rounded
  outlined filled style styled
  black white gray grey red orange yellow green teal blue purple pink brown
`);

function typesIn(words: string[], table: [AssetType[], Set<string>][]): AssetType[] {
  return table.filter(([, set]) => words.some((w) => set.has(w.toLowerCase()))).flatMap(([types]) => types);
}

export function planSuggestion(description: string): SuggestionPlan {
  const words = description.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’.-]*/gu)?.map((w) => w.replace(/['’.-]+$/, "")) ?? [];
  const types = [...new Set([...typesIn(words, TYPE_NOUNS), ...typesIn(words, TYPE_HINTS)])];

  const without = (from: string[], ...sets: Set<string>[]) =>
    from.filter((w) => !sets.some((set) => set.has(w.toLowerCase())));
  const subject = without(
    words,
    STOPWORDS,
    ...TYPE_NOUNS.map(([, set]) => set),
    // "Stripe company logo" is about Stripe; "company office photo" is about a company.
    ...(types.includes("logo") ? [list("company corporate brand")] : []),
  );
  const core = without(subject, MODIFIERS);

  const queries = [subject.join(" "), core.join(" "), ...core].filter(Boolean);
  if (queries.length === 0) queries.push(description.trim());
  return { types, queries: [...new Set(queries)].slice(0, MAX_QUERIES) };
}
