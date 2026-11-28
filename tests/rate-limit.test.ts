import { describe, expect, it } from "vitest";
import { checkRateLimit, resetRateLimitsForTests } from "../src/rate-limit.js";

describe("rate limit", () => {
  it("allows up to N requests per minute", () => {
    resetRateLimitsForTests();
    for (let i = 0; i < 5; i++) {
      expect(checkRateLimit("127.0.0.1", 5).ok).toBe(true);
    }
    expect(checkRateLimit("127.0.0.1", 5).ok).toBe(false);
  });
});