import {
  calculateInvoiceClaim,
  parseISODate,
  parseMoneyToPaise,
  type InvoiceClaim,
  type InvoiceInput,
  type RateHistoryEntry,
} from "./claim-engine";

export const TEMPLATE_COLUMNS = [
  "supplier_name",
  "supplier_udyam_reg_date",
  "supplier_status",
  "invoice_no",
  "buyer_name",
  "buyer_gstin",
  "invoice_date",
  "acceptance_date",
  "agreed_payment_days",
  "invoice_amount_inr",
  "part_payments",
  "tds_deducted_inr",
  "credit_notes_inr",
  "dispute_flag",
  "po_or_work_order",
  "delivery_proof",
  "acceptance_proof",
  "ledger_entry",
  "reminder_trail",
  "notes",
] as const;

export const EVIDENCE_FIELDS = [
  { key: "po_or_work_order", label: "Purchase / work order" },
  { key: "delivery_proof", label: "Delivery proof" },
  { key: "acceptance_proof", label: "Acceptance proof" },
  { key: "ledger_entry", label: "Ledger entry" },
  { key: "reminder_trail", label: "Reminder trail" },
] as const;

export type EvidenceKey = (typeof EVIDENCE_FIELDS)[number]["key"];

export interface InvoiceRow extends InvoiceInput {
  rowNumber: number;
  supplierName: string;
  supplierUdyamRegDate: string;
  supplierStatus: string;
  buyerGstin: string;
  disputeFlag: boolean;
  evidence: Record<EvidenceKey, boolean>;
  notes: string;
}

export interface RowError {
  rowNumber: number;
  message: string;
}

export interface ParsedCsv {
  rows: InvoiceRow[];
  errors: RowError[];
  missingColumns: string[];
}

/** Minimal RFC-4180-style CSV parser (quotes, commas, CRLF). */
export function parseCsvText(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

function parseYesNo(value: string, column: string): boolean {
  const v = value.trim().toLowerCase();
  if (["y", "yes", "true", "1"].includes(v)) return true;
  if (["n", "no", "false", "0", ""].includes(v)) return false;
  throw new Error(`${column} must be Y or N, got "${value}"`);
}

export function parseInvoiceCsv(text: string): ParsedCsv {
  const table = parseCsvText(text);
  if (table.length === 0) {
    return { rows: [], errors: [{ rowNumber: 1, message: "File is empty." }], missingColumns: [...TEMPLATE_COLUMNS] };
  }
  const header = table[0].map((h) => h.trim().toLowerCase());
  const missingColumns = TEMPLATE_COLUMNS.filter((c) => !header.includes(c));
  if (missingColumns.length > 0) {
    return { rows: [], errors: [], missingColumns };
  }
  const col = (name: string) => header.indexOf(name);

  const rows: InvoiceRow[] = [];
  const errors: RowError[] = [];

  for (let r = 1; r < table.length; r++) {
    const cells = table[r];
    const rowNumber = r + 1;
    const get = (name: string) => (cells[col(name)] ?? "").trim();
    try {
      const invoiceNo = get("invoice_no");
      if (!invoiceNo) throw new Error("invoice_no is required");
      const buyerName = get("buyer_name");
      if (!buyerName) throw new Error("buyer_name is required");

      const invoiceDate = get("invoice_date");
      const acceptanceDate = get("acceptance_date");
      parseISODate(invoiceDate);
      parseISODate(acceptanceDate);
      const udyamDate = get("supplier_udyam_reg_date");
      if (udyamDate) parseISODate(udyamDate);

      const agreedRaw = get("agreed_payment_days");
      let agreedPaymentDays: number | null = null;
      if (agreedRaw !== "") {
        agreedPaymentDays = Number(agreedRaw);
        if (!Number.isInteger(agreedPaymentDays) || agreedPaymentDays < 0) {
          throw new Error(`agreed_payment_days must be a non-negative whole number, got "${agreedRaw}"`);
        }
      }

      const amountPaise = parseMoneyToPaise(get("invoice_amount_inr"));
      if (amountPaise <= 0n) throw new Error("invoice_amount_inr must be positive");

      const partPayments = get("part_payments")
        ? get("part_payments").split(";").map((part) => {
            const [date, amount] = part.split(":").map((s) => s.trim());
            if (!date || !amount) {
              throw new Error(`part_payments entry "${part}" must look like YYYY-MM-DD:amount`);
            }
            parseISODate(date);
            return { date, amountPaise: parseMoneyToPaise(amount) };
          })
        : [];

      const tdsRaw = get("tds_deducted_inr");
      const creditRaw = get("credit_notes_inr");

      const evidence = Object.fromEntries(
        EVIDENCE_FIELDS.map(({ key }) => [key, parseYesNo(get(key), key)]),
      ) as Record<EvidenceKey, boolean>;

      rows.push({
        rowNumber,
        supplierName: get("supplier_name"),
        supplierUdyamRegDate: udyamDate,
        supplierStatus: get("supplier_status").toLowerCase(),
        invoiceNo,
        buyerName,
        buyerGstin: get("buyer_gstin"),
        invoiceDate,
        acceptanceDate,
        agreedPaymentDays,
        amountPaise,
        partPayments,
        tdsPaise: tdsRaw ? parseMoneyToPaise(tdsRaw) : 0n,
        creditNotesPaise: creditRaw ? parseMoneyToPaise(creditRaw) : 0n,
        disputeFlag: parseYesNo(get("dispute_flag"), "dispute_flag"),
        evidence,
        notes: get("notes"),
      });
    } catch (err) {
      errors.push({
        rowNumber,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return { rows, errors, missingColumns: [] };
}

export interface InvoiceReport {
  row: InvoiceRow;
  claim: InvoiceClaim;
  missingDocuments: string[];
  warnings: string[];
}

export interface ClaimReport {
  invoices: InvoiceReport[];
  totalOutstandingPaise: bigint;
  totalInterestPaise: bigint;
  totalClaimPaise: bigint;
  chronology: { date: string; label: string }[];
}

export function buildClaimReport(
  rows: InvoiceRow[],
  asOfDate: string,
  rateHistory?: RateHistoryEntry[],
): ClaimReport {
  const invoices = rows.map((row) => {
    const claim = calculateInvoiceClaim(row, asOfDate, rateHistory);
    const missingDocuments = EVIDENCE_FIELDS.filter(
      ({ key }) => !row.evidence[key],
    ).map(({ label }) => label);

    const warnings: string[] = [];
    if (row.supplierStatus === "medium") {
      warnings.push(
        "Supplier is marked 'medium' — delayed-payment protection generally covers micro and small enterprises only.",
      );
    } else if (!["micro", "small"].includes(row.supplierStatus)) {
      warnings.push(
        `Supplier status "${row.supplierStatus || "(blank)"}" is not micro/small — check eligibility.`,
      );
    }
    if (!row.supplierUdyamRegDate) {
      warnings.push("Udyam registration date missing — eligibility cannot be checked.");
    } else if (row.supplierUdyamRegDate > row.acceptanceDate) {
      warnings.push(
        "Udyam registration date is after the acceptance date — this can weaken or defeat a claim.",
      );
    }
    if (row.disputeFlag) {
      warnings.push(
        "Buyer dispute flagged — keep the written objection and your reply with the evidence pack.",
      );
    }
    if (!row.buyerGstin) {
      warnings.push("Buyer GSTIN missing — needed for filing details.");
    }
    if (claim.overpaidPaise > 0n) {
      warnings.push("Payments/TDS/credit notes exceed the invoice amount — check the figures.");
    }

    return { row, claim, missingDocuments, warnings };
  });

  const chronology: { date: string; label: string }[] = [];
  for (const { row, claim } of invoices) {
    chronology.push({
      date: row.invoiceDate,
      label: `Invoice ${row.invoiceNo} raised on ${row.buyerName}`,
    });
    chronology.push({
      date: row.acceptanceDate,
      label: `Goods/services for ${row.invoiceNo} accepted`,
    });
    chronology.push({
      date: claim.dueDate,
      label: `Payment for ${row.invoiceNo} fell due (${claim.dueDateAssumption})`,
    });
    for (const p of row.partPayments) {
      chronology.push({
        date: p.date,
        label: `Part-payment received against ${row.invoiceNo}`,
      });
    }
  }
  chronology.sort((a, b) => a.date.localeCompare(b.date));

  return {
    invoices,
    totalOutstandingPaise: invoices.reduce(
      (s, i) => s + i.claim.outstandingPrincipalPaise,
      0n,
    ),
    totalInterestPaise: invoices.reduce((s, i) => s + i.claim.interestPaise, 0n),
    totalClaimPaise: invoices.reduce((s, i) => s + i.claim.totalClaimPaise, 0n),
    chronology,
  };
}
