import { describe, expect, it } from "vitest";

import { nextOrderStatusCodes } from "./orderTransitions";

describe("nextOrderStatusCodes", () => {
  it.each([
    ["PENDING", ["SHIPPED", "CANCELLED"]],
    ["SHIPPED", ["DELIVERED", "RETURNED"]],
    ["DELIVERED", ["RETURNED"]],
    ["RETURNED", ["REFUND"]],
    ["CANCELLED", []],
    ["REFUND", []],
  ])("mirrors the D13 moves from %s", (code, expected) => {
    expect(nextOrderStatusCodes(code)).toEqual(expected);
  });

  it("returns no moves for an unknown status", () => {
    expect(nextOrderStatusCodes("BOGUS")).toEqual([]);
    expect(nextOrderStatusCodes(undefined)).toEqual([]);
  });
});
