import { describe, expect, it } from "vitest";
import {
  calculateInterest,
  calculateInvoiceClaim,
  deriveDueDate,
  formatINR,
  parseMoneyToPaise,
  type RateHistoryEntry,
} from "../claim-engine";

const FLAT_650: RateHistoryEntry[] = [
  { effectiveFrom: "2020-01-01", bankRatePercent: "6.50", source: "test" },
];

describe("money parsing and formatting (integer paise, never floats)", () => {
  it("parses rupees and paise exactly", () => {
    expect(parseMoneyToPaise("250000")).toBe(25_000_000n);
    expect(parseMoneyToPaise("1,25,000.50")).toBe(12_500_050n);
    expect(parseMoneyToPaise("0.01")).toBe(1n);
    expect(() => parseMoneyToPaise("12.345")).toThrow();
    expect(() => parseMoneyToPaise("abc")).toThrow();
  });

  it("formats with Indian digit grouping", () => {
    expect(formatINR(12_500_050n)).toBe("₹1,25,000.50");
    expect(formatINR(100n)).toBe("₹1.00");
    expect(formatINR(123_456_789n)).toBe("₹12,34,567.89");
  });
});

describe("due-date derivation", () => {
  it("uses agreed days from acceptance", () => {
    expect(deriveDueDate("2026-01-15", 45).dueDate).toBe("2026-03-01");
    expect(deriveDueDate("2026-02-12", 30).dueDate).toBe("2026-03-14");
  });

  it("caps agreed days at 45", () => {
    const result = deriveDueDate("2026-01-15", 90);
    expect(result.appliedPaymentDays).toBe(45);
    expect(result.dueDate).toBe("2026-03-01");
    expect(result.assumption).toContain("capped at 45");
  });

  it("defaults to 15 days when no agreement is recorded", () => {
    const result = deriveDueDate("2026-01-15", null);
    expect(result.appliedPaymentDays).toBe(15);
    expect(result.dueDate).toBe("2026-01-30");
  });
});

describe("interest at 3x bank rate, monthly rests", () => {
  it("worked example: ₹1,00,000 for 31 days at 19.5% p.a.", () => {
    // 10,000,000 paise x 19.5% x 31/365 = 165,616 paise (rounded half-up)
    const { interestPaise, segments } = calculateInterest({
      dueDate: "2026-01-01",
      asOfDate: "2026-02-01",
      startingPrincipalPaise: parseMoneyToPaise("100000"),
      partPayments: [],
      rateHistory: FLAT_650,
    });
    expect(interestPaise).toBe(165_616n);
    expect(segments).toHaveLength(1);
    expect(segments[0].annualRatePercent).toBe("19.5");
  });

  it("worked example: interest capitalises at the monthly rest", () => {
    // Month 1 (31 days): 165,616. Principal becomes 10,165,616.
    // Month 2 (28 days): 10,165,616 x 19.5% x 28/365 = 152,066.
    const { interestPaise, segments } = calculateInterest({
      dueDate: "2026-01-01",
      asOfDate: "2026-03-01",
      startingPrincipalPaise: parseMoneyToPaise("100000"),
      partPayments: [],
      rateHistory: FLAT_650,
    });
    expect(segments).toHaveLength(2);
    expect(segments[1].capitalised).toBe(true);
    expect(segments[1].principalPaise).toBe(10_165_616n);
    expect(interestPaise).toBe(165_616n + 152_066n);
  });

  it("worked example: a part-payment reduces principal from its date", () => {
    // 15 days on ₹1,00,000 = 80,137; then 16 days on ₹50,000 = 42,740.
    const { interestPaise } = calculateInterest({
      dueDate: "2026-01-01",
      asOfDate: "2026-02-01",
      startingPrincipalPaise: parseMoneyToPaise("100000"),
      partPayments: [{ date: "2026-01-16", amountPaise: parseMoneyToPaise("50000") }],
      rateHistory: FLAT_650,
    });
    expect(interestPaise).toBe(80_137n + 42_740n);
  });

  it("applies a bank-rate change from its effective date", () => {
    const history: RateHistoryEntry[] = [
      { effectiveFrom: "2020-01-01", bankRatePercent: "6.50", source: "test" },
      { effectiveFrom: "2026-01-16", bankRatePercent: "5.75", source: "test" },
    ];
    const { segments } = calculateInterest({
      dueDate: "2026-01-01",
      asOfDate: "2026-02-01",
      startingPrincipalPaise: parseMoneyToPaise("100000"),
      partPayments: [],
      rateHistory: history,
    });
    expect(segments.map((s) => s.bankRatePercent)).toEqual(["6.50", "5.75"]);
    expect(segments.map((s) => s.annualRatePercent)).toEqual(["19.5", "17.25"]);
  });

  it("charges no interest on or before the due date", () => {
    const { interestPaise } = calculateInterest({
      dueDate: "2026-01-01",
      asOfDate: "2026-01-01",
      startingPrincipalPaise: parseMoneyToPaise("100000"),
      partPayments: [],
      rateHistory: FLAT_650,
    });
    expect(interestPaise).toBe(0n);
  });
});

describe("invoice claim summary", () => {
  it("deducts part-payments, TDS and credit notes from principal", () => {
    const claim = calculateInvoiceClaim(
      {
        invoiceNo: "INV-1",
        buyerName: "Example Buyer Ltd",
        invoiceDate: "2026-01-10",
        acceptanceDate: "2026-01-15",
        agreedPaymentDays: 45,
        amountPaise: parseMoneyToPaise("250000"),
        partPayments: [
          { date: "2026-03-01", amountPaise: parseMoneyToPaise("50000") },
        ],
        tdsPaise: parseMoneyToPaise("2500"),
        creditNotesPaise: parseMoneyToPaise("0"),
      },
      "2026-03-01",
      FLAT_650,
    );
    expect(claim.dueDate).toBe("2026-03-01");
    expect(claim.outstandingPrincipalPaise).toBe(parseMoneyToPaise("197500"));
    expect(claim.interestPaise).toBe(0n);
    expect(claim.totalClaimPaise).toBe(parseMoneyToPaise("197500"));
  });

  it("flags overpayment instead of showing negative principal", () => {
    const claim = calculateInvoiceClaim(
      {
        invoiceNo: "INV-2",
        buyerName: "Example Buyer Ltd",
        invoiceDate: "2026-01-10",
        acceptanceDate: "2026-01-15",
        agreedPaymentDays: 30,
        amountPaise: parseMoneyToPaise("10000"),
        partPayments: [
          { date: "2026-01-20", amountPaise: parseMoneyToPaise("12000") },
        ],
        tdsPaise: 0n,
        creditNotesPaise: 0n,
      },
      "2026-03-01",
      FLAT_650,
    );
    expect(claim.outstandingPrincipalPaise).toBe(0n);
    expect(claim.overpaidPaise).toBe(parseMoneyToPaise("2000"));
  });
});
