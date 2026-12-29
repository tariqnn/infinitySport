import { addDaysToDateKey, formatAmmanDateKey } from '../../../../lib/ammanTime';
import type { AssistantDraft } from '../../lib/assistant';
import type { Language } from '../../lib/language';

const plain = (value: string) => value.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}\s']/gu, ' ').trim().split(/\s+/).filter(Boolean);
const YES = new Set('yes aywa tamam yeah yep sure ok okay confirm save it please correct نعم ايوا ايوه اه اها اكد اكده اكدها اكيد تمام ماشي اوك اوكي احفظ احفظه احفظها احفظي صح مزبوط'.split(' '));
/** Count only next to a real yes. "أكده" is often heard as "كده". */
const YES_ALONE = new Set(['it', 'please', 'كده', 'اكدو']);
const NO = new Set('no la laa nope cancel it please لا الغي الغيه الغيها الغاء كنسل كنسله بلاش'.split(' '));

/** Only a short, clear yes or no counts. Anything longer is a new request for the assistant. */
export function spokenChoice(heard: string): 'yes' | 'no' | null {
  const words = plain(heard);
  if (!words.length || words.length > 4 || words.every((word) => YES_ALONE.has(word))) return null;
  if (words.every((word) => YES.has(word) || YES_ALONE.has(word))) return 'yes';
  if (words.every((word) => NO.has(word))) return 'no';
  return null;
}

const court = (name: string) => (/padel/i.test(name) ? 'ملعب البادل' : /3\s*[x×]\s*3/i.test(name) ? 'ملعب 3x3' : /volley/i.test(name) && !/basket/i.test(name) ? 'ملعب الطائرة' : /basket/i.test(name) ? 'ملعب السلة' : name);

/** Reads back what was prepared, so someone who is not looking at the screen knows what they say yes to. */
export function draftSpeech(draft: AssistantDraft, language: Language): string {
  const ar = language === 'ar';
  const today = formatAmmanDateKey(new Date());
  const day = (date: string) => (date === today ? (ar ? 'اليوم' : 'today') : date === addDaysToDateKey(today, 1) ? (ar ? 'بكرا' : 'tomorrow') : ar ? `يوم ${date}` : `on ${date}`);
  if (draft.kind === 'booking') return ar ? `جهزتلك حجز ${court(draft.court)} ${day(draft.date)}، من ${draft.start} لـ ${draft.end}، باسم ${draft.customer}. أأكده؟` : `I have ${draft.court} ready ${day(draft.date)}, from ${draft.start} to ${draft.end}, for ${draft.customer}. Shall I confirm it?`;
  if (draft.kind === 'invoice') return ar ? `جهزتلك مسودة فاتورة لـ ${draft.customer}، بقيمة ${draft.amount} دينار، مقابل ${draft.description}. أحفظها؟` : `I have a draft invoice for ${draft.customer}, ${draft.amount} dinars, for ${draft.description}. Shall I save it?`;
  if (draft.kind === 'task') return ar ? `جهزتلك مهمة: ${draft.title}${draft.assignedTo ? `، لـ ${draft.assignedTo}` : ''}${draft.dueDate ? `، ${day(draft.dueDate)}` : ''}. أحفظها؟` : `I have a task ready: ${draft.title}${draft.assignedTo ? `, for ${draft.assignedTo}` : ''}${draft.dueDate ? `, ${day(draft.dueDate)}` : ''}. Shall I save it?`;
  return ar ? `الرسالة جاهزة، وبتوصل لـ ${draft.families} عيلة. اقرأها على الشاشة، وإذا تمام اضغط ابعت هسا.` : `The message is ready and reaches ${draft.families} families. Read it on the screen, and press Send now if it is right.`;
}
