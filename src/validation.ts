import { MAX_AMOUNT, MAX_QUOTES, MAX_SERIES_DAYS, MIN_HISTORICAL_DATE } from "./constants.js";

const CODE_RE = /^[A-Z]{3}$/;

export function normalizeCurrencyCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidCurrencyFormat(code: string): boolean {
  return CODE_RE.test(code);
}

export function parseQuotesList(
  quotes: string[] | undefined,
): { ok: true; codes: string[] } | { ok: false; message: string } {
  if (quotes === undefined || quotes.length === 0) {
    return { ok: true, codes: [] };
  }
  if (quotes.length > MAX_QUOTES) {
    return {
      ok: false,
      message: `At most ${MAX_QUOTES} quote currency codes are allowed; received ${quotes.length}.`,
    };
  }
  const codes: string[] = [];
  for (const q of quotes) {
    const code = normalizeCurrencyCode(q);
    if (!isValidCurrencyFormat(code)) {
      return {
        ok: false,
        message: `Invalid currency code "${q}": codes must match ^[A-Z]{3}$ after uppercasing.`,
      };
    }
    codes.push(code);
  }
  return { ok: true, codes };
}

export function validateAmount(
  amount: number,
): { ok: true } | { ok: false; message: string } {
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      ok: false,
      message: "amount must be a number greater than 0.",
    };
  }
  if (amount > MAX_AMOUNT) {
    return {
      ok: false,
      message: `amount must not exceed ${MAX_AMOUNT}.`,
    };
  }
  return { ok: true };
}

export function parseIsoDate(
  dateStr: string,
): { ok: true; value: string } | { ok: false; message: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return {
      ok: false,
      message: "date must be YYYY-MM-DD.",
    };
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return { ok: false, message: "date is not a valid calendar day." };
  }
  return { ok: true, value: dateStr };
}

export function validateHistoricalDate(
  dateStr: string,
  todayUtc: string,
): { ok: true; value: string } | { ok: false; message: string } {
  const parsed = parseIsoDate(dateStr);
  if (!parsed.ok) return parsed;
  if (parsed.value > todayUtc) {
    return {
      ok: false,
      message: "date must not be in the future (UTC).",
    };
  }
  if (parsed.value < MIN_HISTORICAL_DATE) {
    return {
      ok: false,
      message: `date must be on or after ${MIN_HISTORICAL_DATE} unless the upstream API supports earlier data.`,
    };
  }
  return parsed;
}

export function validateDateRange(
  from: string,
  to: string,
): { ok: true; from: string; to: string } | { ok: false; message: string } {
  const fromParsed = parseIsoDate(from);
  if (!fromParsed.ok) {
    return { ok: false, message: `from: ${fromParsed.message}` };
  }
  const toParsed = parseIsoDate(to);
  if (!toParsed.ok) {
    return { ok: false, message: `to: ${toParsed.message}` };
  }
  if (fromParsed.value > toParsed.value) {
    return {
      ok: false,
      message: "from must be on or before to.",
    };
  }
  const start = new Date(`${fromParsed.value}T00:00:00Z`).getTime();
  const end = new Date(`${toParsed.value}T00:00:00Z`).getTime();
  const days = Math.floor((end - start) / 86_400_000) + 1;
  if (days > MAX_SERIES_DAYS) {
    return {
      ok: false,
      message: `Date range must not exceed ${MAX_SERIES_DAYS} days (inclusive); requested ${days}.`,
    };
  }
  return { ok: true, from: fromParsed.value, to: toParsed.value };
}

export function todayUtcIso(): string {
  return new Date().toISOString().slice(0, 10);
}