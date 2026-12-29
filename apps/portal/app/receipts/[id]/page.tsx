"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { formatDocumentLabel, type PrintDocument } from "../../../../../lib/printDocument";
import { receiptsApi, type PackageRegistrationRow, type ReceiptRow } from "../../../lib/portalApi";
import { DocumentPage } from "../../_components/DocumentPage";

type ReceiptDetail = ReceiptRow & {
  status?: string | null;
  registration?: PackageRegistrationRow | null;
  transactionId?: string | null;
};

function formatPaymentMonth(value: string | null | undefined) {
  if (!value) return "—";
  const parsed = new Date(`${value}-01T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

function receiptDocument(receipt: ReceiptDetail): PrintDocument {
  const amount = receipt.amountPaid ?? 0;
  const cancelled = Boolean(receipt.voidedAt) || receipt.status === "VOIDED";
  const price = receipt.registration?.finalPriceJod;
  // Without the season's total there is no honest balance to show, only this payment.
  const collected = receipt.registration?.collected;
  const paidToDate = typeof collected === "number" ? collected : amount;
  const remaining = typeof price === "number" && typeof collected === "number" ? Math.max(0, price - collected) : null;
  const showBalance = !cancelled && remaining !== null && (remaining > 0 || paidToDate !== amount);
  const contact = [receipt.personPhone, receipt.registration?.customerEmail].filter(Boolean).join(" · ");

  return {
    title: { en: "Payment receipt", ar: "إيصال دفع" },
    number: receipt.receiptId,
    issuedAt: receipt.dateTimeIssued,
    status: cancelled
      ? { en: "Cancelled", ar: "ملغى", tone: "void" }
      : { en: "Payment received", ar: "تم الاستلام", tone: "paid" },
    headline: { en: "Amount received", ar: "المبلغ المستلم", amount },
    fields: [
      { en: "Received from", ar: "استلمنا من", value: receipt.personName, detail: contact },
      { en: "Program", ar: "البرنامج", value: receipt.packageName || receipt.registration?.packageName || "Program" },
      { en: "Paid for", ar: "عن شهر", value: formatPaymentMonth(receipt.paymentPeriodKey) },
      { en: "Payment method", ar: "طريقة الدفع", value: formatDocumentLabel(receipt.paymentMethod), detail: receipt.transactionId ? `Reference ${receipt.transactionId}` : null },
    ],
    lines: [{ title: "Registration payment", detail: receipt.packageName || receipt.registration?.packageName, amount }],
    totals: showBalance
      ? [
          { en: "This payment", ar: "هذه الدفعة", amount },
          { en: "Paid to date", ar: "المدفوع حتى الآن", amount: paidToDate },
          { en: "Remaining", ar: "المتبقي", amount: remaining ?? 0, strong: true },
        ]
      : [{ en: cancelled ? "Cancelled amount" : "Total received", ar: cancelled ? "المبلغ الملغى" : "المجموع المستلم", amount, strong: true }],
    progress: showBalance && typeof price === "number" ? { paid: paidToDate, total: price } : null,
    note: cancelled ? "This receipt was cancelled and is not proof of payment.\nتم إلغاء هذا الإيصال ولا يُعتبر إثباتاً للدفع." : null,
  };
}

export default function ReceiptPrintPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptDetail | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    receiptsApi
      .get(id)
      .then((row) => setReceipt(row as ReceiptDetail))
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load receipt"))
      .finally(() => setLoading(false));
  }, [id]);

  const doc = useMemo(() => (receipt ? receiptDocument(receipt) : null), [receipt]);
  return <DocumentPage document={doc} loading={loading} error={error} missing="Receipt not found." />;
}
