import { beforeEach, describe, expect, it, vi } from "vitest";
import { runPreflight } from "../scripts/preflight.mjs";
import { resetRateLimitsForTests } from "../src/index.js";
import { createFrankfurterMockFetch } from "./helpers/mock-fetch.js";
import { installMemoryCaches, resetMemoryCache } from "./helpers/memory-cache.js";
import { createWorkerFetch, MCP_URL } from "./helpers/worker-mcp.js";

describe("preflight against worker", () => {
  beforeEach(() => {
    resetRateLimitsForTests();
    installMemoryCaches();
    resetMemoryCache();
    const mock = createFrankfurterMockFetch();
    vi.stubGlobal("fetch", createWorkerFetch(mock));
  });

  it("passes with auth none", async () => {
    const results = await runPreflight({
      url: MCP_URL,
      auth: "none",
      sampleCall: undefined,
    });
  const fails = results.filter((r) => r.level === "fail");
    expect(fails).toHaveLength(0);
  });
});