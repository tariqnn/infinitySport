import { isWholeDay } from "./ammanTime";

/** One design for every receipt and invoice, on screen, on paper and as a PDF. */

export type DocumentText = { en: string; ar: string };
export type DocumentField = DocumentText & { value: string; detail?: string | null };
export type DocumentLine = { title: string; detail?: string | null; amount: number };
export type DocumentTotal = DocumentText & { amount: number; strong?: boolean };

export type PrintDocument = {
  title: DocumentText;
  number: string;
  issuedAt: string | null | undefined;
  status: DocumentText & { tone: "paid" | "due" | "void" };
  headline: DocumentText & { amount: number };
  currency?: string | null;
  fields: DocumentField[];
  lines: DocumentLine[];
  totals: DocumentTotal[];
  progress?: { paid: number; total: number } | null;
  note?: string | null;
  thanks?: DocumentText;
};

export const DOCUMENT_COMPANY = {
  name: "Infinity Sports",
  address: "Shmeisani, Princess Alia College, Amman",
  addressAr: "الشميساني، كلية الأميرة عالية، عمّان",
  email: "infinitysportsacademyjo@gmail.com",
  phone: "+962 7 9624 4059",
};

const LOGO_PATH = "/document-logo.png";

export function escapeDocumentText(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

const text = escapeDocumentText;

export function formatDocumentAmount(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const digits = Number.isInteger(safe) ? 0 : 2;
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })
    .format(safe)
    .replace("-", "−");
}

function formatHours(hours: number): string {
  return `${Number(hours.toFixed(2))} ${hours === 1 ? "hour" : "hours"}`;
}

export function formatDocumentDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Amman",
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime && !isWholeDay(date) ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  }).format(date);
}

/** "29 Dec 2026, 3:00 pm to 4:30 pm", always in Amman time. */
export function formatDocumentWhen(start: string, end: string): string {
  const time = (value: string) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Amman", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(value));
  return `${formatDocumentDate(start)}, ${time(start)} to ${time(end)}`;
}

/** "BANK_TRANSFER" becomes "Bank transfer"; names people typed stay as they are. */
export function formatDocumentLabel(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "—";
  if (/^cliq$/i.test(raw)) return "CliQ";
  if (!/^[A-Z][A-Z_ ]+$/.test(raw)) return raw;
  const words = raw.replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const ARABIC_WORDS: Record<string, string> = {
  cash: "نقداً", card: "بطاقة", online: "دفع إلكتروني", transfer: "حوالة", "bank transfer": "حوالة بنكية", cheque: "شيك", check: "شيك", cliq: "كليك", other: "أخرى",
  "not specified": "غير محدد", "not set": "غير محدد", "not selected": "غير محدد", customer: "عميل",
  "court booking": "حجز ملعب", "court booking payment": "دفعة حجز ملعب", "court booking refund": "استرداد حجز ملعب", "registration payment": "دفعة اشتراك", discount: "خصم", "invoice item": "بند الفاتورة",
  "basketball 5x5": "كرة سلة 5×5", "basketball ac": "كرة سلة (صالة مكيفة)", "basketball 3x3": "كرة سلة 3×3", basketball: "كرة سلة", volleyball: "كرة طائرة", "basketball/volleyball": "كرة سلة / طائرة", padel: "بادل", "padel court": "ملعب البادل", gymnastics: "جمباز", football: "كرة قدم",
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ARABIC_MONTHS = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"];
const arabicMonth = (name: string) => ARABIC_MONTHS[MONTHS.indexOf(name.slice(0, 3))];
const arabicHours = (count: string) => (count === "1" ? "ساعة واحدة" : count === "2" ? "ساعتان" : `${count} ${Number(count) >= 3 && Number(count) <= 10 && !count.includes(".") ? "ساعات" : "ساعة"}`);

/** The Arabic for words, dates and times the portal writes itself. Empty for names and anything staff typed. */
export function documentArabic(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  const word = ARABIC_WORDS[raw.toLowerCase().replace(/×/g, "x").replace(/\s*\/\s*/g, "/")];
  if (word) return word;
  const date = /^(\d{1,2}) ([A-Z][a-z]{2,3}) (\d{4})(?:, (\d{1,2}:\d{2}) ?([ap])m to (\d{1,2}:\d{2}) ?([ap])m)?$/i.exec(raw);
  if (date && arabicMonth(date[2])) {
    const half = (letter: string) => (letter.toLowerCase() === "a" ? "صباحاً" : "مساءً");
    return `${date[1]} ${arabicMonth(date[2])} ${date[3]}${date[4] ? `، من ${date[4]} ${half(date[5])} إلى ${date[6]} ${half(date[7])}` : ""}`;
  }
  const month = /^([A-Z][a-z]+) (\d{4})$/.exec(raw);
  if (month && arabicMonth(month[1])) return `${arabicMonth(month[1])} ${month[2]}`;
  const hours = /^([\d.]+) hours?(?: at ([\d,.]+) JOD an hour)?$/.exec(raw);
  if (hours) return `${arabicHours(hours[1])}${hours[2] ? ` بسعر ${hours[2]} دينار للساعة` : ""}`;
  return "";
}

/** Staff can give a description in both languages; it is kept in one field as "English / Arabic". */
export const joinDocumentText = (english: string, arabicText: string) => [english.trim(), arabicText.trim()].filter(Boolean).join(" / ");
function inBoth(value: string | null | undefined): { main: string; ar: string } {
  const raw = (value ?? "").trim();
  const typed = /^([^\u0600-\u06ff]*[^\s\u0600-\u06ff]) \/ ([^/]*[\u0600-\u06ff].*)$/.exec(raw);
  return typed ? { main: typed[1], ar: typed[2] } : { main: raw, ar: documentArabic(raw) };
}
const arabicSpan = (value: string) => (value ? `<span class="ar" lang="ar" dir="rtl">${escapeDocumentText(value)}</span>` : "");

export const DOCUMENT_CSS = `
.inf-doc,.inf-doc *{box-sizing:border-box}
.inf-doc{--ink:#0b1730;--soft:#5a6880;--line:#e4eaf1;--tile:#f4f7fa;width:100%;max-width:210mm;margin:0 auto;padding:14mm;background:#fff;color:var(--ink);font-family:var(--doc-font,"Segoe UI",system-ui,Tahoma,Arial,sans-serif);font-size:14px;line-height:1.45;border-radius:28px;box-shadow:0 24px 70px rgba(11,23,48,.12);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.inf-doc p,.inf-doc h1,.inf-doc h2,.inf-doc dl,.inf-doc dd,.inf-doc dt{margin:0;padding:0}
.inf-doc [lang=ar]{font-family:"Segoe UI","Geeza Pro","Noto Sans Arabic",Tahoma,Arial,sans-serif;font-weight:500;letter-spacing:0;text-transform:none}
.inf-doc .d-top{display:flex;align-items:center;justify-content:space-between;gap:24px}
.inf-doc .d-top img{display:block;height:84px;width:auto}
.inf-doc .d-id{text-align:right;min-width:0}
.inf-doc .d-id h1{font-size:22px;font-weight:700;letter-spacing:-.02em;line-height:1.2}
.inf-doc .d-id h1 [lang=ar]{margin-left:8px;color:var(--soft);font-size:18px}
.inf-doc .d-id p{margin-top:5px;color:var(--soft);font-size:13px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.inf-doc .d-hero{position:relative;overflow:hidden;margin-top:26px;padding:28px 30px 26px;border-radius:24px;color:#fff;background:linear-gradient(112deg,#0a1836 0%,#12377f 58%,#1a8f9c 100%)}
.inf-doc .d-hero svg.court{position:absolute;right:-34px;top:-46px;width:330px;height:330px;opacity:.17}
.inf-doc .d-hero>div{position:relative;display:flex;align-items:flex-start;justify-content:space-between;gap:18px}
.inf-doc .d-label{font-size:13px;font-weight:600;color:rgba(255,255,255,.82)}
.inf-doc .d-label [lang=ar]{margin-left:9px}
.inf-doc .d-amount{display:flex;align-items:baseline;gap:10px;margin-top:12px;font-size:66px;font-weight:700;line-height:1;letter-spacing:-.045em;font-variant-numeric:tabular-nums}
.inf-doc .d-amount small{font-size:21px;font-weight:600;letter-spacing:0;color:rgba(255,255,255,.82)}
.inf-doc .d-pill{display:inline-flex;align-items:center;gap:7px;padding:7px 13px 7px 10px;border-radius:99px;background:#fff;color:#0b6b57;font-size:13px;font-weight:700;white-space:nowrap}
.inf-doc .d-pill svg{width:16px;height:16px}
.inf-doc[data-tone=due] .d-pill{color:#9a5200}
.inf-doc[data-tone=void] .d-pill{color:#b3202c}
.inf-doc[data-tone=void] .d-hero{background:linear-gradient(112deg,#2b3342,#5d6879)}
.inf-doc[data-tone=void] .d-amount b{text-decoration:line-through;text-decoration-thickness:4px}
.inf-doc .d-amount b{font-weight:inherit}
.inf-doc .d-bar{position:relative;margin-top:20px;height:8px;border-radius:9px;background:rgba(255,255,255,.22);overflow:hidden}
.inf-doc .d-bar i{display:block;height:100%;border-radius:9px;background:#6ff0d8}
.inf-doc .d-progress{position:relative;margin-top:8px;font-size:12.5px;color:rgba(255,255,255,.85);font-variant-numeric:tabular-nums}
.inf-doc .d-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:10px}
.inf-doc .d-grid>div{padding:15px 18px 16px;border-radius:18px;background:var(--tile);break-inside:avoid}
.inf-doc .d-grid dt{display:flex;justify-content:space-between;gap:10px;color:var(--soft);font-size:12px;font-weight:600}
.inf-doc .d-grid dd{margin-top:6px;font-size:16.5px;font-weight:650;letter-spacing:-.01em;line-height:1.3;overflow-wrap:anywhere;unicode-bidi:plaintext;text-align:left}
.inf-doc .d-grid dd[lang=ar],.inf-doc .d-row strong[lang=ar]{font-weight:650}
.inf-doc .d-grid dd .pair{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:2px 14px}
.inf-doc .d-grid dd .ar{margin-left:auto;text-align:right;font-size:15.5px;font-weight:650}
.inf-doc .d-row strong .ar{margin-left:9px;color:var(--soft);display:inline-block}.inf-doc .d-row small .ar{margin-left:7px}
.inf-doc .d-progress .ar,.inf-doc .d-amount .ar{margin-left:9px}
.inf-doc .d-foot p:last-child [lang=ar]{display:block}
.inf-doc .d-grid dd small{display:block;margin-top:3px;color:var(--soft);font-size:12.5px;font-weight:500;letter-spacing:0;font-variant-numeric:tabular-nums}
.inf-doc .d-lines{margin-top:24px}
.inf-doc .d-row{display:flex;justify-content:space-between;align-items:baseline;gap:20px;padding:13px 4px;border-bottom:1px solid var(--line);break-inside:avoid}
.inf-doc .d-row.head{padding:0 4px 9px;color:var(--soft);font-size:12px;font-weight:600}
.inf-doc .d-row strong{font-weight:650;overflow-wrap:anywhere;min-width:0}
.inf-doc .d-row small{display:block;margin-top:2px;color:var(--soft);font-size:12.5px;font-weight:500}
.inf-doc .d-row span.m{white-space:nowrap;font-weight:650;font-variant-numeric:tabular-nums}
.inf-doc .d-totals{width:min(100%,350px);margin:12px 0 0 auto;break-inside:avoid}
.inf-doc .d-totals>div{display:flex;justify-content:space-between;gap:18px;padding:6px 4px;color:var(--soft)}
.inf-doc .d-totals [lang=ar]{display:inline-block;margin-left:7px;font-size:12.5px;white-space:nowrap}
.inf-doc .d-totals b{color:var(--ink);font-weight:650;white-space:nowrap;font-variant-numeric:tabular-nums}
.inf-doc .d-totals .strong{margin-top:6px;padding:13px 16px;border-radius:15px;background:var(--tile);color:var(--ink);font-size:16px;font-weight:700}
.inf-doc .d-totals .strong b{font-weight:750}
.inf-doc .d-note{margin-top:20px;padding:14px 18px;border-radius:16px;border:1px solid var(--line);font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;unicode-bidi:plaintext;break-inside:avoid}
.inf-doc .d-foot{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;margin-top:34px;padding-top:18px;border-top:1px solid var(--line);font-size:12.5px;color:var(--soft);break-inside:avoid}
.inf-doc .d-foot b{display:block;color:var(--ink);font-size:14px;font-weight:650}
.inf-doc .d-foot p:last-child{text-align:right}
@media (max-width:600px){
.inf-doc{padding:20px 16px;border-radius:22px}
.inf-doc .d-top{gap:12px}.inf-doc .d-top img{height:58px}
.inf-doc .d-id h1{font-size:18px}.inf-doc .d-id h1 [lang=ar]{display:block;margin:2px 0 0;font-size:15px}
.inf-doc .d-hero{padding:22px 20px;border-radius:20px}.inf-doc .d-amount{font-size:50px}
.inf-doc .d-hero>div{flex-direction:column-reverse;gap:16px}
.inf-doc .d-grid{grid-template-columns:1fr}
.inf-doc .d-foot{display:block}.inf-doc .d-foot p:last-child{margin-top:12px;text-align:left}
}
@page{size:A4;margin:0}
@media print{
html,body{background:#fff!important;margin:0!important}
.no-print{display:none!important}
.inf-doc{max-width:none;padding:13mm 14mm;border-radius:0;box-shadow:none;-webkit-box-decoration-break:clone;box-decoration-break:clone}
}`;

const ICONS = {
  paid: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  due: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  void: '<path d="M7 7l10 10M17 7L7 17"/>',
};

/** Names people typed in Arabic need the Arabic font too. */
const arabic = (value: string | null | undefined) => (/[\u0600-\u06ff]/.test(value ?? "") ? ' lang="ar"' : "");

const both = (label: DocumentText) => `${text(label.en)} <span lang="ar" dir="rtl">${text(label.ar)}</span>`;

/** Every value is escaped here, so the result is safe to place in a page. */
export function renderDocument(doc: PrintDocument): string {
  const currency = text(doc.currency || "JOD");
  const money = (amount: number) => `${formatDocumentAmount(amount)} ${currency}`;
  const progress = doc.progress && doc.progress.total > 0 && doc.progress.paid < doc.progress.total ? doc.progress : null;
  const thanks = doc.thanks ?? { en: "Thank you. See you on the court.", ar: "شكراً لكم. نراكم في الملعب." };

  return `<article class="inf-doc" data-tone="${doc.status.tone}">
<header class="d-top"><img src="${LOGO_PATH}" alt="${text(DOCUMENT_COMPANY.name)}"><div class="d-id"><h1>${both(doc.title)}</h1><p>${text(doc.number)}</p><p>${text(formatDocumentDate(doc.issuedAt, true))}</p></div></header>
<section class="d-hero"><svg class="court" viewBox="0 0 300 300" fill="none" stroke="#fff" stroke-width="3" aria-hidden="true"><circle cx="150" cy="150" r="46"/><circle cx="150" cy="150" r="140"/><path d="M150 0v300M0 150h104M196 150h104M38 66c62 40 62 128 0 168M262 66c-62 40-62 128 0 168"/></svg>
<div><div><p class="d-label">${both(doc.headline)}</p><p class="d-amount"><b>${formatDocumentAmount(doc.headline.amount)}</b><small>${currency}${currency === "JOD" ? arabicSpan("دينار") : ""}</small></p></div><span class="d-pill"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[doc.status.tone]}</svg><span>${both(doc.status)}</span></span></div>
${progress ? `<p class="d-bar"><i style="width:${Math.max(0, Math.min(100, (progress.paid / progress.total) * 100)).toFixed(1)}%"></i></p><p class="d-progress">${money(progress.paid)} of ${money(progress.total)} paid${arabicSpan(`دُفع ${formatDocumentAmount(progress.paid)} من ${formatDocumentAmount(progress.total)}${currency === "JOD" ? " دينار" : ""}`)}</p>` : ""}</section>
<dl class="d-grid">${doc.fields
    .map((field) => ({ ...field, shown: inBoth(field.value) }))
    .map((field) => `<div><dt><span>${text(field.en)}</span><span lang="ar" dir="rtl">${text(field.ar)}</span></dt><dd${field.shown.ar ? "" : arabic(field.value)}>${field.shown.ar ? `<span class="pair"><span>${text(field.shown.main)}</span>${arabicSpan(field.shown.ar)}</span>` : text(field.value || "—")}${field.detail ? `<small>${text(field.detail)}</small>` : ""}</dd></div>`)
    .join("")}</dl>
<section class="d-lines"><div class="d-row head"><span>Description <span lang="ar" dir="rtl">الوصف</span></span><span>Amount <span lang="ar" dir="rtl">المبلغ</span></span></div>${doc.lines
    .map((line) => ({ ...line, name: inBoth(line.title), more: inBoth(line.detail) }))
    .map((line) => `<div class="d-row"><strong dir="auto"${line.name.ar ? "" : arabic(line.title)}>${text(line.name.main)}${arabicSpan(line.name.ar)}${line.detail ? `<small>${text(line.more.main)}${arabicSpan(line.more.ar)}</small>` : ""}</strong><span class="m">${money(line.amount)}</span></div>`)
    .join("")}</section>
<section class="d-totals">${doc.totals
    .map((total) => `<div${total.strong ? ' class="strong"' : ""}><span>${both(total)}</span><b>${money(total.amount)}</b></div>`)
    .join("")}</section>
${doc.note ? `<p class="d-note"${arabic(doc.note)}>${text(doc.note)}</p>` : ""}
<footer class="d-foot"><p><b>${text(thanks.en)}</b><span lang="ar" dir="rtl">${text(thanks.ar)}</span></p><p>${text(DOCUMENT_COMPANY.phone)}<br>${text(DOCUMENT_COMPANY.email)}<br>${text(DOCUMENT_COMPANY.address)}<span lang="ar" dir="rtl">${text(DOCUMENT_COMPANY.addressAr)}</span></p></footer>
</article>`;
}

/** The portal's own fonts, so a document opened in a new window looks the same. */
function currentFonts(): { css: string; family: string } {
  const faces: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        if (rule instanceof CSSFontFaceRule) {
          faces.push(rule.cssText.replace(/url\("?([^")]+)"?\)/g, (_, url) => `url("${new URL(url, sheet.href || location.href)}")`));
        }
      }
    } catch {
      // Style sheets from other sites cannot be read.
    }
  }
  return { css: faces.join("\n"), family: getComputedStyle(document.body).fontFamily };
}

async function whenReady(target: Document) {
  const images = Array.from(target.images).map((image) => image.decode().catch(() => undefined));
  await Promise.race([Promise.all([...images, target.fonts?.ready]), new Promise((resolve) => setTimeout(resolve, 2500))]);
}

/** Opens the document in a new window. If the browser blocks it, the print window opens instead. */
export function openDocument(doc: PrintDocument, print: boolean) {
  const fonts = currentFonts();
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${location.origin}/"><title>${text(doc.number)}</title><style>${fonts.css}
body{margin:0;padding:28px 12px;background:#e9eef4;--doc-font:${fonts.family.replace(/[<>{}]/g, "")}}
.bar{display:flex;justify-content:flex-end;max-width:210mm;margin:0 auto 14px}
.bar button{min-height:44px;padding:0 22px;border:0;border-radius:99px;background:#0b1730;color:#fff;font:600 14px var(--doc-font);cursor:pointer}
${DOCUMENT_CSS}
@media print{body{padding:0}}</style></head><body><div class="bar no-print"><button type="button">Print or save as PDF</button></div>${renderDocument(doc)}</body></html>`;

  const opened = window.open("", "_blank", "width=960,height=900");
  if (opened) {
    opened.document.open();
    opened.document.write(html);
    opened.document.close();
    opened.document.querySelector("button")?.addEventListener("click", () => opened.print());
    if (print) void whenReady(opened.document).then(() => { opened.focus(); opened.print(); });
    return;
  }

  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const inner = frame.contentDocument;
  if (!inner) { frame.remove(); return; }
  inner.open();
  inner.write(html);
  inner.close();
  void whenReady(inner).then(() => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000);
  });
}

type BookingFinancials = { subtotal: number; discount: number; discountReason?: string | null; total: number; paid: number; remaining: number };

/** A whole booking. It is only called a receipt when money was received. */
export function bookingDocument(input: {
  number: string;
  issuedAt: string;
  customer: string;
  contact?: string | null;
  court?: string | null;
  when: string;
  hours: number;
  rate?: number | null;
  method?: string | null;
  money: BookingFinancials;
}): PrintDocument {
  const { money } = input;
  const received = money.paid > 0;
  const settled = money.remaining <= 0;
  return {
    title: received ? { en: "Booking receipt", ar: "إيصال حجز" } : { en: "Booking statement", ar: "كشف حجز" },
    number: input.number,
    issuedAt: input.issuedAt,
    status: settled
      ? { en: "Paid", ar: "مدفوع", tone: "paid" }
      : received
        ? { en: "Part paid", ar: "مدفوع جزئياً", tone: "due" }
        : { en: "Not paid", ar: "غير مدفوع", tone: "due" },
    headline: received
      ? { en: "Amount received", ar: "المبلغ المستلم", amount: money.paid }
      : { en: "Amount due", ar: "المبلغ المستحق", amount: money.remaining },
    fields: [
      { en: "Customer", ar: "العميل", value: input.customer, detail: input.contact },
      { en: "Court", ar: "الملعب", value: input.court || "Not selected" },
      { en: "Date and time", ar: "الموعد", value: input.when },
      input.method
        ? { en: "Payment method", ar: "طريقة الدفع", value: input.method }
        : { en: "Duration", ar: "المدة", value: formatHours(input.hours) },
    ],
    lines: [
      {
        title: "Court booking",
        detail: `${formatHours(input.hours)}${input.rate ? ` at ${formatDocumentAmount(input.rate)} JOD an hour` : ""}`,
        amount: money.subtotal,
      },
      ...(money.discount > 0 ? [{ title: "Discount", detail: money.discountReason, amount: -money.discount }] : []),
    ],
    totals: [
      { en: "Total", ar: "المجموع", amount: money.total },
      { en: "Paid", ar: "المدفوع", amount: money.paid },
      { en: "Balance due", ar: "المتبقي", amount: money.remaining, strong: true },
    ],
    progress: received ? { paid: money.paid, total: money.total } : null,
  };
}
