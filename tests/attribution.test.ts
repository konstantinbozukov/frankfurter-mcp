import { describe, expect, it } from "vitest";
import { buildAttribution, withAttribution } from "../src/attribution.js";
import { latestEurUsdRow } from "./helpers/fixtures.js";

describe("attribution", () => {
  it("includes source, as_of, and notes", () => {
    const row = latestEurUsdRow();
    const wrapped = withAttribution({ rate: row.rate }, row);
    expect(wrapped.source).toContain("ECB");
    expect(wrapped.as_of).toBe("2026-11-28");
    expect(wrapped.notes).toContain("Reference rates");
    expect(wrapped.notes).toContain("ECB statistics");
  });

  it("deduplicates provider keys", () => {
    const fields = buildAttribution([
      latestEurUsdRow(),
      { ...latestEurUsdRow(), quote: "GBP" },
    ]);
    expect(fields.source).toEqual(["ECB"]);
  });
});