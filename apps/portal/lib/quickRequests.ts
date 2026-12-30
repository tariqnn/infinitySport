/**
 * Everyday requests that are clear without the AI model, so they are answered at once.
 * The rule is strict: every word has to be understood. One unknown word and the model handles it.
 * Nothing here saves anything: bookings and invoices are still drafts that the person confirms.
 */
type Language = 'en' | 'ar';
const plain = (value: string) => value.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
const set = (words: string) => new Set(words.split(' '));

/* ---------------- a court booking ---------------- */
const DAYS = 'today tomorrow tonight sunday monday tuesday wednesday thursday friday saturday اليوم الليله بكرا بكره غدا الاحد الاثنين الاتنين الثلاثاء التلاتا الاربعاء الاربعا الخميس الجمعه السبت';
const COURT = 'padel paddle volleyball basketball ac 3x3 البادل بادل للبادل لبادل الطائره الطايره طائره السله سله كره';
const HOURS = 'hour hours one two three four five six seven eight nine ten eleven twelve half past quarter am pm الساعه ساعه لساعه ساعتين لساعتين وحده ثنتين ثلاثه اربعه خمسه سته سبعه ثمانيه تمانيه تسعه عشره حداعش اطنعش ونص وربع الصبح الظهر العصر المسا المساء بالليل evening morning night noon afternoon مساء صباحا';
const BOOKING_WORDS = set(`${DAYS} ${COURT} ${HOURS} ${'book reserve make it a an the i we want need to would like can could you please pls ok okay yes and on at in from until till for instead change court booking احجز احجزه احجزها احجزلي احجزله احجزلنا حجزلي حجز بدي بدنا اعمل اعملي اعمللي ملعب كورت على ع ل يوم في من الي لمده مده لو سمحت سمحتي فضلك ممكن يا ريت تمام اه ايوه اوكي طيب خليها خليه غيرها غيره بدل شكرا وشكرا'.replace(/\s+/g, ' ')}`);
/** Words that follow "for" or "ل" without being anybody's name. */
const NO_NAME = set('me my us our his her him them their you your someone somebody team group academy all everyone everybody kids family friend friends brother sister son daughter coach customer player players client guest guests person people training match game day days week next this that same time tax vat him اللاعب لاعب لاعبين العب لعبه لعب ازم لازم اخوي اخوه اختي صاحبي صاحبه ابني ابنه بنتي مرتي زوجتي جوزي شخص شخصين ناس الشباب شباب الفريق فريق الكل كل هم نا ه ها ي ك مده ساعه ساعتين ليل بعد قبل هاي هاد نفس اسبوع مباراه تدريب مين شو ما مش');
const number = /^\d{1,2}(?::[0-5]\d)?(?:am|pm)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const tokens = (value: string) => value.replace(/3\s*[x×]\s*3/gi, '3x3').match(/\d{4}-\d{2}-\d{2}|[\p{L}\p{M}\p{N}:]+(?:['’]\p{L}+)?/gu) ?? [];
const known = (token: string) => { const word = plain(token); return BOOKING_WORDS.has(word) || number.test(word) || DATE.test(word); };
const isName = (token: string) => /^\p{L}[\p{L}\p{M}'’]+$/u.test(token) && !known(token) && !NO_NAME.has(plain(token));

/** Reads one sentence of a booking request. `clear` only when each word is either understood or part of the name. */
export function readBooking(value: string): { clear: boolean; name?: string } {
  if (/[?؟]/.test(value) || /\d{5,}/.test(plain(value))) return { clear: false };
  const all = tokens(value); let name: string | undefined;
  for (let i = 0; i < all.length; i += 1) {
    const word = plain(all[i]); let first: string | undefined;
    if ((word === 'for' || word === 'باسم' || word === 'اسم') && all[i + 1] && isName(all[i + 1])) { i += 1; first = all[i]; }
    else if (word === 'under' && all[i + 1]) { while (/^(?:the|name|of)$/.test(plain(all[i + 1] ?? ''))) i += 1; i += 1; if (all[i] && isName(all[i])) first = all[i]; }
    else if (known(all[i])) continue;
    else if (/^ل(?!ل)/.test(word) && word.length > 3) { const rest = all[i].replace(/^ل/, ''); if (isName(rest) && !NO_NAME.has(word)) first = rest; }
    if (!first || name) return { clear: false };
    const parts = [first];
    while (parts.length < 3 && all[i + 1] && isName(all[i + 1]) && !/^(?:و|ل|ب|in|with|so|but|if|by)/.test(plain(all[i + 1]))) { i += 1; parts.push(all[i]); }
    name = parts.join(' ');
  }
  return { clear: all.length > 0, name };
}
/** The answer to "What name is the booking under?" */
export function readName(value: string): string | undefined {
  const all = tokens(value.replace(/^\s*(?:باسم|اسمه|اسمها|under|it's|its|for)\s+/i, ''));
  if (!all.length || all.length > 3 || /[?؟\d]/.test(value) || !all.every((word) => isName(word) && !/^(?:no|not|never|cancel|stop|wait|لا|الغي|بلاش|خلص|استني)$/.test(plain(word)))) return undefined;
  return all.join(' ');
}

/* ---------------- an invoice ---------------- */
const MONEY = '(?:jod|jd|jds|dinars?|دينار|دنانير|ليرات|ليره)';
const NAME = "(\\p{L}[\\p{L}\\p{M}'’]+(?:\\s+(?!for\\b|مقابل|عن|بقيم|بمبلغ)\\p{L}[\\p{L}\\p{M}'’]+){0,2})";
/** "Invoice for Omar, 50 dinars, padel court" and "فاتورة لأحمد 40 دينار اشتراك سلة". Any other order goes to the model. */
export function readInvoice(value: string): { customer: string; description: string; amount: number } | null {
  const line = value.trim().replace(/[.!،,]+$/, '').replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
  const match = new RegExp(`^(?:please\\s+)?(?:make|create|prepare|write|draft)\\s+(?:me\\s+)?(?:an?\\s+)?invoice\\s+(?:for|to)\\s+${NAME}\\s*,?\\s+(?:for\\s+)?(?:jod\\s*)?(\\d{1,6})(?:\\s*${MONEY})?\\s*,?\\s+(?:for\\s+)?(\\D{3,80})$`, 'iu').exec(line)
    ?? new RegExp(`^(?:لو سمحت\\s+)?(?:اعمل|اعملي|اعمللي|جهز|جهزلي|اكتب|اكتبلي)\\s+(?:فاتورة|فاتوره)\\s+(?:باسم\\s+|ل(?!ل))${NAME}\\s*[،,]?\\s+(?:بقيمة\\s+|بمبلغ\\s+|بـ\\s*|ب)?(\\d{1,6})\\s*${MONEY}\\s*[،,]?\\s+(?:مقابل\\s+|عن\\s+)?([^\\d]{3,80})$`, 'u').exec(line);
  if (!match) return null;
  const customer = match[1].trim(); const description = match[3].trim(); const words = customer.split(/\s+/);
  // A second instruction in the same sentence is for the model.
  if (words.some((word) => NO_NAME.has(plain(word)) || known(word)) || /[?؟.;]|\b(?:and|then|send|due|tomorrow|today)\b|(?:^|\s)(?:و?ابعت|و?ابعث|وبعدين|بكرا|اليوم)/i.test(description)) return null;
  return { customer, description: description[0].toUpperCase() + description.slice(1), amount: Number(match[2]) };
}

/* ---------------- a message to every family ---------------- */
/** "Tell all families that training tomorrow is cancelled": their own words become the message, so nothing can be added to it. */
export function readMessage(value: string): { title: string; message: string } | null {
  const line = value.trim();
  const english = /^(?:please\s+)?(?:(?:write|send|make|prepare)\s+(?:an?\s+)?(?:message|notification)\s+to|tell|notify|inform)\s+(?:all\s+(?:the\s+)?(?:families|parents)|everyone|everybody)\s+(?:saying\s+)?that\s+(.{8,240})$/i.exec(line)?.[1];
  const arabic = /^(?:لو سمحت\s+)?(?:اكتب|اكتبلي|ابعت|ابعث|جهز|جهزلي|احكي|خبر)\s+(?:(?:رسالة|رساله|إشعار|اشعار)\s+)?(?:لكل\s+(?:الأهالي|الاهالي|العائلات)|للأهالي|للاهالي|كل\s+(?:الأهالي|الاهالي)|للجميع|للكل)\s+(?:انه|إنه|أنه|انو|إنو|ان|إن|أن)\s+(.{8,240})$/.exec(line)?.[1];
  const said = (english ?? arabic)?.trim();
  // A question, a second instruction or a reference to something else is for the model.
  if (!said || /[?؟\n]|\b(?:and|then) (?:send|book|make|create|tell|ask)\b|(?:^|\s)(?:وابعت|وابعث|واعمل|واحجز|وبعدين)|\b(?:make it|politely|nicely|this|above)\b|(?:^|\s)(?:بشكل|بطريقة|باسلوب|بأسلوب|بالانجليزي|بالإنجليزي)/i.test(said)) return null;
  const message = said[0].toUpperCase() + said.slice(1);
  return { title: arabic ? 'رسالة من الأكاديمية' : 'Message from the academy', message: /[.!]$/.test(message) ? message : `${message}.` };
}

/* ---------------- questions ---------------- */
const PAGE_NAMES: Array<[string, RegExp]> = [
  ['summer_camp', /^(?:summer camp(?: registrations)?|المخيم(?: الصيفي)?)$/], ['registrations', /^(?:registrations?|players|members|التسجيلات|اللاعبين|المشتركين)$/],
  ['bookings', /^(?:bookings?|calendar|الحجوزات)$/], ['financials', /^(?:financials?|invoices|الماليه|الفواتير)$/], ['salaries', /^(?:salaries|الرواتب)$/],
  ['notifications', /^(?:notifications|الاشعارات)$/], ['staff_tasks', /^(?:staff|tasks|staff tasks|الموظفين|المهام)$/], ['coaches', /^(?:coaches|المدربين)$/], ['classes', /^(?:classes|الحصص)$/],
  ['inventory', /^(?:inventory|stock|المخزون)$/], ['shop', /^(?:shop|store|المتجر)$/], ['guests', /^(?:guests|guest accounts|الضيوف|حسابات الضيوف)$/],
  ['competitions', /^(?:competitions|البطولات)$/], ['users', /^(?:users|المستخدمين)$/], ['dashboard', /^(?:dashboard|home|الرئيسيه|الصفحه الرئيسيه)$/],
];
export type QuickQuestion = { kind: 'unpaid' | 'overview' | 'players' | 'money' | 'invoices' | 'price' | 'bookings' } | { kind: 'page'; page: string };
const NOW = '(?: (?:now|right now|today|please|اليوم|هسا|هلا|لو سمحت))?';
const DAY = '(?:today|tonight|tomorrow|(?:on )?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|اليوم|الليله|بكرا|بكره|يوم (?:الاحد|الاثنين|الاتنين|الثلاثاء|التلاتا|الاربعاء|الاربعا|الخميس|الجمعه|السبت))';
const rule = (pattern: string) => new RegExp(`^(?:${pattern})$`);
const QUESTIONS: Array<[Exclude<QuickQuestion['kind'], 'page'>, RegExp]> = [
  ['unpaid', rule(`(?:مين|ومين|اللي|شو اسماء اللي) (?:هم |هدول |اللي )?(?:لسا |لسه )?(?:ما دفع|ما دفعوا|مش دافع|مش دافعين)(?: لسا| لسه)?${NOW}|مين (?:لسا |لسه )?عليه(?:م)? (?:مصاري|فلوس)${NOW}|who (?:still )?(?:has(?: not|n't|nt)(?: yet)? paid|has(?: still)? to pay|didn't pay|did not pay|owes(?: us)?(?: money)?)(?: yet| still)?${NOW}|(?:show me |list )?(?:the )?unpaid players`)],
  ['overview', rule(`(?:شو|كيف) (?:وضعنا|الوضع|وضع الاكاديميه|امورنا)${NOW}|(?:اعطيني )?ملخص(?: اليوم)?|how are we doing${NOW}|how is the academy doing${NOW}|(?:give me |show me )?(?:an |the |a |today's )?(?:overview|summary)(?: of today| of the academy)?${NOW}`)],
  ['players', rule(`كم (?:لاعب|مشترك)(?: فعال)?(?: (?:عنا|في|عندنا))?${NOW}|how many (?:active )?(?:players|members)(?: (?:do we have|are there|have we got))?${NOW}`)],
  ['money', rule(`(?:قديش|كم|اديش) (?:دخلنا|دخل|قبضنا|استلمنا)(?: مصاري| فلوس)?(?: (?:هاد|هذا) الشهر| هالشهر)|how much (?:money )?(?:did we (?:receive|collect|get)|have we (?:received|collected)|came in) this month`)],
  ['invoices', rule(`(?:show me |list |what are )?(?:the |our |all )?(?:the )?(?:unpaid|outstanding) invoices${NOW}|(?:ورجيني |فرجيني |اعطيني |شو )?(?:الفواتير|فواتير) (?:اللي )?(?:لسا )?(?:مش مدفوعه|المش مدفوعه|ما اندفعت|غير مدفوعه|الغير مدفوعه)${NOW}`)],
  ['price', rule("(?:(?:قديش|كم|اديش) (?:سعر )?|(?:شو )?سعر )(?:ال)?(?:ساعه |حجز )?(?:على )?(?:ملعب )?(?:البادل|بادل|الطائره|السله|3x3)|(?:قديش|كم) (?:بتكلف|بيكلف) (?:ساعه |حجز )?(?:ملعب )?(?:البادل|الطائره|السله|3x3)|(?:how much (?:is|does|for)|what is the price of|what's the price of|price of) (?:an hour of |one hour of |an hour on |the |a )?(?:padel|volleyball|basketball|3x3)(?: court)?(?: cost)?(?: (?:per|an|for an|for one) hour)?")],
  ['bookings', rule(`(?:مين (?:حاجز|حجز|عنده حجز)|شو (?:في )?(?:الحجوزات|حجوزات)|(?:ورجيني |اعطيني )?(?:الحجوزات|حجوزات)|who (?:has )?booked|who is booked|(?:show me |list )?(?:the |our )?bookings(?: for)?|what bookings (?:do we have|are there)) ${DAY}`)],
];
export function readQuestion(value: string): QuickQuestion | null {
  const line = plain(value).replace(/3\s*[x×]\s*3/g, '3x3').replace(/’/g, "'").replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:ok|okay|please|hey|hi|طيب|لو سمحت|مرحبا|اه) /, '');
  if (!line || line.length > 90) return null;
  const found = QUESTIONS.find(([, pattern]) => pattern.test(line));
  if (found) return { kind: found[0] };
  const page = /^(?:open|go to|take me to|افتح|افتحلي|وديني على|وديني ع|روح على)(?: (?:the|my))?(?: صفحه)? (.+?)(?: page)?(?: please| لو سمحت)?$/.exec(line)?.[1];
  const target = page && PAGE_NAMES.find(([, pattern]) => pattern.test(page));
  return target ? { kind: 'page', page: target[0] } : null;
}

/* ---------------- the answers, always from a finished look-up ---------------- */
const amount = (value: unknown) => Number(String(value).replace(/[^\d]/g, '')) || 0;
/** 1 لاعب واحد, 2 لاعبين, 3 لاعبين, 11 لاعب */
const arCount = (n: number, one: string, two: string, few: string) => (n === 1 ? `${one} واحد${/ة$/.test(one) ? 'ة' : ''}` : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${one}`);
const enCount = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const more = (total: number, shown: number, ar: boolean) => (total > shown ? (ar ? `\nوفي كمان ${total - shown}، بتلاقيهم بالصفحة.` : `\n${total - shown} more are on the page.`) : '');
const cell = (row: string) => row.split(' | ');

/** Empty when the result is not what was expected; the model then explains it. */
export function quickAnswer(kind: QuickQuestion['kind'], result: string, language: Language, spoken: boolean, day = ''): string {
  let data: any; try { data = JSON.parse(result); } catch { return ''; }
  const ar = language === 'ar';
  if (kind === 'unpaid') {
    const total = Number(/^(\d+) players/.exec(data.summary ?? '')?.[1] ?? NaN); if (Number.isNaN(total)) return '';
    if (!total) return ar ? 'الكل دافع، ما في حدا باقي عليه إشي. 👏' : 'Everyone has paid. Nobody owes anything. 👏';
    const rows = (data.list as string[]).map(cell).map(([name, phone, owes]) => ({ name, phone: phone.replace('phone ', ''), owes: owes.replace('still owes ', '') }));
    const head = ar ? `في ${arCount(total, 'لاعب', 'لاعبين', 'لاعبين')} لسا ما دفعوا كل اللي عليهم، والمجموع **${data.all_together_still_owe}**.` : `${enCount(total, 'player')} still ${total === 1 ? 'owes' : 'owe'} money, **${data.all_together_still_owe}** in total.`;
    if (spoken) { const top = rows.slice(0, 3).map((row) => row.name).join(ar ? '، و' : ', '); return `${head.replace(/\*\*/g, '')} ${ar ? `${total > 1 ? 'أكثرهم' : 'هو'} ${top}.` : `${total > 1 ? 'The largest are' : 'That is'} ${top}.`}`; }
    return `${head}\n\n${rows.map((row) => `- **${row.name}** (${row.phone}): ${row.owes}`).join('\n')}${more(total, rows.length, ar)}`;
  }
  if (kind === 'players') {
    if (typeof data.active_players !== 'number') return '';
    const owe = data.active_players_who_still_owe;
    return ar ? `عنا **${arCount(data.active_players, 'لاعب', 'لاعبين', 'لاعبين')}** فعّالين، بمجموع ${arCount(data.active_registrations, 'تسجيل', 'تسجيلين', 'تسجيلات')}.${owe ? ` ${owe} منهم باقي عليهم ${data.still_owed_by_them}.` : ''}`
      : `We have **${enCount(data.active_players, 'active player')}** with ${enCount(data.active_registrations, 'registration')}.${owe ? ` ${owe} of them still ${owe === 1 ? 'owes' : 'owe'} ${data.still_owed_by_them}.` : ''}`;
  }
  if (kind === 'overview') {
    if (typeof data.active_players !== 'number') return '';
    const d = data; const steps: string[] = [];
    if (d.active_players_who_still_owe) steps.push(ar ? `ذكّر ${d.active_players_who_still_owe} باقي عليهم ${d.still_owed_by_them}` : `Remind the ${enCount(d.active_players_who_still_owe, 'player')} who still ${d.active_players_who_still_owe === 1 ? 'owes' : 'owe'} ${d.still_owed_by_them}`);
    if (d.active_registrations_ended_and_due_for_renewal) steps.push(ar ? `جدّد ${arCount(d.active_registrations_ended_and_due_for_renewal, 'اشتراك', 'اشتراكين', 'اشتراكات')} خلصت مدتها` : `Renew ${enCount(d.active_registrations_ended_and_due_for_renewal, 'registration')} that ended`);
    if (d.unpaid_invoices) steps.push(ar ? `تابع ${arCount(d.unpaid_invoices, 'فاتورة', 'فاتورتين', 'فواتير')} مش مدفوعة بقيمة ${d.unpaid_invoices_amount}` : `Follow up ${enCount(d.unpaid_invoices, 'unpaid invoice')} worth ${d.unpaid_invoices_amount}`);
    if (d.overdue_staff_tasks) steps.push(ar ? `خلّص ${arCount(d.overdue_staff_tasks, 'مهمة', 'مهمتين', 'مهام')} متأخرة` : `Finish ${enCount(d.overdue_staff_tasks, 'overdue task')}`);
    const today = d.bookings_today ? (ar ? `عنا ${arCount(d.bookings_today, 'حجز', 'حجزين', 'حجوزات')} اليوم` : `${enCount(d.bookings_today, 'booking')} today`) : ar ? 'ما في حجوزات اليوم' : 'No bookings today';
    if (spoken) return ar ? `${today}، و${arCount(d.active_players, 'لاعب', 'لاعبين', 'لاعبين')} فعّالين، ودخل هالشهر ${d.registration_money_received_this_month}.${steps[0] ? ` أهم إشي: ${steps[0]}.` : ''}` : `${today}, ${enCount(d.active_players, 'active player')}, and ${d.registration_money_received_this_month} received this month.${steps[0] ? ` First thing: ${steps[0][0].toLowerCase()}${steps[0].slice(1)}.` : ''}`;
    const lines = ar ? [`**اليوم:** ${today}، وبكرا ${d.bookings_tomorrow}، وبالسبع أيام الجاي ${d.bookings_next_7_days}`, `**اللاعبين:** ${d.active_players} فعّالين، و${d.new_registrations_this_month} تسجيل جديد هالشهر`, `**دخل التسجيلات هالشهر:** ${d.registration_money_received_this_month}`, `**المهام المفتوحة:** ${d.open_staff_tasks}`]
      : [`**Bookings:** ${d.bookings_today} today, ${d.bookings_tomorrow} tomorrow, ${d.bookings_next_7_days} in the next 7 days`, `**Players:** ${d.active_players} active, ${enCount(d.new_registrations_this_month, 'new registration')} this month`, `**Registration money this month:** ${d.registration_money_received_this_month}`, `**Open tasks:** ${d.open_staff_tasks}`];
    return `${lines.map((line) => `- ${line}`).join('\n')}${steps.length ? `\n\n${ar ? '**أهم إشي هسا:**' : '**Worth doing now:**'}\n${steps.map((step) => `- ${step}`).join('\n')}` : ar ? '\n\nكل إشي تمام، ما في إشي مستعجل.' : '\n\nAll good, nothing urgent.'}`;
  }
  if (kind === 'money') {
    if (!data.received_for_registrations) return '';
    const methods = Object.entries(data.by_payment_method as Record<string, string>).filter(([, value]) => amount(value));
    const word: Record<string, string> = ar ? { CASH: 'كاش', VISA: 'فيزا', CARD: 'بطاقة', CLIQ: 'كليك', TRANSFER: 'حوالة' } : { CASH: 'cash', VISA: 'Visa', CARD: 'card', CLIQ: 'CliQ', TRANSFER: 'transfer' };
    const split = methods.length ? ` (${methods.map(([method, value]) => `${word[method] ?? method}: ${value}`).join(ar ? '، ' : ', ')})` : '';
    return ar ? `دخل من التسجيلات هالشهر **${data.received_for_registrations}**${split}. حجوزات الملاعب والفواتير مش محسوبة معها.` : `**${data.received_for_registrations}** came in from registrations this month${split}. Court bookings and invoices are not included.`;
  }
  if (kind === 'invoices') {
    if (typeof data.total !== 'number') return '';
    if (!data.total) return ar ? 'ما في فواتير مش مدفوعة. 👏' : 'There are no unpaid invoices. 👏';
    const head = ar ? `في ${arCount(data.total, 'فاتورة', 'فاتورتين', 'فواتير')} مش مدفوعة، وباقي منها **${data.left_to_collect}**.` : `${enCount(data.total, 'unpaid invoice')}, with **${data.left_to_collect}** left to collect.`;
    if (spoken) return head.replace(/\*\*/g, '');
    const state: Record<string, string> = ar ? { DRAFT: 'مسودة', SENT: 'مبعوثة', OVERDUE: 'متأخرة', PARTIALLY_PAID: 'مدفوع جزء منها' } : { DRAFT: 'draft', SENT: 'sent', OVERDUE: 'overdue', PARTIALLY_PAID: 'part paid' };
    const rows = (data.invoices as string[]).slice(0, 6).map(cell);
    return `${head}\n\n${rows.map(([number, name, , status, left]) => `- **${name}**: ${left.replace('left ', '')}، ${number}، ${state[status] ?? status}`.replace(/، /g, ar ? '، ' : ', ')).join('\n')}${more(data.total, rows.length, ar)}`;
  }
  if (kind === 'price') {
    const row = data.courts?.length === 1 ? data.courts[0] : null; if (!row?.price_per_hour) return '';
    const court = ar ? ({ Padel: 'البادل', Volleyball: 'الطائرة', 'Basketball AC': 'السلة', 'Basketball 3x3': '3x3' } as Record<string, string>)[row.court] ?? row.court : row.court;
    return ar ? `ساعة ملعب ${court} بـ **${row.price_per_hour}**.` : `${court} costs **${row.price_per_hour}** per hour.`;
  }
  if (kind === 'bookings') {
    if (typeof data.total_bookings !== 'number' || !day) return '';
    const n = data.total_bookings;
    if (!n) return ar ? `ما في حجوزات ${day}، الملاعب فاضية.` : `There are no bookings ${day}.`;
    const head = ar ? `عنا ${arCount(n, 'حجز', 'حجزين', 'حجوزات')} ${day}:` : `${enCount(n, 'booking')} ${day}:`;
    const rows = (data.bookings as string[]).map(cell).map(([time, court, customer]) => ({ hours: [...time.matchAll(/(\d\d:\d\d) \(/g)].map((match) => match[1]), court, customer }));
    if (rows.some((row) => row.hours.length !== 2)) return '';
    if (spoken) return `${head} ${rows.slice(0, 3).map((row) => `${row.customer} ${ar ? 'الساعة' : 'at'} ${row.hours[0]}`).join(ar ? '، و' : ', ')}${n > 3 ? (ar ? '، والباقي على الشاشة' : ', and the rest are on the page') : ''}.`;
    return `${head}\n\n${rows.map((row) => `- **${row.hours[0]} - ${row.hours[1]}** ${row.court}: ${row.customer}`).join('\n')}${more(n, rows.length, ar)}`;
  }
  return '';
}
