import { describe, expect, it } from "vitest";
import { convertWithRate, roundHalfEven } from "../src/math.js";

describe("roundHalfEven", () => {
  it("rounds half to even at 4dp", () => {
    expect(roundHalfEven(1.23445, 4)).toBe(1.2344);
    expect(roundHalfEven(1.23455, 4)).toBe(1.2346);
    expect(roundHalfEven(2.5, 0)).toBe(2);
    expect(roundHalfEven(3.5, 0)).toBe(4);
  });

  it("handles tiny and large amounts", () => {
    expect(convertWithRate(1e-9, 1.5)).toBe(0);
    expect(convertWithRate(1e12, 1)).toBe(1e12);
  });
});

describe("convertWithRate", () => {
  it("multiplies and rounds", () => {
    expect(convertWithRate(100, 1.0969)).toBe(109.69);
  });
});