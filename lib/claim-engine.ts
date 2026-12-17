import Decimal from "decimal.js";

/**
 * ClaimKit India — claim calculation engine.
 *
 * Pure functions only: no I/O, no Date.now(), no floats for money.
 * All money is handled as integer paise (bigint) or Decimal.
 *
 * Documented assumptions (to be reviewed by a CA/lawyer before charging):
 * 1. Due date = acceptance date + agreed payment days, capped at 45 days.
 *    If no agreement is recorded, 15 days is used.
 * 2. Interest accrues for the period after the due date up to and including
 *    the "as of" date, at 3x the RBI bank rate in force, compounded with
 *    monthly rests (capitalised on each monthly anniversary of the due date).
 *    Within a month, interest is pro-rated by actual days / 365.
 * 3. Part-payments reduce outstanding principal from their payment date.
 *    TDS deducted and credit notes reduce principal from the due date
 *    (the CSV template does not capture their dates yet).
 * 4. The bank-rate history below is an editable, versioned starting point.
 *    Always verify against the RBI notification for the relevant period.
 */

export interface RateHistoryEntry {
  /** ISO date (YYYY-MM-DD) from which this bank rate applies. */
  effectiveFrom: string;
  /** RBI bank rate in percent per annum, as a decimal string. */
  bankRatePercent: string;
  /** Free-text source note, e.g. RBI notification reference. */
  source: string;
}

export const RATE_HISTORY_VERSION = "2026-12-17.1";

/** Editable starting point — verify against RBI notifications before relying on it. */
export const DEFAULT_RATE_HISTORY: RateHistoryEntry[] = [
  {
    effectiveFrom: "2025-01-01",
    bankRatePercent: "6.50",
    source: "Placeholder starting rate — verify with RBI notification",
  },
  {
    effectiveFrom: "2026-10-07",
    bankRatePercent: "5.75",
    source: "RBI bank rate as reported Oct 2026 — verify with RBI notification",
  },
];

export interface PartPayment {
  date: string; // YYYY-MM-DD
  amountPaise: bigint;
}

export interface InvoiceInput {
  invoiceNo: string;
  buyerName: string;
  invoiceDate: string;
  acceptanceDate: string;
  /** Agreed credit period in days; null/undefined means no written agreement recorded. */
  agreedPaymentDays?: number | null;
  amountPaise: bigint;
  partPayments: PartPayment[];
  tdsPaise: bigint;
  creditNotesPaise: bigint;
}

export interface InterestSegment {
  from: string;
  to: string;
  days: number;
  principalPaise: bigint;
  bankRatePercent: string;
  annualRatePercent: string; // 3x bank rate
  interestPaise: bigint;
  capitalised: boolean;
}

export interface InvoiceClaim {
  invoiceNo: string;
  dueDate: string;
  appliedPaymentDays: number;
  dueDateAssumption: string;
  invoiceAmountPaise: bigint;
  partPaymentsPaise: bigint;
  tdsPaise: bigint;
  creditNotesPaise: bigint;
  outstandingPrincipalPaise: bigint;
  overpaidPaise: bigint;
  interestPaise: bigint;
  totalClaimPaise: bigint;
  daysOverdue: number;
  segments: InterestSegment[];
}

/** Parse a rupee amount string like "250000" or "1,25,000.50" into integer paise. */
export function parseMoneyToPaise(value: string): bigint {
  const cleaned = value.trim().replace(/,/g, "").replace(/^₹/, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error(`Invalid money amount: "${value}"`);
  }
  const negative = cleaned.startsWith("-");
  const [rupees, paise = ""] = cleaned.replace("-", "").split(".");
  const total = BigInt(rupees) * 100n + BigInt(paise.padEnd(2, "0"));
  return negative ? -total : total;
}

/** Format integer paise as ₹ with Indian digit grouping, e.g. ₹1,25,000.50 */
export function formatINR(paise: bigint): string {
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const rupees = (abs / 100n).toString();
  const remainder = (abs % 100n).toString().padStart(2, "0");
  const grouped = groupIndian(rupees);
  return `${negative ? "-" : ""}₹${grouped}.${remainder}`;
}

function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const parts: string[] = [];
  while (rest.length > 2) {
    parts.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest) parts.unshift(rest);
  return [...parts, last3].join(",");
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function parseISODate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`Invalid date (expected YYYY-MM-DD): "${value}"`);
  }
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    throw new Error(`Invalid calendar date: "${value}"`);
  }
  return date;
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  return toISODate(new Date(parseISODate(iso).getTime() + days * DAY_MS));
}

export function diffDays(fromIso: string, toIso: string): number {
  return Math.round(
    (parseISODate(toIso).getTime() - parseISODate(fromIso).getTime()) / DAY_MS,
  );
}

/** Add calendar months, clamping the day to the target month's length. */
export function addMonths(iso: string, months: number): string {
  const date = parseISODate(iso);
  const day = date.getUTCDate();
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1),
  );
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return toISODate(target);
}

export function deriveDueDate(
  acceptanceDate: string,
  agreedPaymentDays?: number | null,
): { dueDate: string; appliedPaymentDays: number; assumption: string } {
  parseISODate(acceptanceDate);
  if (agreedPaymentDays === null || agreedPaymentDays === undefined) {
    return {
      dueDate: addDays(acceptanceDate, 15),
      appliedPaymentDays: 15,
      assumption:
        "No agreed credit period recorded — 15 days from acceptance used.",
    };
  }
  if (!Number.isInteger(agreedPaymentDays) || agreedPaymentDays < 0) {
    throw new Error(
      `Agreed payment days must be a non-negative integer: ${agreedPaymentDays}`,
    );
  }
  const applied = Math.min(agreedPaymentDays, 45);
  return {
    dueDate: addDays(acceptanceDate, applied),
    appliedPaymentDays: applied,
    assumption:
      agreedPaymentDays > 45
        ? `Agreed ${agreedPaymentDays} days capped at 45 days from acceptance.`
        : `Agreed ${applied} days from acceptance.`,
  };
}

/** Bank rate in force on a date, from a versioned history table. */
export function bankRateOn(
  dateIso: string,
  history: RateHistoryEntry[] = DEFAULT_RATE_HISTORY,
): RateHistoryEntry {
  const sorted = [...history].sort((a, b) =>
    a.effectiveFrom.localeCompare(b.effectiveFrom),
  );
  let current: RateHistoryEntry | undefined;
  for (const entry of sorted) {
    if (entry.effectiveFrom <= dateIso) current = entry;
  }
  if (!current) {
    throw new Error(
      `No bank rate in history on or before ${dateIso}. Add an earlier entry to the rate table.`,
    );
  }
  return current;
}

function interestForSegment(
  principalPaise: bigint,
  annualRatePercent: Decimal,
  days: number,
): bigint {
  if (principalPaise <= 0n || days <= 0) return 0n;
  const interest = new Decimal(principalPaise.toString())
    .mul(annualRatePercent)
    .div(100)
    .mul(days)
    .div(365);
  // Round half-up to the nearest paisa at each capitalisation/segment end.
  return BigInt(interest.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toString());
}

/**
 * Interest at 3x bank rate, monthly rests, on a principal that changes
 * when part-payments land. Returns the total and an auditable breakdown.
 */
export function calculateInterest(params: {
  dueDate: string;
  asOfDate: string;
  startingPrincipalPaise: bigint;
  partPayments: PartPayment[];
  rateHistory?: RateHistoryEntry[];
}): { interestPaise: bigint; segments: InterestSegment[] } {
  const { dueDate, asOfDate } = params;
  const history = params.rateHistory ?? DEFAULT_RATE_HISTORY;
  parseISODate(dueDate);
  parseISODate(asOfDate);
  if (asOfDate <= dueDate || params.startingPrincipalPaise <= 0n) {
    return { interestPaise: 0n, segments: [] };
  }

  // Boundary dates where something changes: monthly rests, part-payments,
  // and bank-rate changes.
  const boundaries = new Set<string>([dueDate, asOfDate]);
  for (let m = 1; ; m++) {
    const rest = addMonths(dueDate, m);
    if (rest >= asOfDate) break;
    boundaries.add(rest);
  }
  const payments = [...params.partPayments]
    .filter((p) => p.date > dueDate && p.date < asOfDate)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const p of payments) boundaries.add(p.date);
  for (const entry of history) {
    if (entry.effectiveFrom > dueDate && entry.effectiveFrom < asOfDate) {
      boundaries.add(entry.effectiveFrom);
    }
  }
  const sortedBoundaries = [...boundaries].sort();

  const restDates = new Set<string>();
  for (let m = 1; ; m++) {
    const rest = addMonths(dueDate, m);
    if (rest > asOfDate) break;
    restDates.add(rest);
  }

  let principal = params.startingPrincipalPaise;
  // Part-payments on or before the due date reduce the starting principal.
  for (const p of params.partPayments) {
    if (p.date <= dueDate) principal -= p.amountPaise;
  }
  if (principal < 0n) principal = 0n;

  let accruedUncapitalised = 0n;
  let totalInterest = 0n;
  const segments: InterestSegment[] = [];

  for (let i = 0; i < sortedBoundaries.length - 1; i++) {
    const from = sortedBoundaries[i];
    const to = sortedBoundaries[i + 1];
    const days = diffDays(from, to);
    if (days <= 0) continue;

    // Capitalise accrued interest at a monthly rest before accruing further.
    let capitalised = false;
    if (from !== dueDate && restDates.has(from) && accruedUncapitalised > 0n) {
      principal += accruedUncapitalised;
      accruedUncapitalised = 0n;
      capitalised = true;
    }
    // Part-payments landing on this boundary reduce principal from here.
    for (const p of payments) {
      if (p.date === from) principal -= p.amountPaise;
    }
    if (principal < 0n) principal = 0n;

    const rate = bankRateOn(from, history);
    const annualRate = new Decimal(rate.bankRatePercent).mul(3);
    const interest = interestForSegment(principal, annualRate, days);
    accruedUncapitalised += interest;
    totalInterest += interest;
    segments.push({
      from,
      to,
      days,
      principalPaise: principal,
      bankRatePercent: rate.bankRatePercent,
      annualRatePercent: annualRate.toString(),
      interestPaise: interest,
      capitalised,
    });
  }

  return { interestPaise: totalInterest, segments };
}

export function calculateInvoiceClaim(
  invoice: InvoiceInput,
  asOfDate: string,
  rateHistory: RateHistoryEntry[] = DEFAULT_RATE_HISTORY,
): InvoiceClaim {
  const { dueDate, appliedPaymentDays, assumption } = deriveDueDate(
    invoice.acceptanceDate,
    invoice.agreedPaymentDays,
  );
  const partPaymentsPaise = invoice.partPayments.reduce(
    (sum, p) => sum + p.amountPaise,
    0n,
  );
  const deductions =
    partPaymentsPaise + invoice.tdsPaise + invoice.creditNotesPaise;
  const outstanding = invoice.amountPaise - deductions;
  const outstandingPrincipalPaise = outstanding > 0n ? outstanding : 0n;
  const overpaidPaise = outstanding < 0n ? -outstanding : 0n;

  // Interest runs on principal net of TDS/credit notes from the due date;
  // part-payments reduce it from their own dates inside calculateInterest.
  const interestBase =
    invoice.amountPaise - invoice.tdsPaise - invoice.creditNotesPaise;
  const { interestPaise, segments } = calculateInterest({
    dueDate,
    asOfDate,
    startingPrincipalPaise: interestBase > 0n ? interestBase : 0n,
    partPayments: invoice.partPayments,
    rateHistory,
  });

  return {
    invoiceNo: invoice.invoiceNo,
    dueDate,
    appliedPaymentDays,
    dueDateAssumption: assumption,
    invoiceAmountPaise: invoice.amountPaise,
    partPaymentsPaise,
    tdsPaise: invoice.tdsPaise,
    creditNotesPaise: invoice.creditNotesPaise,
    outstandingPrincipalPaise,
    overpaidPaise,
    interestPaise,
    totalClaimPaise: outstandingPrincipalPaise + interestPaise,
    daysOverdue: Math.max(0, diffDays(dueDate, asOfDate)),
    segments,
  };
}
