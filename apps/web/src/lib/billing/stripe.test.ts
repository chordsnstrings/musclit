import { describe, expect, it } from "vitest";
import { feeInChargeCurrency } from "./stripe";

describe("feeInChargeCurrency", () => {
  it("converts a fee settled in AED back to the charge's US cents (the first live $2 sale, 1 Dec 2026)", () => {
    // $2.00 charge, settled as 7.35 AED with a 1.34 AED fee: about 36 US cents, not 134
    expect(feeInChargeCurrency({ amount: 200, currency: "usd" }, { fee: 134, amount: 735, currency: "aed" })).toBe(36);
  });

  it("leaves a fee alone when the charge and the settlement share a currency", () => {
    expect(feeInChargeCurrency({ amount: 13500, currency: "usd" }, { fee: 441, amount: 13500, currency: "usd" })).toBe(441);
  });
});
