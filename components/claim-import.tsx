"use client";

import { useMemo, useState } from "react";
import {
  DEFAULT_RATE_HISTORY,
  RATE_HISTORY_VERSION,
  formatINR,
  type RateHistoryEntry,
} from "@/lib/claim-engine";
import { buildClaimReport, parseInvoiceCsv } from "@/lib/csv";

const SAMPLE_CSV = `supplier_name,supplier_udyam_reg_date,supplier_status,invoice_no,buyer_name,buyer_gstin,invoice_date,acceptance_date,agreed_payment_days,invoice_amount_inr,part_payments,tds_deducted_inr,credit_notes_inr,dispute_flag,po_or_work_order,delivery_proof,acceptance_proof,ledger_entry,reminder_trail,notes
Example Supplier Pvt Ltd,2023-04-01,small,SAMPLE-001,Example Buyer Ltd,29ABCDE1234F1Z5,2026-01-10,2026-01-15,45,250000,2026-03-01:50000,2500,0,N,Y,Y,Y,Y,Y,Fictional sample
Example Supplier Pvt Ltd,2023-04-01,small,SAMPLE-002,Example Buyer Ltd,29ABCDE1234F1Z5,2026-02-05,2026-02-12,30,180000,,0,5000,Y,Y,Y,N,Y,N,Fictional sample
`;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function ClaimImport() {
  const [csvText, setCsvText] = useState("");
  const [asOfDate, setAsOfDate] = useState(todayIso());
  const [rateHistory, setRateHistory] =
    useState<RateHistoryEntry[]>(DEFAULT_RATE_HISTORY);

  const parsed = useMemo(
    () => (csvText.trim() ? parseInvoiceCsv(csvText) : null),
    [csvText],
  );
  const report = useMemo(() => {
    if (!parsed || parsed.rows.length === 0) return null;
    try {
      return buildClaimReport(parsed.rows, asOfDate, rateHistory);
    } catch {
      return null;
    }
  }, [parsed, asOfDate, rateHistory]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setCsvText(await file.text());
  }

  function updateRate(index: number, patch: Partial<RateHistoryEntry>) {
    setRateHistory((prev) =>
      prev.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)),
    );
  }

  return (
    <section id="tool" className="mx-auto max-w-5xl px-4 py-12">
      <h2 className="text-2xl font-bold">Prepare your claim pack</h2>
      <p className="mt-2 text-stone-600">
        Everything runs in your browser — your invoice data never leaves this
        device. Download the template, fill one row per unpaid invoice, then
        import it here.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <a
          href="/claimkit-invoice-template.csv"
          download
          className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700"
        >
          Download CSV template
        </a>
        <label className="cursor-pointer rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium hover:bg-stone-100">
          Import CSV file
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>
        <button
          type="button"
          onClick={() => setCsvText(SAMPLE_CSV)}
          className="rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium hover:bg-stone-100"
        >
          Load sample data
        </button>
        <label className="text-sm text-stone-600">
          Interest as of{" "}
          <input
            type="date"
            value={asOfDate}
            onChange={(e) => setAsOfDate(e.target.value)}
            className="rounded-md border border-stone-300 bg-white px-2 py-1.5"
          />
        </label>
      </div>

      <textarea
        value={csvText}
        onChange={(e) => setCsvText(e.target.value)}
        placeholder="…or paste your CSV here"
        rows={6}
        className="mt-4 w-full rounded-md border border-stone-300 bg-white p-3 font-mono text-xs"
      />

      <details className="mt-4 rounded-md border border-stone-200 bg-white p-4">
        <summary className="cursor-pointer text-sm font-medium">
          RBI bank-rate history (editable, version {RATE_HISTORY_VERSION})
        </summary>
        <p className="mt-2 text-xs text-stone-500">
          Interest is charged at 3× the bank rate in force, compounded with
          monthly rests. Verify these rates against RBI notifications for your
          claim period and edit if needed.
        </p>
        <div className="mt-3 space-y-2">
          {rateHistory.map((entry, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
              <input
                type="date"
                value={entry.effectiveFrom}
                onChange={(e) => updateRate(i, { effectiveFrom: e.target.value })}
                className="rounded-md border border-stone-300 px-2 py-1"
              />
              <input
                value={entry.bankRatePercent}
                onChange={(e) => updateRate(i, { bankRatePercent: e.target.value })}
                className="w-20 rounded-md border border-stone-300 px-2 py-1"
                aria-label="Bank rate percent"
              />
              <span className="text-stone-500">% bank rate</span>
              <input
                value={entry.source}
                onChange={(e) => updateRate(i, { source: e.target.value })}
                className="min-w-48 flex-1 rounded-md border border-stone-300 px-2 py-1"
                aria-label="Rate source note"
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              setRateHistory((prev) => [
                ...prev,
                { effectiveFrom: todayIso(), bankRatePercent: "6.50", source: "" },
              ])
            }
            className="text-sm font-medium text-stone-700 underline"
          >
            Add rate entry
          </button>
        </div>
      </details>

      {parsed && parsed.missingColumns.length > 0 && (
        <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">Missing columns — use the template above.</p>
          <p className="mt-1 font-mono text-xs">
            {parsed.missingColumns.join(", ")}
          </p>
        </div>
      )}

      {parsed && parsed.errors.length > 0 && (
        <div className="mt-6 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">
            {parsed.errors.length} row(s) could not be read:
          </p>
          <ul className="mt-1 list-disc pl-5">
            {parsed.errors.map((e) => (
              <li key={e.rowNumber}>
                Row {e.rowNumber}: {e.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {report && (
        <div className="mt-8 space-y-8">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-stone-200 bg-white p-4">
              <p className="text-xs uppercase tracking-wide text-stone-500">
                Outstanding principal
              </p>
              <p className="mt-1 text-xl font-bold">
                {formatINR(report.totalOutstandingPaise)}
              </p>
            </div>
            <div className="rounded-lg border border-stone-200 bg-white p-4">
              <p className="text-xs uppercase tracking-wide text-stone-500">
                Interest to {asOfDate}
              </p>
              <p className="mt-1 text-xl font-bold">
                {formatINR(report.totalInterestPaise)}
              </p>
            </div>
            <div className="rounded-lg border border-stone-900 bg-stone-900 p-4 text-white">
              <p className="text-xs uppercase tracking-wide text-stone-300">
                Total claim
              </p>
              <p className="mt-1 text-xl font-bold">
                {formatINR(report.totalClaimPaise)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50">
                <tr>
                  <th className="px-4 py-3 font-medium">Invoice</th>
                  <th className="px-4 py-3 font-medium">Due date</th>
                  <th className="px-4 py-3 font-medium">Outstanding</th>
                  <th className="px-4 py-3 font-medium">Interest</th>
                  <th className="px-4 py-3 font-medium">Total</th>
                  <th className="px-4 py-3 font-medium">Missing documents</th>
                </tr>
              </thead>
              <tbody>
                {report.invoices.map(({ row, claim, missingDocuments, warnings }) => (
                  <tr key={row.invoiceNo} className="border-b border-stone-100 align-top">
                    <td className="px-4 py-3">
                      <span className="font-medium">{row.invoiceNo}</span>
                      <br />
                      <span className="text-stone-500">{row.buyerName}</span>
                      {warnings.length > 0 && (
                        <ul className="mt-1 list-disc pl-4 text-xs text-amber-700">
                          {warnings.map((w) => (
                            <li key={w}>{w}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {claim.dueDate}
                      <br />
                      <span className="text-xs text-stone-500">
                        {claim.daysOverdue} days overdue
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {formatINR(claim.outstandingPrincipalPaise)}
                    </td>
                    <td className="px-4 py-3">{formatINR(claim.interestPaise)}</td>
                    <td className="px-4 py-3 font-medium">
                      {formatINR(claim.totalClaimPaise)}
                    </td>
                    <td className="px-4 py-3">
                      {missingDocuments.length === 0 ? (
                        <span className="text-emerald-700">Complete</span>
                      ) : (
                        <span className="text-red-700">
                          {missingDocuments.join(", ")}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border border-stone-200 bg-white p-4">
            <h3 className="font-semibold">Chronological summary</h3>
            <ol className="mt-3 space-y-1 text-sm">
              {report.chronology.map((event, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-24 shrink-0 font-mono text-stone-500">
                    {event.date}
                  </span>
                  <span>{event.label}</span>
                </li>
              ))}
            </ol>
          </div>

          <p className="text-xs text-stone-500">
            Assumptions: due date is acceptance + agreed days (capped at 45;
            15 days if no agreement recorded). Interest at 3× RBI bank rate,
            monthly rests, pro-rated by actual days/365 within a month.
            Part-payments reduce principal from their payment date; TDS and
            credit notes reduce principal from the due date. Have the
            methodology reviewed by a CA/lawyer before relying on it.
          </p>
        </div>
      )}
    </section>
  );
}
