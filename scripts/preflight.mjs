#!/usr/bin/env node

/**
 * Directory pre-flight checks for Streamable HTTP MCP servers.
 * Node built-ins only.
 */

const GENERIC_ERRORS = new Set([
  "Internal Server Error",
  "Bad Request",
  "Error",
]);

const INJECTION_PATTERNS = [
  /ignore (all|any) (previous|prior)/i,
  /do not (tell|inform|mention)/i,
  /before (using|calling) (any )?other/i,
  /\balways call\b/i,
  /\bsystem prompt\b/i,
  /<important>/i,
];

const ZERO_WIDTH =
  /[\u200B-\u200D\u2060\uFEFF]/;

const BASE64_LIKE = /(?:[A-Za-z0-9+/]{60,}={0,2})/;

const CATCH_ALL_PROPS = new Set(["method", "http_method"]);
const CATCH_ALL_NAMES = /^(api_request|http_request)$/i;

export function checkToolName(name) {
  const results = [];
  if (!name || name.length > 64) {
    results.push({
      id: `tool.name.${name}`,
      level: "fail",
      message: `Tool name must be non-empty and ≤ 64 chars: "${name}"`,
    });
  }
  if (CATCH_ALL_NAMES.test(name ?? "")) {
    results.push({
      id: `tool.catchall.${name}`,
      level: "fail",
      message: `Catch-all tool name not allowed: ${name}`,
    });
  }
  return results;
}

export function checkToolMetadata(tool) {
  const results = [];
  const name = tool.name ?? "(unnamed)";
  results.push(...checkToolName(tool.name));

  if (!tool.title || String(tool.title).trim() === "") {
    results.push({
      id: `tool.title.${name}`,
      level: "fail",
      message: `Tool "${name}" must have a non-empty title.`,
    });
  }

  const ann = tool.annotations ?? {};
  if (typeof ann.readOnlyHint !== "boolean") {
    results.push({
      id: `tool.readOnlyHint.${name}`,
      level: "fail",
      message: `Tool "${name}" must declare annotations.readOnlyHint as a boolean.`,
    });
  } else if (ann.readOnlyHint === false && typeof ann.destructiveHint !== "boolean") {
    results.push({
      id: `tool.destructiveHint.${name}`,
      level: "fail",
      message: `Tool "${name}" with readOnlyHint:false must declare destructiveHint as a boolean.`,
    });
  }

  const desc = tool.description ?? "";
  const len = desc.length;
  if (len < 20 || len > 1000) {
    results.push({
      id: `tool.description.length.${name}`,
      level: "fail",
      message: `Tool "${name}" description must be 20–1,000 chars (got ${len}).`,
    });
  }

  return results;
}

export function scanPromptInjection(text, contextId) {
  const results = [];
  if (!text) return results;
  for (const re of INJECTION_PATTERNS) {
    if (re.test(text)) {
      results.push({
        id: `injection.pattern.${contextId}`,
        level: "fail",
        message: `Prompt-injection pattern matched in ${contextId}.`,
      });
      break;
    }
  }
  if (ZERO_WIDTH.test(text)) {
    results.push({
      id: `injection.zw.${contextId}`,
      level: "fail",
      message: `Zero-width character in ${contextId}.`,
    });
  }
  if (BASE64_LIKE.test(text)) {
    results.push({
      id: `injection.b64.${contextId}`,
      level: "fail",
      message: `Suspicious base64-like run in ${contextId}.`,
    });
  }
  return results;
}

export function checkInputSchemaForCatchAll(schema, toolName) {
  const results = [];
  if (!schema || typeof schema !== "object") return results;
  const props = schema.properties ?? schema;
  if (props && typeof props === "object") {
    for (const key of Object.keys(props)) {
      if (CATCH_ALL_PROPS.has(key)) {
        results.push({
          id: `tool.schema.catchall.${toolName}`,
          level: "fail",
          message: `Tool "${toolName}" must not expose catch-all parameter "${key}".`,
        });
      }
    }
  }
  return results;
}

export function checkErrorMessage(message) {
  if (!message || message.length < 20) {
    return {
      id: "error.quality.length",
      level: "fail",
      message: "Tool error message must be at least 20 characters.",
    };
  }
  if (GENERIC_ERRORS.has(message.trim())) {
    return {
      id: "error.quality.generic",
      level: "fail",
      message: `Tool error message must not be generic: "${message}"`,
    };
  }
  return {
    id: "error.quality",
    level: "pass",
    message: "Tool error quality check passed.",
  };
}

function walkSchemaDescriptions(schema, toolName, out) {
  if (!schema || typeof schema !== "object") return;
  const props = schema.properties ?? {};
  for (const [key, def] of Object.entries(props)) {
    if (def && typeof def === "object" && typeof def.description === "string") {
      out.push(...scanPromptInjection(def.description, `${toolName}.param.${key}`));
    }
  }
}

async function mcpJsonRpc(fetchFn, url, body, headers = {}) {
  const res = await fetchFn(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  try {
    return { res, json: JSON.parse(text) };
  } catch {
    return { res, json: null, raw: text };
  }
}

export async function runPreflight({ url, fetch: fetchFn = globalThis.fetch, auth = "none", sampleCall }) {
  const results = [];
  const baseUrl = url.replace(/\/$/, "");

  if (auth === "oauth") {
    const unauth = await fetchFn(baseUrl, { method: "POST", body: "{}" });
    if (unauth.status !== 401) {
      results.push({
        id: "auth.unauthenticated.status",
        level: "fail",
        message: `Unauthenticated POST must return 401, got ${unauth.status}.`,
      });
    } else {
      const www = unauth.headers.get("www-authenticate") ?? "";
      if (!www.includes("Bearer") || !www.includes("resource_metadata=")) {
        results.push({
          id: "auth.www-authenticate",
          level: "fail",
          message: "401 response must include WWW-Authenticate Bearer with resource_metadata=.",
        });
      } else {
        results.push({
          id: "auth.unauthenticated",
          level: "pass",
          message: "Unauthenticated request correctly returned 401.",
        });
      }
    }
    // Further OAuth metadata checks require live URLs; warn if unreachable.
    results.push({
      id: "auth.oauth.metadata",
      level: "warn",
      message: "OAuth metadata endpoint checks skipped unless resource_metadata URL is reachable in this environment.",
    });
    return results;
  }

  const init = await mcpJsonRpc(fetchFn, baseUrl, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "preflight", version: "0.1.0" },
    },
  });

  if (!init.res.ok || !init.json?.result) {
    results.push({
      id: "mcp.initialize",
      level: "fail",
      message: `initialize failed (HTTP ${init.res.status}).`,
    });
    return results;
  }
  results.push({ id: "mcp.initialize", level: "pass", message: "initialize succeeded." });

  await mcpJsonRpc(fetchFn, baseUrl, {
    jsonrpc: "2.0",
    method: "notifications/initialized",
  });

  const listed = await mcpJsonRpc(fetchFn, baseUrl, {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
  });

  const tools = listed.json?.result?.tools;
  if (!Array.isArray(tools)) {
    results.push({
      id: "mcp.tools/list",
      level: "fail",
      message: "tools/list did not return a tools array.",
    });
    return results;
  }
  results.push({
    id: "mcp.tools/list",
    level: "pass",
    message: `tools/list returned ${tools.length} tool(s).`,
  });

  for (const tool of tools) {
    results.push(...checkToolMetadata(tool));
    results.push(...scanPromptInjection(tool.description ?? "", `tool.${tool.name}.description`));
    results.push(...checkInputSchemaForCatchAll(tool.inputSchema, tool.name));
    walkSchemaDescriptions(tool.inputSchema, tool.name, results);
  }

  const first = tools[0];
  if (first) {
    const badCall = await mcpJsonRpc(fetchFn, baseUrl, {
      jsonrpc: "2.0",
      id: 99,
      method: "tools/call",
      params: {
        name: first.name,
        arguments: { __preflight_invalid__: true, amount: -1, base: "!!!" },
      },
    });
    const result = badCall.json?.result;
    const err = badCall.json?.error;
    let message = err?.message;
    if (result?.isError && result.content?.[0]?.text) {
      message = result.content[0].text;
    }
    results.push(checkErrorMessage(message ?? ""));
  }

  if (sampleCall) {
    const sample = await mcpJsonRpc(fetchFn, baseUrl, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: sampleCall,
    });
    const text = sample.json?.result?.content?.[0]?.text ?? "";
    if (text.length > 20_000) {
      results.push({
        id: "response.size",
        level: "warn",
        message: `Sample tool response is ${text.length} chars (> 20,000).`,
      });
    } else {
      results.push({
        id: "response.size",
        level: "pass",
        message: "Sample response within size limits.",
      });
    }
  } else {
    results.push({
      id: "response.size",
      level: "warn",
      message: "no sample call",
    });
  }

  return results;
}

function printTable(results) {
  const widths = { id: 28, level: 6, message: 80 };
  console.log(
    `${"ID".padEnd(widths.id)} ${"LEVEL".padEnd(widths.level)} MESSAGE`,
  );
  console.log("-".repeat(widths.id + widths.level + widths.message + 2));
  for (const row of results) {
    console.log(
      `${row.id.padEnd(widths.id)} ${row.level.padEnd(widths.level)} ${row.message}`,
    );
  }
}

async function main() {
  const args = process.argv.slice(2);
  const url = args.find((a) => !a.startsWith("--"));
  if (!url) {
    console.error("Usage: node scripts/preflight.mjs <mcp-url> [--auth oauth] [--sample '<json>']");
    process.exit(2);
  }
  const auth = args.includes("--auth") && args[args.indexOf("--auth") + 1] === "oauth" ? "oauth" : "none";
  let sampleCall;
  const sampleIdx = args.indexOf("--sample");
  if (sampleIdx >= 0 && args[sampleIdx + 1]) {
    sampleCall = JSON.parse(args[sampleIdx + 1]);
  }
  const results = await runPreflight({ url, auth, sampleCall });
  printTable(results);
  if (results.some((r) => r.level === "fail")) process.exit(1);
}

import { pathToFileURL } from "node:url";

const isMain =
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}