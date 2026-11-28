import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index.js";
import { resetRateLimitsForTests } from "../src/index.js";
import { installMemoryCaches, resetMemoryCache } from "./helpers/memory-cache.js";
import { createFrankfurterMockFetch } from "./helpers/mock-fetch.js";

const env = { RATE_LIMIT_PER_MINUTE: "1000" };

async function rpc(
  method: string,
  params?: unknown,
  id?: number,
): Promise<unknown> {
  const body =
    id === undefined
      ? { jsonrpc: "2.0", method, params }
      : { jsonrpc: "2.0", id, method, params };
  const res = await worker.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify(body),
    }),
    env,
  );
  const text = await res.text();
  if (!text.trim()) {
    return null;
  }
  return JSON.parse(text);
}

function parseToolText(result: { content: { text: string }[] }): Record<string, unknown> {
  return JSON.parse(result.content[0].text);
}

beforeEach(() => {
  resetRateLimitsForTests();
  installMemoryCaches();
  resetMemoryCache();
  vi.stubGlobal("fetch", createFrankfurterMockFetch());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MCP tools", () => {
  it("initializes and lists five read-only tools", async () => {
    const init = (await rpc("initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "vitest", version: "0.1.0" },
    }, 1)) as { result: unknown };
    expect(init.result).toBeTruthy();
    await rpc("notifications/initialized");
    const listed = (await rpc("tools/list", {}, 2)) as {
      result: { tools: { name: string; annotations: { readOnlyHint: boolean } }[] };
    };
    expect(listed.result.tools).toHaveLength(5);
    for (const t of listed.result.tools) {
      expect(t.annotations.readOnlyHint).toBe(true);
    }
  });

  it("get_latest_rates includes attribution", async () => {
    await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } }, 1);
    await rpc("notifications/initialized");
    const call = (await rpc("tools/call", {
      name: "get_latest_rates",
      arguments: { base: "USD", quotes: ["EUR"] },
    }, 3)) as { result: { content: { text: string }[] } };
    const data = parseToolText(call.result);
    expect(data.source).toBeDefined();
    expect(data.as_of).toBeDefined();
    expect(data.notes).toContain("Reference rates");
  });

  it("convert_amount applies rounding rule", async () => {
    await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } }, 1);
    await rpc("notifications/initialized");
    const call = (await rpc("tools/call", {
      name: "convert_amount",
      arguments: { amount: 10, from: "EUR", to: "USD" },
    }, 4)) as { result: { content: { text: string }[] } };
    const data = parseToolText(call.result);
    expect(data.converted_amount).toBe(10.969);
    expect(data.rounding_rule).toContain("half-even");
  });

  it("same-currency conversion uses rate 1", async () => {
    await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } }, 10);
    await rpc("notifications/initialized");
    const call = (await rpc("tools/call", {
      name: "convert_amount",
      arguments: { amount: 42, from: "EUR", to: "EUR" },
    }, 11)) as { result: { content: { text: string }[] } };
    const data = parseToolText(call.result);
    expect(data.rate).toBe(1);
    expect(data.converted_amount).toBe(42);
  });

  it("rejects non-fiat currency codes", async () => {
    await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } }, 20);
    await rpc("notifications/initialized");
    const call = (await rpc("tools/call", {
      name: "convert_amount",
      arguments: { amount: 1, from: "BTC", to: "USD" },
    }, 21)) as { result: { isError: boolean; content: { text: string }[] } };
    expect(call.result.isError).toBe(true);
    expect(call.result.content[0].text).toContain("list_currencies");
  });

  it("returns actionable errors for invalid args", async () => {
    await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } }, 30);
    await rpc("notifications/initialized");
    const call = (await rpc("tools/call", {
      name: "convert_amount",
      arguments: { amount: -5, from: "EUR", to: "USD" },
    }, 31)) as { result: { isError: boolean; content: { text: string }[] } };
    expect(call.result.isError).toBe(true);
    expect(call.result.content[0].text.length).toBeGreaterThanOrEqual(20);
  });

  it("list_currencies filters and limits", async () => {
    await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } }, 40);
    await rpc("notifications/initialized");
    const call = (await rpc("tools/call", {
      name: "list_currencies",
      arguments: { query: "dollar", limit: 5 },
    }, 41)) as { result: { content: { text: string }[] } };
    const data = parseToolText(call.result);
    expect((data.currencies as unknown[]).length).toBeLessThanOrEqual(5);
    expect(data.notes).toBeTruthy();
  });

  it("get_rate_time_series validates range", async () => {
    await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } }, 50);
    await rpc("notifications/initialized");
    const call = (await rpc("tools/call", {
      name: "get_rate_time_series",
      arguments: {
        base: "EUR",
        quote: "USD",
        from: "2020-01-01",
        to: "2026-01-01",
      },
    }, 51)) as { result: { isError: boolean; content: { text: string }[] } };
    expect(call.result.isError).toBe(true);
  });

  it("get_historical_rates includes attribution", async () => {
    await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } }, 70);
    await rpc("notifications/initialized");
    const call = (await rpc("tools/call", {
      name: "get_historical_rates",
      arguments: { date: "2024-01-02", base: "EUR", quotes: ["USD"] },
    }, 71)) as { result: { content: { text: string }[] } };
    const data = parseToolText(call.result);
    expect(data.as_of).toBeTruthy();
    expect(data.notes).toContain("Frankfurter");
  });

  it("maps upstream 5xx to actionable message", async () => {
    vi.stubGlobal(
      "fetch",
      createFrankfurterMockFetch({
        defaultStatus: 503,
        handlers: {
          "/v2/currencies": async () =>
            Response.json([
              { iso_code: "EUR", type: "currency", name: "Euro" },
              { iso_code: "USD", type: "currency", name: "US Dollar" },
            ]),
        },
      }),
    );
    await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } }, 60);
    await rpc("notifications/initialized");
    const call = (await rpc("tools/call", {
      name: "get_latest_rates",
      arguments: { base: "EUR" },
    }, 61)) as { result: { isError: boolean; content: { text: string }[] } };
    expect(call.result.isError).toBe(true);
    expect(call.result.content[0].text).toContain("unavailable");
  });
});