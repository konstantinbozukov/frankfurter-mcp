import { describe, expect, it } from "vitest";
import {
  parseIsoDate,
  parseQuotesList,
  validateAmount,
  validateDateRange,
  validateHistoricalDate,
} from "../src/validation.js";

describe("validation", () => {
  it("rejects malformed and future dates", () => {
    expect(parseIsoDate("2026-13-01").ok).toBe(false);
    expect(validateHistoricalDate("2099-01-01", "2026-11-28").ok).toBe(false);
    expect(validateHistoricalDate("1998-12-31", "2026-11-28").ok).toBe(false);
  });

  it("caps quote list length", () => {
    const codes = Array.from({ length: 21 }, (_, i) => `C${i}`);
    expect(parseQuotesList(codes).ok).toBe(false);
  });

  it("rejects invalid amounts", () => {
    expect(validateAmount(0).ok).toBe(false);
    expect(validateAmount(1e12 + 1).ok).toBe(false);
  });

  it("caps series range to 366 days", () => {
    const res = validateDateRange("2025-01-01", "2026-12-31");
    expect(res.ok).toBe(false);
    const ok = validateDateRange("2026-01-01", "2026-12-31");
    expect(ok.ok).toBe(true);
  });
});