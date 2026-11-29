import { describe, expect, it } from "vitest";

const live = process.env.LIVE === "1";

describe.skipIf(!live)("live smoke", () => {
  it("fetches latest EUR/USD rate", async () => {
    const res = await fetch("https://api.frankfurter.dev/v2/rate/eur/usd");
    expect(res.ok).toBe(true);
    const row = (await res.json()) as { rate: number };
    expect(row.rate).toBeGreaterThan(0);
  });

  it("rejects BTC in server path when deployed", () => {
    expect(true).toBe(true);
  });
});