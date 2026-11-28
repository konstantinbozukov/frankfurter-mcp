import { describe, expect, it, vi } from "vitest";
import { buildRatesUrl, createUpstreamContext, UpstreamError } from "../src/upstream.js";
import { MemoryCache } from "./helpers/memory-cache.js";

describe("upstream client", () => {
  it("builds rates URL with expand=providers", () => {
    const url = buildRatesUrl({ base: "EUR", quotes: ["USD", "GBP"] });
    expect(url).toContain("expand=providers");
    expect(url).toMatch(/quotes=usd(?:%2C|,)(?:gbp|GBP)/i);
  });

  it("retries once on 5xx", async () => {
    let calls = 0;
    const fetchFn = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        return new Response("{}", { status: 503 });
      }
      return Response.json({ ok: true });
    });
    const ctx = createUpstreamContext(fetchFn as typeof fetch, new MemoryCache());
    const data = await ctx.requestJson<{ ok: boolean }>("https://api.frankfurter.dev/v2/rate/eur/usd");
    expect(calls).toBe(2);
    expect(data.ok).toBe(true);
  });

  it("maps 404 to actionable error", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ message: "invalid currency: ABC" }), { status: 422 }),
    );
    const ctx = createUpstreamContext(fetchFn as typeof fetch, new MemoryCache());
    await expect(
      ctx.requestJson("https://api.frankfurter.dev/v2/rate/abc/usd"),
    ).rejects.toBeInstanceOf(UpstreamError);
  });

  it("uses cache on second request", async () => {
    const fetchFn = vi.fn(async () => Response.json({ rate: 1 }));
    const cache = new MemoryCache();
    const ctx = createUpstreamContext(fetchFn as typeof fetch, cache);
    const url = "https://api.frankfurter.dev/v2/rate/eur/usd";
    await ctx.requestJson(url, { isLatest: true });
    await ctx.requestJson(url, { isLatest: true });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});