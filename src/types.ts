export interface Env {
  RATE_LIMIT_PER_MINUTE?: string;
}

export interface ProviderEntry {
  key: string;
  date: string;
  rate: number;
  excluded?: boolean;
}

export interface RateRow {
  date: string;
  base: string;
  quote: string;
  rate: number;
  providers?: ProviderEntry[];
}

export interface CurrencyRow {
  iso_code: string;
  iso_numeric: number | null;
  name: string;
  symbol: string | null;
  type: "currency" | "crypto" | "metal" | string;
  start_date: string | null;
  end_date: string | null;
}

export interface AttributionFields {
  source: string[];
  as_of: string;
  notes: string;
}