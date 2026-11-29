import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createFrankfurterMcpServer } from "./mcp-server.js";
import {
  checkRateLimit,
  clientIpFromRequest,
  resolveLimitPerMinute,
} from "./rate-limit.js";
import { createUpstreamContext } from "./upstream.js";
import type { Env } from "./types.js";

export { createFrankfurterMcpServer, createUpstreamContext };
export { resetRateLimitsForTests } from "./rate-limit.js";

const MCP_PATH = "/mcp";

function jsonError(status: number, message: string): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code: -32000, message },
      id: null,
    }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

async function handleMcp(request: Request, env: Env): Promise<Response> {
  const limit = resolveLimitPerMinute(env);
  const ip = clientIpFromRequest(request);
  const rl = checkRateLimit(ip, limit);
  if (!rl.ok) {
    return jsonError(429, rl.message);
  }

  const cache = await caches.open("frankfurter-mcp-upstream");
  const ctx = createUpstreamContext(fetch, cache);
  const server = createFrankfurterMcpServer(ctx);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(request);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({ status: "ok", server: "frankfurter-mcp" });
    }
    if (url.pathname === MCP_PATH) {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
            "Access-Control-Allow-Headers":
              "Content-Type, mcp-session-id, mcp-protocol-version, Last-Event-ID",
          },
        });
      }
      return handleMcp(request, env);
    }
    return new Response("Not found", { status: 404 });
  },
};