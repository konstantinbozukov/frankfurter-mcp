import {
  CACHE_TTL_HISTORICAL_SECONDS,
  CACHE_TTL_LATEST_SECONDS,
  UPSTREAM_TIMEOUT_MS,
  USER_AGENT,
} from "./constants.js";

export interface RequestJsonOptions {
  cacheTtlSeconds?: number;
  /** When true, treat as latest (shorter cache). */
  isLatest?: boolean;
  dateParam?: string;
}

export interface UpstreamContext {
  fetch: typeof fetch;
  cache: Cache;
  requestJson<T>(url: string, options?: RequestJsonOptions): Promise<T>;
}

function cacheTtlFor(options?: RequestJsonOptions): number {
  if (options?.cacheTtlSeconds !== undefined) {
    return options.cacheTtlSeconds;
  }
  if (options?.dateParam) {
    return CACHE_TTL_HISTORICAL_SECONDS;
  }
  return options?.isLatest === false
    ? CACHE_TTL_HISTORICAL_SECONDS
    : CACHE_TTL_LATEST_SECONDS;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

export class UpstreamError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

async function fetchWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function upstreamMessage(body: unknown, status: number): string {
  if (body && typeof body === "object" && "message" in body) {
    const msg = (body as { message: unknown }).message;
    if (typeof msg === "string" && msg.length >= 20) {
      return msg;
    }
  }
  if (status === 404) {
    return "The upstream API could not find a rate for that currency pair or date.";
  }
  if (status >= 500) {
    return "The Frankfurter reference-rate API is temporarily unavailable; retry later.";
  }
  return `The upstream API rejected the request (HTTP ${status}). Check currency codes and date parameters.`;
}

export function createUpstreamContext(
  fetchFn: typeof fetch,
  cache: Cache,
): UpstreamContext {
  const requestJson = async <T>(
    url: string,
    options?: RequestJsonOptions,
  ): Promise<T> => {
    const ttl = cacheTtlFor(options);
    const request = new Request(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": USER_AGENT,
      },
    });

    let response: Response | undefined;
    const cached = await cache.match(request);
    if (cached) {
      response = cached;
    } else {
      response = await fetchWithTimeout(fetchFn, url, {
        method: "GET",
        headers: request.headers,
      });
      if (response.status >= 500) {
        await sleep(250);
        response = await fetchWithTimeout(fetchFn, url, {
          method: "GET",
          headers: request.headers,
        });
      }
      if (response.ok) {
        const toStore = response.clone();
        await cache.put(
          request,
          new Response(toStore.body, {
            status: toStore.status,
            headers: {
              ...Object.fromEntries(toStore.headers),
              "Cache-Control": `max-age=${ttl}`,
            },
          }),
        );
      }
    }

    if (!response.ok) {
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        body = undefined;
      }
      throw new UpstreamError(upstreamMessage(body, response.status), response.status);
    }

    return (await response.json()) as T;
  };

  return { fetch: fetchFn, cache, requestJson };
}

export function buildRatesUrl(params: {
  base: string;
  quotes?: string[];
  date?: string;
  from?: string;
  to?: string;
  group?: string;
}): string {
  const url = new URL("https://api.frankfurter.dev/v2/rates");
  url.searchParams.set("base", params.base.toLowerCase());
  if (params.quotes?.length) {
    url.searchParams.set("quotes", params.quotes.map((q) => q.toLowerCase()).join(","));
  }
  if (params.date) url.searchParams.set("date", params.date);
  if (params.from) url.searchParams.set("from", params.from);
  if (params.to) url.searchParams.set("to", params.to);
  if (params.group) url.searchParams.set("group", params.group);
  url.searchParams.set("expand", "providers");
  return url.toString();
}

export function buildPairRateUrl(
  base: string,
  quote: string,
  date?: string,
): string {
  const url = new URL(
    `https://api.frankfurter.dev/v2/rate/${base.toLowerCase()}/${quote.toLowerCase()}`,
  );
  if (date) url.searchParams.set("date", date);
  url.searchParams.set("expand", "providers");
  return url.toString();
}