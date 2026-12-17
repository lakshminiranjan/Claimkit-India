import ClaimImport from "@/components/claim-import";

const SAMPLE_ROWS = [
  ["SAMPLE-001", "01 Mar 2026", "₹1,97,500.00", "₹8,412.36", "Complete"],
  ["SAMPLE-002", "14 Mar 2026", "₹1,75,000.00", "₹6,930.14", "Acceptance proof, reminder trail"],
];

export default function Home() {
  return (
    <main>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <p className="text-lg font-bold">ClaimKit India</p>
          <a
            href="#tool"
            className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700"
          >
            Prepare a claim pack
          </a>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-4 py-14">
        <h1 className="max-w-3xl text-4xl font-bold leading-tight">
          Buyers pay late. Your claim pack shouldn&apos;t be the hard part.
        </h1>
        <p className="mt-4 max-w-3xl text-lg text-stone-600">
          Micro and small enterprises in India have filed over 2.56 lakh
          delayed-payment applications involving roughly ₹55,244 crore.
          ClaimKit turns your spreadsheet of unpaid invoices into an
          invoice-wise claim pack — outstanding principal, part-payments,
          statutory interest, evidence checklist, missing-document report and
          a chronological summary — ready to support the MSME ODR process.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href="#tool"
            className="rounded-md bg-stone-900 px-5 py-2.5 font-medium text-white hover:bg-stone-700"
          >
            Try the free claim check
          </a>
          <a
            href="/claimkit-invoice-template.csv"
            download
            className="rounded-md border border-stone-300 bg-white px-5 py-2.5 font-medium hover:bg-stone-100"
          >
            Download the CSV template
          </a>
        </div>
        <p className="mt-4 text-sm text-stone-500">
          Runs entirely in your browser. Your invoice data never leaves your
          device.
        </p>
      </section>

      <section className="border-y border-stone-200 bg-white">
        <div className="mx-auto grid max-w-5xl gap-8 px-4 py-12 sm:grid-cols-3">
          <div>
            <p className="font-semibold">1. Import your invoices</p>
            <p className="mt-1 text-sm text-stone-600">
              One CSV row per unpaid invoice: acceptance date, agreed terms,
              part-payments, TDS, credit notes and evidence flags.
            </p>
          </div>
          <div>
            <p className="font-semibold">2. See the full claim</p>
            <p className="mt-1 text-sm text-stone-600">
              Invoice-wise outstanding, interest at 3× the RBI bank rate with
              monthly rests, and an auditable calculation breakdown.
            </p>
          </div>
          <div>
            <p className="font-semibold">3. Fix the gaps first</p>
            <p className="mt-1 text-sm text-stone-600">
              A missing-document report and eligibility warnings tell you what
              to collect before you file on the MSME ODR portal.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="text-2xl font-bold">Sample claim pack preview</h2>
        <p className="mt-2 text-sm text-stone-500">
          Fictional sample data, shown to illustrate the output format.
        </p>
        <div className="mt-4 overflow-x-auto rounded-lg border border-stone-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50">
              <tr>
                <th className="px-4 py-3 font-medium">Invoice</th>
                <th className="px-4 py-3 font-medium">Due date</th>
                <th className="px-4 py-3 font-medium">Outstanding</th>
                <th className="px-4 py-3 font-medium">Interest</th>
                <th className="px-4 py-3 font-medium">Missing documents</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_ROWS.map((row) => (
                <tr key={row[0]} className="border-b border-stone-100">
                  {row.map((cell, i) => (
                    <td key={i} className="px-4 py-3">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border-y border-stone-200 bg-white">
        <div className="mx-auto grid max-w-5xl gap-8 px-4 py-12 sm:grid-cols-2">
          <div className="rounded-lg border border-stone-200 p-6">
            <p className="font-semibold">Free claim check</p>
            <p className="mt-1 text-3xl font-bold">₹0</p>
            <p className="mt-2 text-sm text-stone-600">
              Import your invoices and see outstanding, interest and missing
              documents — right here in your browser.
            </p>
          </div>
          <div className="rounded-lg border border-stone-900 p-6">
            <p className="font-semibold">Claim pack</p>
            <p className="mt-1 text-3xl font-bold">
              ₹999 <span className="text-sm font-normal text-stone-500">to test</span>
            </p>
            <p className="mt-2 text-sm text-stone-600">
              Printable PDF/Excel pack with document index and chronology.
              Pricing is a hypothesis we are validating with MSME owners and
              CAs — export is coming next.
            </p>
          </div>
        </div>
      </section>

      <ClaimImport />

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-8 text-sm text-stone-600">
          <p className="font-semibold text-stone-900">Important</p>
          <p className="mt-1">
            ClaimKit India is a claim <em>preparation</em> aid. It is not legal
            advice, it does not guarantee a successful claim, and it is not a
            replacement for filing on the MSME ODR portal (or the earlier
            Samadhaan process). Calculations are transparent and editable —
            have the methodology reviewed by a CA or lawyer for your case.
          </p>
        </div>
      </footer>
    </main>
  );
}
