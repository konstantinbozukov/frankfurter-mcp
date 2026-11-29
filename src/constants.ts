export const UPSTREAM_BASE = "https://api.frankfurter.dev/v2";

export const USER_AGENT =
  "frankfurter-mcp (+https://github.com/konstantinbozukov/frankfurter-mcp)";

export const REFERENCE_NOTES =
  "Reference rates for information, not transaction prices. Source: Frankfurter (frankfurter.dev); where ECB data is used: Source: ECB statistics.";

export const ROUNDING_RULE =
  "Round half-even (bankers rounding) to 4 decimal places for converted amounts.";

export const MIN_HISTORICAL_DATE = "1999-01-04";

export const CACHE_TTL_LATEST_SECONDS = 600;
export const CACHE_TTL_HISTORICAL_SECONDS = 86_400;
export const CACHE_TTL_CURRENCIES_SECONDS = 86_400;

export const UPSTREAM_TIMEOUT_MS = 10_000;
export const MAX_QUOTES = 20;
export const MAX_SERIES_DAYS = 366;
export const MAX_AMOUNT = 1e12;

export const DEFAULT_RATE_LIMIT_PER_MINUTE = 60;