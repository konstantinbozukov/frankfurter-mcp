import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as z from "zod/v4";
import { withAttribution } from "./attribution.js";
import {
  assertFiatCurrency,
  assertFiatCurrencies,
  loadFiatCurrencies,
} from "./currency-registry.js";
import { ROUNDING_RULE } from "./constants.js";
import { convertWithRate, roundHalfEven } from "./math.js";
import type { RateRow } from "./types.js";
import type { UpstreamContext } from "./upstream.js";
import {
  buildPairRateUrl,
  buildRatesUrl,
  UpstreamError,
} from "./upstream.js";
import {
  isValidCurrencyFormat,
  normalizeCurrencyCode,
  parseQuotesList,
  todayUtcIso,
  validateAmount,
  validateDateRange,
  validateHistoricalDate,
} from "./validation.js";

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

function toolText(data: unknown): { content: { type: "text"; text: string }[] } {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
  };
}

function toolError(message: string): {
  content: { type: "text"; text: string }[];
  isError: true;
} {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

async function validateBase(
  ctx: UpstreamContext,
  raw: string,
): Promise<{ ok: true; code: string } | { ok: false; message: string }> {
  const code = normalizeCurrencyCode(raw);
  if (!isValidCurrencyFormat(code)) {
    return {
      ok: false,
      message: `Invalid base currency "${raw}": codes must match ^[A-Z]{3}$ after uppercasing.`,
    };
  }
  return assertFiatCurrency(ctx, code);
}

export function createFrankfurterMcpServer(
  ctx: UpstreamContext,
): McpServer {
  const server = new McpServer({
    name: "frankfurter-mcp",
    version: "0.1.0",
  });

  server.registerTool(
    "get_latest_rates",
    {
      title: "Get latest exchange rates",
      description:
        "Returns the latest central-bank reference exchange rates for a base currency and optional quote currencies. Use this for billing dashboards, invoice totals, or reporting when you need current reference FX levels.",
      inputSchema: {
        base: z
          .string()
          .default("EUR")
          .describe("ISO 4217 base currency code (default EUR)."),
        quotes: z
          .array(z.string())
          .optional()
          .describe("Optional quote codes to include (at most 20)."),
      },
      annotations: READ_ONLY,
    },
    async ({ base, quotes }) => {
      try {
        const baseCheck = await validateBase(ctx, base);
        if (!baseCheck.ok) return toolError(baseCheck.message);
        const parsed = parseQuotesList(quotes);
        if (!parsed.ok) return toolError(parsed.message);
        if (parsed.codes.length) {
          const quoteCheck = await assertFiatCurrencies(ctx, parsed.codes);
          if (!quoteCheck.ok) return toolError(quoteCheck.message);
        }
        const url = buildRatesUrl({
          base: baseCheck.code,
          quotes: parsed.codes,
        });
        const rows = await ctx.requestJson<RateRow[]>(url, { isLatest: true });
        const data = withAttribution({ rates: rows }, rows);
        return toolText(data);
      } catch (err) {
        if (err instanceof UpstreamError) return toolError(err.message);
        return toolError(
          err instanceof Error ? err.message : "Unexpected error fetching latest rates.",
        );
      }
    },
  );

  server.registerTool(
    "convert_amount",
    {
      title: "Convert an amount between currencies",
      description:
        "Converts a positive amount from one fiat currency to another using the Frankfurter reference rate for the requested or latest date. Use this to express invoice line items, contract values, or report totals in another currency.",
      inputSchema: {
        amount: z.number().describe("Amount to convert (greater than 0, at most 1e12)."),
        from: z.string().describe("Source ISO 4217 currency code."),
        to: z.string().describe("Target ISO 4217 currency code."),
        date: z
          .string()
          .optional()
          .describe("Optional rate date (YYYY-MM-DD, UTC); defaults to latest."),
      },
      annotations: READ_ONLY,
    },
    async ({ amount, from, to, date }) => {
      try {
        const amountCheck = validateAmount(amount);
        if (!amountCheck.ok) return toolError(amountCheck.message);

        const fromCode = normalizeCurrencyCode(from);
        const toCode = normalizeCurrencyCode(to);
        if (!isValidCurrencyFormat(fromCode) || !isValidCurrencyFormat(toCode)) {
          return toolError(
            "from and to must be valid ISO 4217 codes matching ^[A-Z]{3}$ after uppercasing.",
          );
        }
        const fromCheck = await assertFiatCurrency(ctx, fromCode);
        if (!fromCheck.ok) return toolError(fromCheck.message);
        const toCheck = await assertFiatCurrency(ctx, toCode);
        if (!toCheck.ok) return toolError(toCheck.message);

        if (fromCheck.code === toCheck.code) {
          const converted = roundHalfEven(amount, 4);
          const row: RateRow = {
            date: date ?? todayUtcIso(),
            base: fromCheck.code,
            quote: toCheck.code,
            rate: 1,
          };
          return toolText(
            withAttribution(
              {
                amount_in: amount,
                from: fromCheck.code,
                to: toCheck.code,
                converted_amount: converted,
                rate: 1,
                rounding_rule: ROUNDING_RULE,
                providers: [],
              },
              row,
              row.date,
            ),
          );
        }

        let dateUsed: string | undefined;
        if (date) {
          const d = validateHistoricalDate(date, todayUtcIso());
          if (!d.ok) return toolError(d.message);
          dateUsed = d.value;
        }

        const url = buildPairRateUrl(fromCheck.code, toCheck.code, dateUsed);
        const row = await ctx.requestJson<RateRow>(url, {
          isLatest: !dateUsed,
          dateParam: dateUsed,
        });
        const converted = convertWithRate(amount, row.rate);
        return toolText(
          withAttribution(
            {
              amount_in: amount,
              from: fromCheck.code,
              to: toCheck.code,
              converted_amount: converted,
              rate: row.rate,
              rate_date: row.date,
              rounding_rule: ROUNDING_RULE,
              providers: row.providers ?? [],
            },
            row,
            row.date,
          ),
        );
      } catch (err) {
        if (err instanceof UpstreamError) return toolError(err.message);
        return toolError(
          err instanceof Error ? err.message : "Unexpected error during conversion.",
        );
      }
    },
  );

  server.registerTool(
    "get_historical_rates",
    {
      title: "Get rates on a past date",
      description:
        "Returns reference exchange rates for a specific past date. Use this for historical invoices, financial statements, or compliance snapshots that need the official rate on a given day.",
      inputSchema: {
        date: z.string().describe("Rate date in YYYY-MM-DD (UTC, not in the future)."),
        base: z
          .string()
          .default("EUR")
          .describe("ISO 4217 base currency code (default EUR)."),
        quotes: z
          .array(z.string())
          .optional()
          .describe("Optional quote codes to include (at most 20)."),
      },
      annotations: READ_ONLY,
    },
    async ({ date, base, quotes }) => {
      try {
        const dateCheck = validateHistoricalDate(date, todayUtcIso());
        if (!dateCheck.ok) return toolError(dateCheck.message);
        const baseCheck = await validateBase(ctx, base);
        if (!baseCheck.ok) return toolError(baseCheck.message);
        const parsed = parseQuotesList(quotes);
        if (!parsed.ok) return toolError(parsed.message);
        if (parsed.codes.length) {
          const quoteCheck = await assertFiatCurrencies(ctx, parsed.codes);
          if (!quoteCheck.ok) return toolError(quoteCheck.message);
        }
        const url = buildRatesUrl({
          base: baseCheck.code,
          quotes: parsed.codes,
          date: dateCheck.value,
        });
        const rows = await ctx.requestJson<RateRow[]>(url, {
          dateParam: dateCheck.value,
        });
        return toolText(withAttribution({ rates: rows }, rows));
      } catch (err) {
        if (err instanceof UpstreamError) return toolError(err.message);
        return toolError(
          err instanceof Error ? err.message : "Unexpected error fetching historical rates.",
        );
      }
    },
  );

  server.registerTool(
    "get_rate_time_series",
    {
      title: "Get a rate time series",
      description:
        "Returns reference rates for one quote currency over a date range (up to 366 days). Use this to chart FX trends, fill spreadsheets, or compare weekly or monthly averages.",
      inputSchema: {
        base: z.string().describe("ISO 4217 base currency code."),
        quote: z.string().describe("ISO 4217 quote currency code."),
        from: z.string().describe("Range start date (YYYY-MM-DD)."),
        to: z.string().describe("Range end date (YYYY-MM-DD)."),
        group: z
          .enum(["day", "week", "month"])
          .optional()
          .describe("Optional grouping: day (default), week, or month."),
      },
      annotations: READ_ONLY,
    },
    async ({ base, quote, from, to, group }) => {
      try {
        const range = validateDateRange(from, to);
        if (!range.ok) return toolError(range.message);
        const baseCheck = await validateBase(ctx, base);
        if (!baseCheck.ok) return toolError(baseCheck.message);
        const quoteNorm = normalizeCurrencyCode(quote);
        if (!isValidCurrencyFormat(quoteNorm)) {
          return toolError(
            `Invalid quote currency "${quote}": codes must match ^[A-Z]{3}$ after uppercasing.`,
          );
        }
        const quoteCheck = await assertFiatCurrency(ctx, quoteNorm);
        if (!quoteCheck.ok) return toolError(quoteCheck.message);

        const url = buildRatesUrl({
          base: baseCheck.code,
          quotes: [quoteCheck.code],
          from: range.from,
          to: range.to,
          group: group && group !== "day" ? group : undefined,
        });
        const rows = await ctx.requestJson<RateRow[]>(url, {
          isLatest: false,
        });
        return toolText(withAttribution({ rates: rows }, rows));
      } catch (err) {
        if (err instanceof UpstreamError) return toolError(err.message);
        return toolError(
          err instanceof Error ? err.message : "Unexpected error fetching rate series.",
        );
      }
    },
  );

  server.registerTool(
    "list_currencies",
    {
      title: "List supported currencies",
      description:
        "Lists fiat ISO 4217 currencies supported by this server, with optional text filter and limit. Use this to discover valid currency codes before requesting rates or conversions.",
      inputSchema: {
        query: z
          .string()
          .optional()
          .describe("Optional case-insensitive filter on code or currency name."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(200)
          .default(50)
          .describe("Maximum rows to return (1–200, default 50)."),
      },
      annotations: READ_ONLY,
    },
    async ({ query, limit }) => {
      try {
        let rows = await loadFiatCurrencies(ctx);
        if (query?.trim()) {
          const q = query.trim().toLowerCase();
          rows = rows.filter(
            (r) =>
              r.iso_code.toLowerCase().includes(q) ||
              r.name.toLowerCase().includes(q),
          );
        }
        const truncated = rows.length > limit;
        const slice = rows.slice(0, limit);
        const asOf = todayUtcIso();
        const payload = {
          currencies: slice,
          total_matching: rows.length,
          ...(truncated ? { truncated: true } : {}),
          source: ["frankfurter"],
          as_of: asOf,
          notes:
            "Reference rates for information, not transaction prices. Source: Frankfurter (frankfurter.dev); where ECB data is used: Source: ECB statistics.",
        };
        return toolText(payload);
      } catch (err) {
        if (err instanceof UpstreamError) return toolError(err.message);
        return toolError(
          err instanceof Error ? err.message : "Unexpected error listing currencies.",
        );
      }
    },
  );

  return server;
}