import { describe, expect, it } from "vitest";

import { formatDate, formatINR } from "./format";

describe("formatINR", () => {
  it("formats decimal strings as Indian rupees", () => {
    const formatted = formatINR("1234.50");
    expect(formatted).toContain("₹");
    expect(formatted).toContain("1,234.50");
  });

  it("returns an empty string for missing or invalid values", () => {
    expect(formatINR(null)).toBe("");
    expect(formatINR(undefined)).toBe("");
    expect(formatINR("not-a-number")).toBe("");
  });
});

describe("formatDate", () => {
  it("formats ISO timestamps", () => {
    expect(formatDate("2026-11-26T10:15:00Z")).not.toBe("");
  });

  it("returns an empty string for invalid dates", () => {
    expect(formatDate("nope")).toBe("");
    expect(formatDate(null)).toBe("");
  });
});
