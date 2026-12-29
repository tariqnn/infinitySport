"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { formatDocumentAmount, formatDocumentDate, formatDocumentLabel, type PrintDocument } from "../../../../../lib/printDocument";
import { financeApi } from "../../../lib/portalApi";
import { DocumentPage } from "../../_components/DocumentPage";

type InvoiceLineItem = {
  description?: string | null;
  quantity?: number | null;
  unitPrice?: number | null;
  lineTotal?: number | null;
};

type InvoiceDetail = {
  id: string;
  number?: string | null;
  amount?: number | null;
  amountPaid?: number | null;
  currency?: string | null;
  status?: string | null;
  dueDate?: string | null;
  issuedAt?: string | null;
  description?: string | null;
  clientName?: string | null;
  clientEmail?: string | null;
  clientAddress?: string | null;
  companyName?: string | null;
  companyAddress?: string | null;
  companyEmail?: string | null;
  companyPhone?: string | null;
  lineItems?: InvoiceLineItem[] | null;
  subtotal?: number | null;
  tax?: number | null;
  discount?: number | null;
  note?: string | null;
  notes?: string | null;
  meta?: {
    paymentMethod?: string | null;
    invoiceSource?: string | null;
    descriptionText?: string | null;
  } | null;
  pdfPath?: string | null;
};

function invoiceDocument(invoice: InvoiceDetail): PrintDocument {
  const items = Array.isArray(invoice.lineItems) ? invoice.lineItems : [];
  const itemSubtotal = items.reduce((sum, item) => sum + Number(item?.lineTotal || 0), 0);
  const subtotal = Number(invoice.subtotal ?? (items.length ? itemSubtotal : invoice.amount || 0));
  const tax = Number(invoice.tax || 0);
  const discount = Number(invoice.discount || 0);
  const total = Number(invoice.amount ?? subtotal + tax - discount);
  const paid = Number(invoice.amountPaid || 0);
  const remaining = Math.max(0, total - paid);
  const currency = invoice.currency || "JOD";
  const state = (invoice.status || "").toUpperCase();
  const cancelled = /CANCEL|VOID/.test(state);
  const settled = !cancelled && remaining <= 0;
  // Money taken on the spot (Bookings, Create receipt) is saved as a paid invoice and printed as a receipt.
  const receipt = invoice.meta?.invoiceSource === "RECEIPT" && (settled || cancelled);
  const itemName = invoice.meta?.descriptionText || "Invoice item";

  return {
    title: receipt ? { en: "Payment receipt", ar: "إيصال دفع" } : { en: "Invoice", ar: "فاتورة" },
    number: (receipt ? invoice.number?.replace(/^INV-/, "RCT-") : invoice.number) || (receipt ? "Receipt" : "Invoice"),
    issuedAt: invoice.issuedAt,
    currency,
    status: cancelled
      ? { en: "Cancelled", ar: "ملغاة", tone: "void" }
      : settled
        ? receipt ? { en: "Payment received", ar: "تم الاستلام", tone: "paid" } : { en: "Paid", ar: "مدفوعة", tone: "paid" }
        : state === "DRAFT"
          ? { en: "Draft", ar: "مسودة", tone: "due" }
          : state === "OVERDUE"
            ? { en: "Overdue", ar: "متأخرة", tone: "due" }
            : paid > 0
              ? { en: "Part paid", ar: "مدفوعة جزئياً", tone: "due" }
              : { en: "Not paid", ar: "غير مدفوعة", tone: "due" },
    headline: receipt
      ? { en: "Amount received", ar: "المبلغ المستلم", amount: total }
      : settled || cancelled
      ? { en: "Invoice total", ar: "مجموع الفاتورة", amount: total }
      : { en: "Balance due", ar: "المبلغ المستحق", amount: remaining },
    fields: [
      { ...(receipt ? { en: "Received from", ar: "استلمنا من" } : { en: "Billed to", ar: "إلى" }), value: invoice.clientName || "—", detail: [invoice.clientEmail, invoice.clientAddress].filter(Boolean).join(" · ") },
      ...(receipt ? [] : [{ en: "Due date", ar: "تاريخ الاستحقاق", value: invoice.dueDate ? formatDocumentDate(invoice.dueDate) : "Not set" }]),
      { en: "Issued", ar: "تاريخ الإصدار", value: formatDocumentDate(invoice.issuedAt) },
      { en: "Payment method", ar: "طريقة الدفع", value: invoice.meta?.paymentMethod ? formatDocumentLabel(invoice.meta.paymentMethod) : "Not specified" },
    ],
    lines: items.length
      ? items.map((item) => ({
          title: item.description || itemName,
          detail: item.quantity && item.quantity > 1 ? `${item.quantity} × ${formatDocumentAmount(Number(item.unitPrice || 0))} ${currency}` : null,
          amount: Number(item.lineTotal || 0),
        }))
      : [{ title: itemName, amount: total }],
    totals: receipt ? [{ en: cancelled ? "Cancelled amount" : "Total received", ar: cancelled ? "المبلغ الملغى" : "المجموع المستلم", amount: total, strong: true }] : [
      ...(tax > 0 || discount > 0 ? [{ en: "Subtotal", ar: "المجموع الفرعي", amount: subtotal }] : []),
      ...(tax > 0 ? [{ en: "Tax", ar: "الضريبة", amount: tax }] : []),
      ...(discount > 0 ? [{ en: "Discount", ar: "الخصم", amount: -discount }] : []),
      { en: "Total", ar: "المجموع", amount: total },
      { en: "Paid", ar: "المدفوع", amount: paid },
      { en: "Balance due", ar: "المتبقي", amount: remaining, strong: true },
    ],
    progress: paid > 0 && !cancelled && !receipt ? { paid, total } : null,
    note: invoice.note || invoice.notes || null,
  };
}

export default function InvoicePrintPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    financeApi.invoices
      .get(id)
      .then((row) => setInvoice(row as InvoiceDetail))
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load invoice"))
      .finally(() => setLoading(false));
  }, [id]);

  const doc = useMemo(() => (invoice ? invoiceDocument(invoice) : null), [invoice]);
  return <DocumentPage document={doc} loading={loading} error={error} missing="Invoice not found." />;
}
