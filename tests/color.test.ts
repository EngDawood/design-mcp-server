import { describe, test, expect } from "bun:test";
import { colorFamily } from "../src/utils/color.js";

describe("colorFamily", () => {
  // Hexes and their names as a person would call them (CSS / Material / Flat UI).
  test.each([
    ["#3498db", "blue"],
    ["3498DB", "blue"],
    ["#000080", "blue"],
    ["#e74c3c", "red"],
    ["#f00", "red"],
    ["#ffa500", "orange"],
    ["#f1c40f", "yellow"],
    ["#2ecc71", "green"],
    ["#008080", "teal"],
    ["#40e0d0", "teal"],
    ["#9b59b6", "purple"],
    ["#ffc0cb", "pink"],
    ["#ff69b4", "pink"],
    ["#8b4513", "brown"],
    ["#ffffff", "white"],
    ["#111111", "black"],
    ["#808080", "gray"],
    ["Blue", "blue"],
    ["grey", "gray"],
  ])("%s is %s", (input, family) => {
    expect(colorFamily(input)).toBe(family as ReturnType<typeof colorFamily>);
  });

  test.each(["banana", "#12", "#12345g", ""])("%p is not a color", (input) => {
    expect(colorFamily(input)).toBeNull();
  });
});
