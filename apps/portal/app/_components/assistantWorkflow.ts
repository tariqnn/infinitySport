import { addDaysToDateKey, formatAmmanDateKey, parseAmmanDateTime } from '../../../../lib/ammanTime';

export type AssistantFlow = { kind: 'booking' | 'invoice'; step: string; values: Record<string, string> };
export type AssistantLang = 'en' | 'ar';
type Lang = AssistantLang;
const say = (lang: Lang, en: string, ar: string) => lang === 'ar' ? ar : en;
const digits = (value: string) => value.replace(/[٠-٩۰-۹]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit) >= 0 ? '٠١٢٣٤٥٦٧٨٩'.indexOf(digit) : '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)));

// Treat spelling variants of the same Arabic word as equal (أ/ا, ة/ه, ى/ي).
export const normalizeArabic = (value: string) => digits(value).replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و');

export function startAssistantFlow(text: string, lang: Lang): { flow: AssistantFlow; reply: string } | null {
  const plain = normalizeArabic(text);
  if (/how many|how much|count|number of|^(كم|عدد)|\b(open|show|go to)\b|افتح|عرض/i.test(plain)) return null;
  const booking = /book|reserv|حجز|احجز/i.test(plain);
  const invoice = /invoice|فاتور/i.test(plain);
  const action = /\b(create|new|add|make|book|reserve)\b|احجز|انشاء|انشي|اضف|جديد|اعمل|سوي|بدي/i.test(plain) || plain.trim() === 'حجز' || plain.trim() === 'فاتوره';
  if (!action) return null;
  if (booking) return { flow: { kind: 'booking', step: 'court', values: {} }, reply: say(lang, 'Which court? Choose Basketball AC, Basketball 3x3, Padel, or Volleyball.', 'أي ملعب؟ اختر سلة AC أو سلة 3x3 أو بادل أو طائرة.') };
  if (invoice) return { flow: { kind: 'invoice', step: 'customer', values: {} }, reply: say(lang, 'Who is the invoice for? Enter the customer name.', 'لمن الفاتورة؟ أدخل اسم العميل.') };
  return null;
}

function parseClock(input: string): string | null {
  const text = digits(input).trim().toLowerCase();
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|ص|م|صباحا|صباحاً|مساء|مساءً)?$/.exec(text);
  if (!match) return null;
  let hour = Number(match[1]); const minute = Number(match[2] || 0); const suffix = match[3] || '';
  if (minute > 59 || hour > 23 || (suffix && (hour < 1 || hour > 12))) return null;
  if (['pm', 'م', 'مساء', 'مساءً'].includes(suffix)) hour = (hour % 12) + 12;
  if (['am', 'ص', 'صباحا', 'صباحاً'].includes(suffix)) hour %= 12;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function advanceAssistantFlow(flow: AssistantFlow, text: string, lang: Lang, now = new Date()): { flow: AssistantFlow | null; reply: string } {
  const input = text.trim();
  if (/^(cancel|stop|إلغاء|الغاء|تراجع)$/i.test(input)) return { flow: null, reply: say(lang, 'Cancelled. Nothing was created.', 'تم الإلغاء ولم يتم إنشاء شيء.') };
  if (flow.step === 'confirm') return { flow, reply: say(lang, 'Use Confirm or Cancel below.', 'استخدم تأكيد أو إلغاء أدناه.') };
  const next = { ...flow, values: { ...flow.values } };
  if (flow.kind === 'booking') {
    if (flow.step === 'court') {
      const value = /3\s*x\s*3|3\s*×\s*3|3x3/i.test(digits(input)) ? 'Basketball 3x3' : /padel|بادل|بادي?ل/i.test(input) ? 'Padel' : /volley|طائرة|طائره/i.test(input) ? 'Volleyball' : /basket|سلة|سله/i.test(input) ? 'Basketball AC' : '';
      if (!value) return { flow, reply: say(lang, 'Please choose Basketball AC, Basketball 3x3, Padel, or Volleyball.', 'اختر سلة AC أو سلة 3x3 أو بادل أو طائرة.') };
      next.values.court = value; next.step = 'date'; return { flow: next, reply: say(lang, 'What date? Enter YYYY-MM-DD, today, or tomorrow.', 'ما التاريخ؟ أدخل YYYY-MM-DD أو اليوم أو غداً.') };
    }
    if (flow.step === 'date') {
      const normalized = digits(input); const today = formatAmmanDateKey(now);
      const date = /^(today|اليوم)$/i.test(normalized) ? today : /^(tomorrow|غدا|غداً|بكرا|بكرة)$/i.test(normalized) ? addDaysToDateKey(today, 1) : normalized;
      if (!parseAmmanDateTime(date, '12:00') || date < today) return { flow, reply: say(lang, 'Enter a valid date today or later, using YYYY-MM-DD.', 'أدخل تاريخاً صحيحاً من اليوم فصاعداً بالشكل YYYY-MM-DD.') };
      next.values.date = date; next.step = 'start'; return { flow: next, reply: say(lang, 'Start time in Amman? For example, 17:00 or 5 pm.', 'وقت البداية في عمّان؟ مثال 17:00 أو 5 مساء.') };
    }
    if (flow.step === 'start' || flow.step === 'end') {
      const time = parseClock(input);
      if (!time) return { flow, reply: say(lang, 'Enter a valid time such as 17:00 or 5 pm.', 'أدخل وقتاً صحيحاً مثل 17:00 أو 5 مساء.') };
      if (flow.step === 'end' && time <= next.values.start) return { flow, reply: say(lang, 'The end time must be after the start on the same day.', 'يجب أن يكون وقت النهاية بعد البداية في اليوم نفسه.') };
      next.values[flow.step] = time;
      if (flow.step === 'start') { next.step = 'end'; return { flow: next, reply: say(lang, 'What is the end time?', 'ما وقت النهاية؟') }; }
      next.step = 'customer'; return { flow: next, reply: say(lang, 'What is the customer name?', 'ما اسم العميل؟') };
    }
    if (flow.step === 'customer') {
      if (!input || input.length > 100) return { flow, reply: say(lang, 'Enter a customer name up to 100 characters.', 'أدخل اسم العميل بحد أقصى 100 حرف.') };
      next.values.customer = input; next.step = 'phone'; return { flow: next, reply: say(lang, 'Enter the customer phone, or type skip.', 'أدخل رقم هاتف العميل أو اكتب تخطي.') };
    }
    if (flow.step === 'phone') {
      const phone = /^(skip|تخطي|تخطيها)$/i.test(input) ? '' : digits(input);
      if (phone && !/^[+\d ()-]{7,25}$/.test(phone)) return { flow, reply: say(lang, 'Enter a valid phone number or type skip.', 'أدخل رقماً صحيحاً أو اكتب تخطي.') };
      next.values.phone = phone; next.step = 'confirm';
      return { flow: next, reply: say(lang, `Review: ${next.values.court}, ${next.values.date}, ${next.values.start}–${next.values.end} Amman time, ${next.values.customer}${phone ? `, ${phone}` : ''}. Confirm to create a pending booking.`, `راجع: ${next.values.court}، ${next.values.date}، من ${next.values.start} إلى ${next.values.end} بتوقيت عمّان، ${next.values.customer}${phone ? `، ${phone}` : ''}. اضغط تأكيد لإنشاء حجز معلّق.`) };
    }
  } else {
    if (flow.step === 'customer') {
      if (!input || input.length > 100) return { flow, reply: say(lang, 'Enter a customer name up to 100 characters.', 'أدخل اسم العميل بحد أقصى 100 حرف.') };
      next.values.customer = input; next.step = 'description'; return { flow: next, reply: say(lang, 'What is the invoice for?', 'ما وصف الفاتورة؟') };
    }
    if (flow.step === 'description') {
      if (!input || input.length > 300) return { flow, reply: say(lang, 'Enter a description up to 300 characters.', 'أدخل وصفاً بحد أقصى 300 حرف.') };
      next.values.description = input; next.step = 'amount'; return { flow: next, reply: say(lang, 'Enter the amount in whole Jordanian dinars.', 'أدخل المبلغ بالدينار الأردني كرقم صحيح.') };
    }
    if (flow.step === 'amount') {
      const amount = digits(input); const n = Number(amount);
      if (!/^\d+$/.test(amount) || !Number.isSafeInteger(n) || n <= 0 || n > 10000000) return { flow, reply: say(lang, 'Enter a whole number greater than zero.', 'أدخل رقماً صحيحاً أكبر من صفر.') };
      next.values.amount = String(n); next.step = 'confirm';
      return { flow: next, reply: say(lang, `Review draft invoice: ${next.values.customer}, ${next.values.description}, JOD ${n}. Confirm to create it.`, `راجع مسودة الفاتورة: ${next.values.customer}، ${next.values.description}، ${n} دينار. اضغط تأكيد لإنشائها.`) };
    }
  }
  return { flow: null, reply: say(lang, 'Please start again.', 'يرجى البدء من جديد.') };
}
