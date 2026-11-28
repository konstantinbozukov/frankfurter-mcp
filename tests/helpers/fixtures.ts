import type { CurrencyRow, RateRow } from "../../src/types.js";

export const FIAT_CURRENCIES: CurrencyRow[] = [
  {
    iso_code: "EUR",
    iso_numeric: 978,
    name: "Euro",
    symbol: "€",
    type: "currency",
    start_date: "1999-01-04",
    end_date: "2026-11-28",
  },
  {
    iso_code: "USD",
    iso_numeric: 840,
    name: "US Dollar",
    symbol: "$",
    type: "currency",
    start_date: "1948-01-01",
    end_date: "2026-11-28",
  },
  {
    iso_code: "GBP",
    iso_numeric: 826,
    name: "Pound Sterling",
    symbol: "£",
    type: "currency",
    start_date: "1990-01-01",
    end_date: "2026-11-28",
  },
];

export const CRYPTO_XBT: CurrencyRow = {
  iso_code: "BTC",
  iso_numeric: null,
  name: "Bitcoin",
  symbol: "₿",
  type: "crypto",
  start_date: "2010-01-01",
  end_date: "2026-11-28",
};

export function latestEurUsdRow(): RateRow {
  return {
    date: "2026-11-28",
    base: "EUR",
    quote: "USD",
    rate: 1.0969,
    providers: [{ key: "ECB", date: "2026-11-28", rate: 1.0969 }],
  };
}

export function latestRatesUsd(): RateRow[] {
  return [
    {
      date: "2026-11-28",
      base: "USD",
      quote: "EUR",
      rate: 0.9117,
      providers: [{ key: "ECB", date: "2026-11-28", rate: 0.9117 }],
    },
    {
      date: "2026-11-28",
      base: "USD",
      quote: "GBP",
      rate: 0.76176,
      providers: [{ key: "BOE", date: "2026-11-28", rate: 0.76176 }],
    },
  ];
}