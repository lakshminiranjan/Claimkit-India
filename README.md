# ClaimKit India

Invoice-wise MSME delayed-payment **claim preparation** utility for India.

Import a spreadsheet of unpaid invoices and get:

- Invoice-wise outstanding summary (part-payments, TDS, credit notes)
- Interest at 3× the RBI bank rate, compounded with monthly rests, from an
  editable, versioned rate-history table
- Evidence checklist per invoice and a missing-document report
- Eligibility warnings (Udyam registration date, micro/small status, disputes)
- Chronological claim summary

Everything runs in the browser — invoice data never leaves the user's device.

> ClaimKit is a preparation aid, not legal advice. It does not guarantee a
> successful claim and is not a replacement for filing on the MSME ODR portal
> (or the earlier Samadhaan process). Have the calculation methodology
> reviewed by a CA/lawyer before relying on it.

## Stack

- Next.js + TypeScript + Tailwind CSS (shadcn-style components, hand-rolled)
- Supabase (free tier) planned for accounts/saved packs — not wired yet
- Vercel for deployment, Razorpay for payments — later phases

No real keys are committed. `.env*` files are git-ignored except the
names-only `.env.example`.

## Develop

```bash
npm install
npm run dev
npm test        # Vitest unit tests for the claim engine and CSV import
npm run build   # production build
```

## Calculation assumptions (review before charging customers)

1. Due date = acceptance date + agreed payment days, capped at 45 days;
   15 days if no agreement is recorded.
2. Interest accrues after the due date up to the "as of" date at 3× the RBI
   bank rate in force, capitalised on monthly rests, pro-rated by actual
   days/365 within a month.
3. Part-payments reduce principal from their payment date; TDS and credit
   notes reduce principal from the due date (their dates are not captured yet).
4. Money is integer paise / Decimal throughout — never floats.
5. The bundled bank-rate history is an editable starting point; verify
   against RBI notifications for the claim period.

## CSV template

Download from the app, or use `public/claimkit-invoice-template.csv`.
One row per invoice, including supplier Udyam registration date, micro/small
status, buyer GSTIN, TDS deducted, credit notes, dispute flag and Y/N
evidence columns (PO/work order, delivery proof, acceptance proof, ledger
entry, reminder trail).

## TODO (next phases)

- [ ] PDF and Excel export of the claim pack
- [ ] Razorpay payment gate for the ₹999 claim pack (price to validate)
- [ ] Supabase auth + saved claim packs (minimal stored data)
- [ ] CA/lawyer review of the calculation methodology
- [ ] Validate with 5 MSME owners and 5 CAs; try to pre-sell the first pack
- [ ] Confirm current ODR portal document requirements before marketing claims
