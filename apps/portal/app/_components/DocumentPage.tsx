"use client";

import { useEffect } from "react";
import { DOCUMENT_CSS, renderDocument, type PrintDocument } from "../../../../lib/printDocument";
import { Button } from "./ui";

/** Shows a receipt or invoice with its print button. */
export function DocumentPage({ document: doc, loading, error, missing }: {
  document: PrintDocument | null;
  loading: boolean;
  error: string | null;
  missing: string;
}) {
  // The browser uses the page title as the PDF file name.
  useEffect(() => { if (doc) document.title = doc.number; }, [doc]);

  return (
    <div className="min-h-screen bg-[#e9eef4] px-3 py-7 print:min-h-0 print:bg-white print:p-0" style={{ "--doc-font": "var(--font-sans), 'Segoe UI', sans-serif" } as React.CSSProperties}>
      <style dangerouslySetInnerHTML={{ __html: DOCUMENT_CSS }} />
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-2">
        <button type="button" onClick={() => (window.history.length > 1 ? window.history.back() : window.close())} className="min-h-11 rounded-full border border-[#c9d3df] bg-white px-5 text-sm font-semibold text-[#0b1730] hover:bg-[#f4f7fa]">Back</button>
        <Button variant="primary" disabled={!doc} onClick={() => window.print()}>Print or save as PDF</Button>
      </div>
      {doc
        ? <div dangerouslySetInnerHTML={{ __html: renderDocument(doc) }} />
        : <p role="status" className="mx-auto max-w-[210mm] rounded-3xl bg-white p-8 text-sm text-[#0b1730]">{loading ? "Loading…" : error || missing}</p>}
    </div>
  );
}
