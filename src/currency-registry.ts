import { CACHE_TTL_CURRENCIES_SECONDS, UPSTREAM_BASE } from "./constants.js";
import type { CurrencyRow } from "./types.js";
import type { UpstreamContext } from "./upstream.js";

export const UNSUPPORTED_CURRENCY_MESSAGE =
  "not a supported currency code; use list_currencies";

interface RegistryState {
  fiatCodes: Set<string>;
  fiatRows: CurrencyRow[];
  fetchedAtMs: number;
}

const globalRegistries = new WeakMap<UpstreamContext, RegistryState>();

function getState(ctx: UpstreamContext): RegistryState {
  let state = globalRegistries.get(ctx);
  if (!state) {
    state = { fiatCodes: new Set(), fiatRows: [], fetchedAtMs: 0 };
    globalRegistries.set(ctx, state);
  }
  return state;
}

export async function loadFiatCurrencies(
  ctx: UpstreamContext,
  force = false,
): Promise<CurrencyRow[]> {
  const state = getState(ctx);
  const now = Date.now();
  if (
    !force &&
    state.fiatRows.length > 0 &&
    now - state.fetchedAtMs < CACHE_TTL_CURRENCIES_SECONDS * 1000
  ) {
    return state.fiatRows;
  }

  const url = `${UPSTREAM_BASE}/currencies`;
  const rows = await ctx.requestJson<CurrencyRow[]>(url, {
    cacheTtlSeconds: CACHE_TTL_CURRENCIES_SECONDS,
  });

  const fiat = rows.filter((r) => r.type === "currency");
  state.fiatRows = fiat;
  state.fiatCodes = new Set(fiat.map((r) => r.iso_code.toUpperCase()));
  state.fetchedAtMs = now;
  return fiat;
}

export async function assertFiatCurrency(
  ctx: UpstreamContext,
  code: string,
): Promise<{ ok: true; code: string } | { ok: false; message: string }> {
  await loadFiatCurrencies(ctx);
  const state = getState(ctx);
  const upper = code.toUpperCase();
  if (!state.fiatCodes.has(upper)) {
    return { ok: false, message: UNSUPPORTED_CURRENCY_MESSAGE };
  }
  return { ok: true, code: upper };
}

export async function assertFiatCurrencies(
  ctx: UpstreamContext,
  codes: string[],
): Promise<{ ok: true; codes: string[] } | { ok: false; message: string }> {
  const normalized: string[] = [];
  for (const raw of codes) {
    const check = await assertFiatCurrency(ctx, raw);
    if (!check.ok) return check;
    normalized.push(check.code);
  }
  return { ok: true, codes: normalized };
}