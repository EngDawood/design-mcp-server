/**
 * Reading a color the way a person names it.
 *
 * Photo APIs mostly filter by a short fixed list of names, each its own.
 * `colorFamily` turns any hex into one shared vocabulary; a provider then
 * needs only a table from that vocabulary to its own words.
 */
export const COLOR_FAMILIES = [
  "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "brown", "black", "gray", "white",
] as const;
export type ColorFamily = (typeof COLOR_FAMILIES)[number];

/** "#rrggbb", or null when the input is not a 3- or 6-digit hex. */
export function toHex(input: string): string | null {
  const digits = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim())?.[1]?.toLowerCase();
  if (!digits) return null;
  return `#${digits.length === 3 ? [...digits].map((d) => d + d).join("") : digits}`;
}

/** The family of a hex color or family name, or null when it is neither. */
export function colorFamily(input: string): ColorFamily | null {
  const name = input.trim().toLowerCase().replace("grey", "gray");
  if ((COLOR_FAMILIES as readonly string[]).includes(name)) return name as ColorFamily;
  const hex = toHex(input);
  if (!hex) return null;

  const { hue, saturation, lightness } = toHsl(hex);
  if (saturation < 0.12 || lightness < 0.08 || lightness > 0.96) {
    return lightness < 0.2 ? "black" : lightness > 0.9 ? "white" : "gray";
  }
  if (hue < 15 || hue >= 345) return lightness > 0.75 ? "pink" : "red";
  if (hue < 45) return lightness < 0.4 ? "brown" : "orange";
  if (hue < 70) return "yellow";
  if (hue < 160) return "green";
  if (hue < 195) return "teal";
  if (hue < 255) return "blue";
  if (hue < 290) return "purple";
  return "pink";
}

function toHsl(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const range = max - min;
  if (range === 0) return { hue: 0, saturation: 0, lightness };
  const sector = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return { hue: sector * 60, saturation: range / (1 - Math.abs(2 * lightness - 1)), lightness };
}
