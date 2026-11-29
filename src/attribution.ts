import { REFERENCE_NOTES } from "./constants.js";
import type { AttributionFields, ProviderEntry, RateRow } from "./types.js";

export function collectProviderKeys(
  rows: RateRow | RateRow[],
): string[] {
  const list = Array.isArray(rows) ? rows : [rows];
  const keys = new Set<string>();
  for (const row of list) {
    if (!row.providers) continue;
    for (const p of row.providers as ProviderEntry[]) {
      if (p.key) keys.add(p.key);
    }
  }
  return [...keys].sort();
}

export function buildAttribution(
  rows: RateRow | RateRow[],
  asOfOverride?: string,
): AttributionFields {
  const list = Array.isArray(rows) ? rows : [rows];
  const as_of =
    asOfOverride ??
    list[list.length - 1]?.date ??
    list[0]?.date ??
    new Date().toISOString().slice(0, 10);
  return {
    source: collectProviderKeys(list),
    as_of,
    notes: REFERENCE_NOTES,
  };
}

export function withAttribution<T extends Record<string, unknown>>(
  payload: T,
  rows: RateRow | RateRow[],
  asOfOverride?: string,
): T & AttributionFields {
  const fields = buildAttribution(rows, asOfOverride);
  return { ...payload, ...fields };
}