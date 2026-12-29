import { type AssistantLang, normalizeArabic } from './assistantWorkflow';

export type AssistantFacts = {
  registrations: number; activeRegistrations: number; regularRegistrations: number; campRegistrations: number;
  bookingsToday: number; bookingsTomorrow: number; outstandingInvoices: number; outstandingAmount: number; openTasks: number;
  topPackages: Array<{ name: string; count: number }>;
  nextBookings: Array<{ court: string; when: string; customer: string }>;
};
export type AssistantTopic = 'registrations' | 'packages' | 'today' | 'tomorrow' | 'upcoming' | 'invoices' | 'tasks';
export type AssistantLink = { href: string; label: string };

const pages: Array<{ pattern: RegExp; href: string; label: string }> = [
  { pattern: /summer|camp|مخيم|صيفي/i, href: '/summer-camp-registrations', label: 'Summer Camp / المخيم الصيفي' },
  { pattern: /video|فيديو/i, href: '/registrations', label: 'Registrations → Upload videos / التسجيلات ← رفع الفيديو' },
  { pattern: /notif|announce|إشعار|اشعار|إعلان|اعلان/i, href: '/notifications', label: 'Notifications / الإشعارات' },
  { pattern: /salar|payroll|راتب|رواتب/i, href: '/salaries', label: 'Salaries / الرواتب' },
  { pattern: /coach|مدرب/i, href: '/coaches', label: 'Coaches / المدربون' },
  { pattern: /\busers?\b|password|مستخدم|صلاحيات/i, href: '/users', label: 'Users & Access / المستخدمون' },
  { pattern: /calendar|تقويم/i, href: '/bookings', label: 'Bookings / الحجوزات' },
  { pattern: /inventory|stock|مخزون/i, href: '/inventory', label: 'Inventory / المخزون' },
  { pattern: /shop|store|متجر/i, href: '/shop', label: 'Shop / المتجر' },
  { pattern: /guest|ضيف|ضيوف/i, href: '/guests', label: 'Guest Accounts / حسابات الضيوف' },
  { pattern: /competition|tournament|بطول|مسابق/i, href: '/competitions', label: 'Competitions / البطولات' },
  { pattern: /3\s*[x×]\s*3|teams?\b|فريق|فرق/i, href: '/event-teams', label: '3x3 Teams / فرق 3x3' },
  { pattern: /staff|task|موظف|مهام|مهمه/i, href: '/staff', label: 'Staff / الموظفون' },
  { pattern: /class|حصص|حصه/i, href: '/classes', label: 'Classes / الحصص' },
  { pattern: /booking|reservation|حجز|حجوزات/i, href: '/bookings', label: 'Bookings / الحجوزات' },
  { pattern: /invoice|financ|payment|فاتور|فواتير|مالي|مدفوع|دفعات/i, href: '/financials', label: 'Financials / المالية' },
  { pattern: /registration|register|player|member|تسجيل|لاعب|مشترك/i, href: '/registrations', label: 'Registrations / التسجيلات' },
  { pattern: /dashboard|home|رييسيه|لوحه/i, href: '/', label: 'Dashboard / الرئيسية' },
];

export function findPage(question: string): AssistantLink | null {
  const text = normalizeArabic(question);
  const page = pages.find(item => item.pattern.test(text));
  return page ? { href: page.href, label: page.label } : null;
}

export function wantsPage(question: string): boolean {
  if (/how many|how much|number of|كم|عدد/i.test(normalizeArabic(question))) return false;
  return /\b(open|show me|show|go to|take me|where|upload|send)\b|افتح|عرض|اعرض|وين|اين|روح|ارفع|رفع|ابعت|ارسل/i.test(normalizeArabic(question));
}

export function detectTopic(question: string): AssistantTopic | null {
  const text = normalizeArabic(question);
  if (/invoice|unpaid|outstanding|owe|فاتور|فواتير|مستحق|غير مدفوع|ديون/i.test(text)) return 'invoices';
  if (/task|مهام|مهمه/i.test(text)) return 'tasks';
  if (/booking|reservation|booked|حجز|حجوزات/i.test(text)) {
    if (/tomorrow|غدا|بكرا|بكره/i.test(text)) return 'tomorrow';
    if (/upcoming|next|coming|قادم|جاي|التالي/i.test(text)) return 'upcoming';
    return 'today';
  }
  if (/package|باقه|باقات|برنامج|برامج/i.test(text)) return 'packages';
  if (/registration|registered|player|member|active|camp|تسجيل|مسجل|لاعب|مشترك|اشتراك|مخيم/i.test(text)) return 'registrations';
  return null;
}

export function answerTopic(topic: AssistantTopic, facts: AssistantFacts, lang: AssistantLang): string {
  const ar = lang === 'ar';
  switch (topic) {
    case 'registrations': return ar
      ? `التسجيلات النشطة: ${facts.activeRegistrations} (${facts.regularRegistrations} عادية و${facts.campRegistrations} مخيم صيفي).\nإجمالي التسجيلات منذ البداية: ${facts.registrations}.`
      : `Active registrations: ${facts.activeRegistrations} (${facts.regularRegistrations} regular and ${facts.campRegistrations} summer camp).\nAll registrations to date: ${facts.registrations}.`;
    case 'packages': return facts.topPackages.length
      ? `${ar ? 'أكثر الباقات نشاطاً:' : 'Largest active packages:'}\n${facts.topPackages.map(item => `• ${item.name}: ${item.count}`).join('\n')}`
      : ar ? 'لا توجد باقات نشطة حالياً.' : 'There are no active packages right now.';
    case 'today': return ar ? `حجوزات اليوم بتوقيت عمّان: ${facts.bookingsToday}.` : `Bookings today (Amman time): ${facts.bookingsToday}.`;
    case 'tomorrow': return ar ? `حجوزات الغد بتوقيت عمّان: ${facts.bookingsTomorrow}.` : `Bookings tomorrow (Amman time): ${facts.bookingsTomorrow}.`;
    case 'upcoming': return facts.nextBookings.length
      ? `${ar ? 'الحجوزات القادمة:' : 'Next bookings:'}\n${facts.nextBookings.map(item => `• ${item.when}, ${item.court}, ${item.customer}`).join('\n')}`
      : ar ? 'لا توجد حجوزات قادمة.' : 'There are no upcoming bookings.';
    case 'invoices': return ar
      ? `الفواتير غير المدفوعة: ${facts.outstandingInvoices}، والمبلغ المتبقي ${facts.outstandingAmount} دينار.`
      : `Outstanding invoices: ${facts.outstandingInvoices}, with JOD ${facts.outstandingAmount} left to collect.`;
    case 'tasks': return ar ? `مهام الموظفين المفتوحة: ${facts.openTasks}.` : `Open staff tasks: ${facts.openTasks}.`;
  }
}

export const topicPage: Record<AssistantTopic, string> = {
  registrations: 'registration', packages: 'registration', today: 'booking', tomorrow: 'booking', upcoming: 'booking', invoices: 'invoice', tasks: 'staff',
};

export function helpText(lang: AssistantLang, greeting: boolean): string {
  if (lang === 'ar') return `${greeting ? 'أهلاً! ' : 'لم أفهم السؤال تماماً. '}أستطيع أن أعطيك أرقام التسجيلات والحجوزات والفواتير، وأن أبحث عن لاعب، وأن أجهّز حجزاً أو فاتورة. اختر من الأزرار أو اكتب «ابحث عن» ثم الاسم.`;
  return `${greeting ? 'Hello! ' : "I didn't quite get that. "}I can give you registration, booking and invoice numbers, find a player, and prepare a booking or an invoice. Use a button below, or type "find" and a name.`;
}

export const isGreeting = (question: string) => /^(hi|hello|hey|help|good (morning|evening)|what can you do|مرحبا|اهلا|هلا|السلام عليكم|سلام|صباح الخير|مساء الخير|مساعده|ساعدني)/i.test(normalizeArabic(question).trim()) || /what can you|how can you help|شو بتقدر|ماذا تستطيع|كيف تساعد/i.test(normalizeArabic(question));

export const suggestions: Record<AssistantLang, string[]> = {
  en: ['Active registrations', 'Bookings today', 'Upcoming bookings', 'Outstanding invoices', 'Create booking', 'Create invoice'],
  ar: ['التسجيلات النشطة', 'حجوزات اليوم', 'الحجوزات القادمة', 'الفواتير المستحقة', 'حجز جديد', 'إنشاء فاتورة'],
};
