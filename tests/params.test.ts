import { describe, expect, it } from "vitest";
import { buildPairRateUrl, buildRatesUrl } from "../src/upstream.js";

describe("URL construction", () => {
  it("includes date on pair rate", () => {
    const url = buildPairRateUrl("EUR", "USD", "2024-06-01");
    expect(url).toContain("date=2024-06-01");
    expect(url).toContain("expand=providers");
  });

  it("passes group for time series", () => {
    const url = buildRatesUrl({
      base: "EUR",
      quotes: ["USD"],
      from: "2026-01-01",
      to: "2026-01-31",
      group: "week",
    });
    expect(url).toContain("group=week");
  });
});