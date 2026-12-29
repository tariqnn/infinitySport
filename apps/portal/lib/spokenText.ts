/** Turns an answer into words that a voice reads naturally: Arabic numbers, times and dates the way people in Amman say them. */
const ONES = ['صفر', 'واحد', 'ثنين', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'حداعش', 'اطنعش', 'ثلطعش', 'أربعطعش', 'خمسطعش', 'سطعش', 'سبعطعش', 'ثمنطعش', 'تسعطعش'];
const TENS = ['', '', 'عشرين', 'ثلاثين', 'أربعين', 'خمسين', 'ستين', 'سبعين', 'ثمانين', 'تسعين'];
const HUNDREDS = ['', 'مية', 'ميتين', 'ثلاثمية', 'أربعمية', 'خمسمية', 'ستمية', 'سبعمية', 'ثمنمية', 'تسعمية'];
const SHORT = ['', '', '', 'ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثمن', 'تسع', 'عشر'];
const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const ENGLISH_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function arabicNumber(value: number): string {
  if (value < 20) return ONES[value];
  if (value < 100) return value % 10 ? `${ONES[value % 10]} و${TENS[Math.floor(value / 10)]}` : TENS[value / 10];
  if (value < 1000) return value % 100 ? `${HUNDREDS[Math.floor(value / 100)]} و${arabicNumber(value % 100)}` : HUNDREDS[value / 100];
  if (value >= 1_000_000) return String(value);
  const thousands = Math.floor(value / 1000);
  const head = thousands === 1 ? 'ألف' : thousands === 2 ? 'ألفين' : thousands <= 10 ? `${SHORT[thousands]} آلاف` : `${arabicNumber(thousands)} ألف`;
  return value % 1000 ? `${head} و${arabicNumber(value % 1000)}` : head;
}

export function arabicTime(hour: number, minute: number): string {
  if (hour === 0 && minute === 0) return 'نص الليل';
  const part = hour < 4 ? 'بالليل' : hour < 12 ? 'الصبح' : hour < 15 ? 'الظهر' : hour < 18 ? 'العصر' : hour < 20 ? 'المسا' : 'بالليل';
  const name = (value: number) => { const h = value % 12 || 12; return h === 1 ? 'وحدة' : h === 2 ? 'ثنتين' : ONES[h]; };
  const text = minute === 0 ? name(hour) : minute === 15 ? `${name(hour)} وربع` : minute === 30 ? `${name(hour)} ونص` : minute === 45 ? `${name(hour + 1)} إلا ربع` : `${name(hour)} و${arabicNumber(minute)} دقيقة`;
  return `${text} ${part}`;
}

const digits = (value: string) => value.replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

export function spokenText(value: string, language: 'en' | 'ar'): string {
  const arabic = language === 'ar';
  let text = digits(value).replace(/\*\*|^#+\s*/gm, '').replace(/^\s*[-•*]\s+/gm, '').replace(/([^.!?؟،:\n])\s*\n+/g, '$1.\n')
    .replace(/(\d)[,٬](?=\d{3})/g, '$1')
    .replace(/\bJOD\s*(\d+)/g, arabic ? '$1 دينار' : '$1 dinars').replace(/(\d+)\s*JOD\b/g, arabic ? '$1 دينار' : '$1 dinars');
  text = text.replace(/\b([35])\s*[x×]\s*\1\b/gi, (_, side) => (arabic ? `${ONES[Number(side)]} ضد ${ONES[Number(side)]}` : `${side} on ${side}`));
  // Phone numbers are read digit by digit.
  text = text.replace(/\+?\d{7,}/g, (phone) => phone.replace(/\D/g, '').split('').map((digit) => (arabic ? ONES[Number(digit)] : digit)).join(' '));
  text = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, year, month, day) => (arabic ? `${arabicNumber(Number(day))} ${MONTHS[Number(month) - 1] ?? ''}` : `${ENGLISH_MONTHS[Number(month) - 1] ?? ''} ${Number(day)}`));
  text = text.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b(?:\s*(?:مساءً|صباحاً|مساء|صباحا))?/g, (_, hour, minute) => (arabic ? arabicTime(Number(hour), Number(minute)) : `${Number(hour) % 12 || 12}${minute === '00' ? '' : `:${minute}`} ${Number(hour) < 12 ? 'AM' : 'PM'}`));
  text = text.replace(/\s[–-]\s(?=\S)/g, arabic ? ' لـ ' : ' to ').replace(/%/g, arabic ? ' بالمية' : ' percent');
  if (arabic) text = text.replace(/\d+/g, (number) => arabicNumber(Number(number))).replace(/لـ (?=[ء-ي])/g, 'ل');
  return text.replace(/[ \t]+/g, ' ').trim();
}

/** Sentences to speak one after the other. The first can play while the rest are still being made. */
export function sentences(text: string): string[] {
  const parts = text.split(/(?<=[.!?؟])\s+|\n+/).flatMap((part) => (part.length > 160 ? part.split(/(?<=[،,;:])\s+/) : [part]));
  const joined: string[] = [];
  for (const part of parts.map((item) => item.trim()).filter((item) => /[\p{L}\d]/u.test(item))) {
    const last = joined.length - 1;
    if (last >= 0 && (joined[last].length < 25 || (last > 0 && joined[last].length + part.length < 140))) joined[last] += ` ${part}`;
    else joined.push(part);
  }
  // A short first piece, so the voice starts sooner.
  const pause = joined[0]?.length > 70 ? joined[0].slice(0, 70).search(/[،,;:][^،,;:]*$/) : -1;
  if (pause >= 15) joined.splice(0, 1, joined[0].slice(0, pause + 1), joined[0].slice(pause + 1).trim());
  return joined.map((item) => item.slice(0, 400));
}
