import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClaimKit India — MSME delayed-payment claim preparation",
  description:
    "Turn unpaid invoices into an invoice-wise claim pack: outstanding principal, part-payments, statutory interest, evidence checklist and chronology for the MSME ODR process.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
