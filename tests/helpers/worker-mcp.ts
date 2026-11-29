import worker from "../../src/index.js";
import type { Env } from "../../src/types.js";
import { installMemoryCaches } from "./memory-cache.js";

const env: Env = { RATE_LIMIT_PER_MINUTE: "1000" };

export function createWorkerFetch(mockFetch: typeof fetch): typeof fetch {
  installMemoryCaches();

  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    if (url.startsWith("http://worker.test")) {
      const request = new Request(url, init);
      return worker.fetch(request, env);
    }
    return mockFetch(input, init);
  };
}

export const MCP_URL = "http://worker.test/mcp";