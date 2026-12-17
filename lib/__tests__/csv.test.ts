import { describe, expect, it } from "vitest";
import { buildClaimReport, parseInvoiceCsv, TEMPLATE_COLUMNS } from "../csv";

const HEADER = TEMPLATE_COLUMNS.join(",");

const SAMPLE = `${HEADER}
Example Supplier Pvt Ltd,2023-04-01,small,SAMPLE-001,Example Buyer Ltd,29ABCDE1234F1Z5,2026-01-10,2026-01-15,45,250000,2026-03-01:50000,2500,0,N,Y,Y,Y,Y,Y,Sample
Example Supplier Pvt Ltd,2023-04-01,small,SAMPLE-002,Example Buyer Ltd,29ABCDE1234F1Z5,2026-02-05,2026-02-12,30,180000,,0,5000,Y,Y,Y,N,Y,N,Missing docs
`;

describe("CSV import validation", () => {
  it("parses the improved template, including eligibility fields", () => {
    const { rows, errors, missingColumns } = parseInvoiceCsv(SAMPLE);
    expect(missingColumns).toEqual([]);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0].supplierStatus).toBe("small");
    expect(rows[0].buyerGstin).toBe("29ABCDE1234F1Z5");
    expect(rows[0].tdsPaise).toBe(250_000n);
    expect(rows[1].disputeFlag).toBe(true);
    expect(rows[1].evidence.acceptance_proof).toBe(false);
  });

  it("reports missing columns instead of guessing", () => {
    const { missingColumns, rows } = parseInvoiceCsv("invoice_no,buyer_name\nINV-1,Buyer\n");
    expect(rows).toHaveLength(0);
    expect(missingColumns).toContain("acceptance_date");
    expect(missingColumns).toContain("supplier_udyam_reg_date");
  });

  it("reports row-level errors with row numbers and keeps good rows", () => {
    const bad = `${HEADER}
Example Supplier Pvt Ltd,2023-04-01,small,BAD-1,Example Buyer Ltd,,2026-13-40,2026-01-15,45,not-money,,0,0,N,Y,Y,Y,Y,Y,Bad row
Example Supplier Pvt Ltd,2023-04-01,small,OK-1,Example Buyer Ltd,29ABCDE1234F1Z5,2026-01-10,2026-01-15,45,100000,,0,0,N,Y,Y,Y,Y,Y,Good row
`;
    const { rows, errors } = parseInvoiceCsv(bad);
    expect(rows.map((r) => r.invoiceNo)).toEqual(["OK-1"]);
    expect(errors).toHaveLength(1);
    expect(errors[0].rowNumber).toBe(2);
  });

  it("handles quoted fields containing commas", () => {
    const quoted = `${HEADER}
"Supplier, Sons & Co",2023-04-01,micro,INV-9,"Buyer, Ltd",29ABCDE1234F1Z5,2026-01-10,2026-01-15,,100000,,0,0,N,Y,N,Y,Y,N,Note
`;
    const { rows, errors } = parseInvoiceCsv(quoted);
    expect(errors).toEqual([]);
    expect(rows[0].buyerName).toBe("Buyer, Ltd");
    expect(rows[0].agreedPaymentDays).toBeNull();
  });
});

describe("claim report", () => {
  it("builds missing-document report, warnings and chronology", () => {
    const { rows } = parseInvoiceCsv(SAMPLE);
    const report = buildClaimReport(rows, "2026-06-01");
    expect(report.invoices).toHaveLength(2);
    expect(report.invoices[0].missingDocuments).toEqual([]);
    expect(report.invoices[1].missingDocuments).toEqual([
      "Acceptance proof",
      "Reminder trail",
    ]);
    expect(
      report.invoices[1].warnings.some((w) => w.includes("dispute")),
    ).toBe(true);
    expect(report.totalClaimPaise).toBeGreaterThan(report.totalOutstandingPaise);
    const dates = report.chronology.map((c) => c.date);
    expect(dates).toEqual([...dates].sort());
    expect(report.chronology[0].label).toContain("SAMPLE-001");
  });

  it("warns when Udyam registration postdates acceptance", () => {
    const late = `${HEADER}
Late Supplier,2026-02-01,small,INV-L,Example Buyer Ltd,29ABCDE1234F1Z5,2026-01-10,2026-01-15,45,100000,,0,0,N,Y,Y,Y,Y,Y,Late registration
`;
    const { rows } = parseInvoiceCsv(late);
    const report = buildClaimReport(rows, "2026-06-01");
    expect(
      report.invoices[0].warnings.some((w) => w.includes("after the acceptance")),
    ).toBe(true);
  });
});
