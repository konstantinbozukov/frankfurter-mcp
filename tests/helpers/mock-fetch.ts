import { CRYPTO_XBT, FIAT_CURRENCIES, latestEurUsdRow, latestRatesUsd } from "./fixtures.js";

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

export function createFrankfurterMockFetch(overrides: {
  handlers?: Record<string, Handler>;
  defaultStatus?: number;
} = {}): typeof fetch {
  const { handlers = {}, defaultStatus = 404 } = overrides;

  const fn = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    for (const [pattern, handler] of Object.entries(handlers)) {
      if (url.includes(pattern)) {
        const res = await handler(url, init);
        return res;
      }
    }

    if (url.includes("/v2/currencies")) {
      return Response.json([...FIAT_CURRENCIES, CRYPTO_XBT]);
    }
    if (url.includes("/v2/rate/eur/usd") || url.includes("/v2/rate/EUR/USD")) {
      return Response.json(latestEurUsdRow());
    }
    if (defaultStatus >= 500) {
      return new Response(JSON.stringify({ status: 503, message: "upstream down" }), {
        status: defaultStatus,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.includes("/v2/rates") && url.includes("base=usd")) {
      return Response.json(latestRatesUsd());
    }
    if (url.includes("/v2/rates")) {
      return Response.json([latestEurUsdRow()]);
    }
    return new Response(JSON.stringify({ status: 404, message: "not found resource" }), {
      status: defaultStatus,
      headers: { "Content-Type": "application/json" },
    });
  };
  return fn as typeof fetch;
}