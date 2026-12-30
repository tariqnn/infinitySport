'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ChatBubbleLeftRightIcon, MicrophoneIcon, PaperAirplaneIcon, PlusIcon, SparklesIcon, SpeakerWaveIcon, SpeakerXMarkIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { parseAmmanDateTime } from '../../../../lib/ammanTime';
import type { AssistantDraft, AssistantReply } from '../../lib/assistant';
import { languageIn, type Language as Lang } from '../../lib/language';
import { draftSpeech, spokenChoice } from './spokenDraft';
import { VoiceProblem, VoiceTalk } from './voiceTalk';
import { answerTopic, detectTopic, findPage, isGreeting, topicPage, type AssistantFacts, type AssistantLink } from './assistantAnswers';

type Message = { role: 'user' | 'assistant'; content: string; links?: AssistantLink[]; facts?: string; draft?: AssistantDraft; draftState?: 'open' | 'done' | 'cancelled' | 'replaced' };
type Phase = 'off' | 'starting' | 'listening' | 'thinking' | 'speaking';

const STORE = 'infinity-assistant';
const LAST_LANGUAGE = 'infinity-assistant-language';
const words = {
  en: {
    hello: 'Hi! Ask me anything about the academy.', about: 'I look up players, payments, bookings and free courts, and prepare bookings, invoices, tasks and app messages for you to confirm.',
    note: 'AI can make mistakes. Check important figures on the page.', ask: 'Ask or tell me what to do', send: 'Send', confirm: 'Confirm', sendIt: 'Send now', cancel: 'Cancel', thinking: 'Thinking', fresh: 'New chat',
    cancelled: 'Cancelled. Nothing was saved or sent.', done: 'Done', off: 'Cancelled', replaced: 'Replaced by a newer draft', offline: 'The AI is offline right now, so this is a quick answer.', offlineHelp: 'The AI is offline right now. I can still give the basic numbers, for example “bookings today” or “active registrations”. Please try again in a few minutes.', lost: 'The connection was interrupted. Please try again.',
    talk: 'Talk to the assistant', endTalk: 'End conversation', interrupt: 'Speak or tap the circle to interrupt', goOn: 'Just speak. I answer when you stop. Loud room? Tap the circle when you are done.', talkNow: 'Start talking', hi: 'Hi, how can I help?', mute: 'Mute microphone', unmute: 'Turn microphone on', muted: 'Microphone is off', showChat: 'Back to chat', sure: 'Just to be sure, shall I save it?', pressSend: 'This goes out to families, so please press Send now on the screen.', starting: 'Starting', listening: 'Listening', speaking: 'Speaking', aloud: 'Read answers aloud', moment: 'One moment, let me check.',
    notSaved: 'That did not work. The reason is on the screen.', noMicrophone: 'I cannot use the microphone. Allow it for this site in the browser, then try again.', voiceOffline: 'The voice is offline right now. You can still type.', signIn: 'Your sign-in has expired. Please sign in again.',
    ideas: ['How are we doing today?', 'Who still has to pay?', 'Is padel free tomorrow evening?', 'Whose subscription ends this week?', 'Write a message to all families'],
  },
  ar: {
    hello: 'أهلين! اسألني أي إشي عن الأكاديمية.', about: 'بدوّرلك على اللاعبين والدفعات والحجوزات والملاعب الفاضية، وبجهزلك الحجوزات والفواتير والمهام ورسايل التطبيق وإنت بتأكدها.',
    note: 'الذكاء الاصطناعي ممكن يغلط. راجع الأرقام المهمة من الصفحة.', ask: 'اسأل أو احكيلي شو بدك', send: 'إرسال', confirm: 'تأكيد', sendIt: 'ابعت هسا', cancel: 'إلغاء', thinking: 'بفكر', fresh: 'محادثة جديدة',
    cancelled: 'خلص، لغيتها. ما انحفظ ولا انبعت إشي.', done: 'تم', off: 'ملغي', replaced: 'في مسودة أحدث منها', offline: 'الذكاء الاصطناعي مش متصل هسا، وهاد جواب سريع.', offlineHelp: 'الذكاء الاصطناعي مش متصل هسا. بقدر أعطيك الأرقام الأساسية، مثل «حجوزات اليوم» أو «التسجيلات الفعّالة». جرّب كمان كم دقيقة.', lost: 'انقطع الاتصال. جرّب مرة ثانية.',
    talk: 'احكي مع المساعد', endTalk: 'إنهاء المحادثة', interrupt: 'احكي أو اضغط الدائرة لتقاطعني', goOn: 'احكي عادي، وبس توقف بجاوبك. في إزعاج حواليك؟ اضغط الدائرة لما تخلص.', talkNow: 'ابدأ الحكي', hi: 'أهلين، كيف بقدر أساعدك؟', mute: 'إيقاف المايك', unmute: 'تشغيل المايك', muted: 'المايك مطفي', showChat: 'رجوع للمحادثة', sure: 'بس لأتأكد، أحفظه؟', pressSend: 'هاي رايحة للأهالي، فاضغط ابعت هسا على الشاشة.', starting: 'لحظة', listening: 'سامعك', speaking: 'بحكي', aloud: 'قراءة الأجوبة بصوت', moment: 'ثواني، خليني أشوف.',
    notSaved: 'ما زبطت العملية. السبب مكتوب على الشاشة.', noMicrophone: 'مش قادر أستخدم المايك. اسمحله من إعدادات المتصفح لهاد الموقع وجرّب مرة ثانية.', voiceOffline: 'الصوت مش متصل هسا. بتقدر تكتب عادي.', signIn: 'خلصت مدة تسجيل الدخول. سجّل دخولك مرة ثانية.',
    ideas: ['كيف وضعنا اليوم؟', 'مين لسا ما دفع؟', 'البادل فاضي بكرا المسا؟', 'مين بخلص اشتراكه هالأسبوع؟', 'اكتب رسالة لكل الأهالي'],
  },
};
const doingAr: Record<string, string> = {
  'Looking at the numbers': 'بشوف الأرقام', 'Looking through registrations': 'بدوّر بالتسجيلات', 'Looking at the bookings': 'بشوف الحجوزات', 'Checking the courts': 'بشوف الملاعب', 'Looking at the invoices': 'بشوف الفواتير',
  'Adding up the payments': 'بجمع الدفعات', 'Looking at the packages': 'بشوف الباقات', 'Looking it up': 'بدوّر', 'Finding the page': 'بدوّر على الصفحة', 'Preparing the booking': 'بجهّز الحجز', 'Preparing the invoice': 'بجهّز الفاتورة', 'Preparing the task': 'بجهّز المهمة', 'Preparing the message': 'بجهّز الرسالة',
};

function draftRows(draft: AssistantDraft, lang: Lang): Array<[string, string]> {
  const t = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  const day = (date: string) => `${new Date(`${date}T12:00:00Z`).toLocaleDateString(lang === 'ar' ? 'ar-JO' : 'en-GB', { weekday: 'long', timeZone: 'UTC' })} ${date}`;
  if (draft.kind === 'booking') return [[t('Court', 'الملعب'), draft.court], [t('Date', 'التاريخ'), day(draft.date)], [t('Time (Amman)', 'الوقت (عمّان)'), `${draft.start} – ${draft.end}`], [t('Customer', 'العميل'), draft.customer], [t('Phone', 'الهاتف'), draft.phone || t('not given', 'مش مذكور')]];
  if (draft.kind === 'invoice') return [[t('Client', 'العميل'), draft.customer], [t('For', 'مقابل'), draft.description], [t('Amount', 'المبلغ'), `JOD ${draft.amount.toLocaleString('en-US')}`]];
  if (draft.kind === 'task') return [[t('Task', 'المهمة'), draft.title], [t('For', 'المسؤول'), draft.assignedTo || t('nobody yet', 'لسا ما حدا')], [t('Due', 'الموعد'), (draft.dueDate && day(draft.dueDate)) || t('no date', 'بدون تاريخ')], ...(draft.description ? [[t('Details', 'التفاصيل'), draft.description] as [string, string]] : [])];
  return [[t('To', 'إلى'), draft.audience], [t('Reaches', 'تصل إلى'), t(`${draft.families} families, ${draft.phones} phones get a notification now`, `${draft.families} عيلة، و${draft.phones} تلفون بوصله إشعار هسا`)], [t('Title', 'العنوان'), draft.title], [t('Message', 'الرسالة'), draft.message]];
}
const draftTitle = (draft: AssistantDraft, lang: Lang) => ({ booking: ['New booking', 'حجز جديد'], invoice: ['Draft invoice', 'مسودة فاتورة'], task: ['Staff task', 'مهمة موظف'], notification: ['App notification', 'إشعار للتطبيق'] }[draft.kind][lang === 'ar' ? 1 : 0]);

/** Bold and bullets only, built as elements: nothing the model writes can become HTML. */
function Rich({ value }: { value: string }) {
  const bold = (line: string): ReactNode[] => line.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));
  return <div className="space-y-1">{value.split('\n').filter((line) => line.trim()).map((line, i) => {
    const bullet = /^\s*[-•*]\s+(.*)$/.exec(line);
    return bullet ? <p key={i} className="flex gap-2"><span aria-hidden="true" className="text-brand-primaryBlue">•</span><span className="min-w-0">{bold(bullet[1])}</span></p> : <p key={i}>{bold(line.replace(/^#+\s*/, ''))}</p>;
  })}</div>;
}

/** What the model gets to see of an earlier message: also the draft, and what was looked up for the latest answers. */
function forModel(message: Message, recent: boolean) {
  const draft = message.draft ? `\n[Draft on screen, ${message.draftState === 'done' ? 'confirmed by the user' : message.draftState === 'open' ? 'waiting for the user' : 'not used'}: ${JSON.stringify({ ...message.draft, id: undefined })}]` : '';
  const facts = recent && !message.draft && message.facts ? `\n[Looked up: ${message.facts}]` : '';
  return `${message.content}${draft}${facts}`.slice(0, 4000);
}

async function saveDraft(draft: AssistantDraft, lang: Lang): Promise<{ answer: string; more?: string; link: AssistantLink }> {
  const post = async (path: string, body: unknown) => {
    const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || result.error || 'It could not be completed.');
    return result;
  };
  const t = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  if (draft.kind === 'notification') {
    const result = await post('/api/portal/notifications', { id: draft.id, title: draft.title, body: draft.message, kind: draft.type, scope: draft.scope, target: draft.target, expectedFamilies: draft.families });
    return { answer: t(`Sent to ${result.families} families. ${result.phones} phones get a notification now.`, `انبعتت لـ ${result.families} عيلة، والإشعار واصل هسا على ${result.phones} تلفون.`), link: { href: '/notifications', label: 'Notifications / الإشعارات' } };
  }
  const companies = await fetch('/api/portal/companies', { cache: 'no-store' }).then((response) => response.json()).catch(() => null);
  const companyId = Array.isArray(companies) ? companies[0]?.id : null;
  if (!companyId) throw new Error('Company information is unavailable.');
  if (draft.kind === 'booking') {
    const start = parseAmmanDateTime(draft.date, draft.start); const end = parseAmmanDateTime(draft.date, draft.end);
    if (!start || !end) throw new Error('The booking date or time is invalid.');
    const result = await post('/api/portal/bookings', { companyId, facilityArea: draft.court, startTime: start.toISOString(), endTime: end.toISOString(), customerName: draft.customer, customerPhone: draft.phone || null, status: 'PENDING', source: 'ADMIN' });
    if (!result.id) throw new Error('The server did not confirm the booking. Check the Bookings page before you try again.');
    return { answer: t('The booking is saved as pending.', 'انحفظ الحجز وبستنى التأكيد.'), more: Array.isArray(result.warnings) ? result.warnings.join(' ') : '', link: { href: '/bookings', label: 'Bookings / الحجوزات' } };
  }
  if (draft.kind === 'invoice') {
    const result = await post('/api/portal/invoices', { companyId, clientName: draft.customer, description: draft.description, amount: draft.amount, subtotal: draft.amount, currency: 'JOD', status: 'DRAFT', lineItems: [{ description: draft.description, quantity: 1, unitPrice: draft.amount, lineTotal: draft.amount }] });
    if (!result.id) throw new Error('The server did not confirm the invoice. Check the Financials page before you try again.');
    return { answer: t(`Draft invoice ${result.number || ''} is saved.`, `انحفظت مسودة الفاتورة ${result.number || ''}.`), link: { href: `/invoices/${encodeURIComponent(result.id)}`, label: 'Open invoice / فتح الفاتورة' } };
  }
  await post('/api/portal/staff-tasks', { companyId, title: draft.title, description: draft.description || undefined, assignedTo: draft.assignedTo || undefined, dueDate: draft.dueDate ? parseAmmanDateTime(draft.dueDate, '12:00')?.toISOString() : undefined, status: 'OPEN' });
  return { answer: t('The task is saved.', 'انحفظت المهمة.'), link: { href: '/staff', label: 'Staff / الموظفون' } };
}

export function PortalAssistant() {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<Lang>('en');
  const [voice, setVoice] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [doing, setDoing] = useState('');
  const [status, setStatus] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [phase, setPhase] = useState<Phase>('off');
  const spokenLanguage = useRef<Lang>('en');
  const log = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const talk = useRef<VoiceTalk | null>(null);
  const talking = useRef(false);
  const circle = useRef<HTMLSpanElement>(null);
  const endButton = useRef<HTMLButtonElement>(null);
  const [micOff, setMicOff] = useState(false);
  const live = useRef<{ messages: Message[]; language: Lang; send: (value: string, spoken?: Lang) => Promise<Message | null>; confirm: (index: number, spoken?: Lang) => Promise<string>; cancel: (index: number, spoken?: Lang) => void } | null>(null);
  const working = useRef(false);
  const ready = useRef(false);
  const t = words[language];

  // The chat stays while moving between pages, and is gone when the tab is closed.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      if ((saved?.language ?? localStorage.getItem(LAST_LANGUAGE)) === 'ar') setLanguage('ar');
      if (Array.isArray(saved?.messages)) setMessages(saved.messages);
    } catch { /* start fresh */ }
    ready.current = true;
    return () => { talking.current = false; talk.current?.end(); };
  }, []);
  useEffect(() => {
    if (!ready.current) return;
    try { sessionStorage.setItem(STORE, JSON.stringify({ language, messages: messages.slice(-30) })); localStorage.setItem(LAST_LANGUAGE, language); } catch { /* storage is full or off */ }
  }, [language, messages]);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [messages, doing, busy, status, open]);
  spokenLanguage.current = language;
  // The model is woken up while the page is being read, so it is ready before the first question.
  useEffect(() => {
    const timer = setTimeout(() => { void fetch(`/api/portal/assistant/voice?language=${spokenLanguage.current}`, { cache: 'no-store' }).catch(() => undefined); }, 3_000);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!open) return;
    box.current?.focus();
    void fetch(`/api/portal/assistant/voice?language=${spokenLanguage.current}`, { cache: 'no-store' }).catch(() => undefined);
    const close = (event: KeyboardEvent) => { if (event.key !== 'Escape') return; if (talking.current) endTalk(); else setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  const inTalk = phase !== 'off';
  useEffect(() => {
    if (!inTalk) { box.current?.focus(); return; }
    endButton.current?.focus();
    let frame = 0; let shown = 0;
    const draw = () => {
      const level = talk.current?.level() ?? 0;
      shown += (level - shown) * (level > shown ? 0.45 : 0.12);
      circle.current?.style.setProperty('--loud', shown.toFixed(3));
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [inTalk]);

  const speaker = () => (talk.current ??= new VoiceTalk());
  function speak(value: string, lang: Lang) { if (voice || talking.current) void speaker().say(value, lang); }

  function endTalk() { talking.current = false; talk.current?.end(); setPhase('off'); setMicOff(false); }
  function close() { endTalk(); setOpen(false); }

  /** A spoken conversation: listen, answer aloud, listen again. The person can speak over an answer, and say yes to save what was prepared. */
  async function startTalk() {
    if (talking.current) return;
    const machine = speaker();
    talking.current = true; machine.quiet(); setStatus(''); setPhase('starting');
    // Already listening while it talks, so it can be interrupted.
    const answerAndListen = async (text: string, lang: Lang) => {
      const next = machine.listen();
      await machine.say(text, lang, () => { if (talking.current) setPhase('speaking'); });
      if (talking.current) setPhase('listening');
      return next;
    };
    try {
      await machine.openMicrophone();
      machine.prepare(words.ar.moment, 'ar'); machine.prepare(words.en.moment, 'en');
      // Whatever language the person speaks is the language of the answer and of the screen, from one sentence to the next.
      let speaks: Lang = live.current!.language;
      let next = answerAndListen(words[speaks].hi, speaks);
      while (talking.current) {
        const recording = await next;
        if (!talking.current || !recording) break;
        const interrupted = machine.interrupted;
        setPhase('thinking');
        const { text: heard, language: heardIn } = await machine.understand(recording, speaks);
        if (!talking.current) break;
        if (!heard) { setPhase('listening'); next = machine.listen(); continue; }
        while (working.current && talking.current) await new Promise((done) => setTimeout(done, 100));
        if (!talking.current) break;
        // "OK", a name or a number says nothing about the language, so the conversation stays as it was.
        const spokenIn: Lang = languageIn(heard) ? heardIn : speaks; speaks = spokenIn; setLanguage(spokenIn);
        const now = live.current!;
        const waiting = now.messages.length - 1;
        const draft = now.messages[waiting]?.draftState === 'open' ? now.messages[waiting].draft : undefined;
        const choice = draft ? spokenChoice(heard) : null;
        let text: string;
        if (draft && choice === 'yes') {
          // Families get a message at once, and a half-heard yes may be an echo: neither is enough to act on.
          text = draft.kind === 'notification' ? words[spokenIn].pressSend : interrupted ? words[spokenIn].sure : await now.confirm(waiting, spokenIn);
        } else if (draft && choice === 'no') { now.cancel(waiting, spokenIn); text = words[spokenIn].cancelled; }
        else {
          const answer = await now.send(heard, spokenIn);
          if (!answer) break;
          text = answer.draft ? draftSpeech(answer.draft, spokenIn) : answer.content;
        }
        if (!talking.current) break;
        next = answerAndListen(text, spokenIn);
      }
    } catch (error) {
      const now = words[live.current!.language]; const kind = error instanceof VoiceProblem ? error.kind : 'offline';
      if (talking.current) setStatus(kind === 'microphone' ? now.noMicrophone : kind === 'signin' ? now.signIn : now.voiceOffline);
    } finally { if (talk.current === machine) endTalk(); }
  }

  /** The basic numbers still work when the AI cannot be reached. */
  async function quickAnswer(question: string, lang: Lang): Promise<Message> {
    const topic = isGreeting(question) ? null : detectTopic(question);
    const page = findPage(question);
    if (topic) {
      try {
        const response = await fetch('/api/portal/assistant-context', { cache: 'no-store' });
        if (response.ok) {
          const link = findPage(topicPage[topic]);
          return { role: 'assistant', content: `${answerTopic(topic, await response.json() as AssistantFacts, lang)}\n${words[lang].offline}`, links: link ? [link] : [] };
        }
      } catch { /* fall through to the plain message */ }
    }
    return { role: 'assistant', content: words[lang].offlineHelp, links: page ? [page] : [] };
  }

  async function send(value: string, spoken?: Lang): Promise<Message | null> {
    const question = value.trim().slice(0, 1500);
    if (!question || working.current) return null;
    working.current = true;
    const lang = spoken ?? languageIn(question) ?? language; setLanguage(lang);
    const history: Message[] = [...(live.current?.messages ?? messages), { role: 'user', content: question }];
    setMessages(history); setInput(''); setBusy(true); setDoing(''); setStatus('');
    const add = (message: Message) => {
      // One open draft at a time, so there is never doubt about what Confirm does.
      setMessages([...history.map((old) => (message.draft && old.draftState === 'open' ? { ...old, draftState: 'replaced' as const } : old)), message]);
      if (!spoken) speak(message.content, lang);
    };
    try {
      const response = await fetch('/api/portal/assistant', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: lang, spoken: Boolean(spoken), messages: history.slice(-10).map((message, i, all) => ({ role: message.role, content: forModel(message, i >= all.length - 4) })) }),
      });
      if (!response.ok || !response.body) {
        const result = await response.json().catch(() => ({}));
        setStatus((lang === 'en' && result.error) || words[lang].lost); return null;
      }
      const reader = response.body.getReader(); const decoder = new TextDecoder();
      let rest = ''; let answer: Message | null = null; let offline = false; let told = false;
      for (;;) {
        const { done, value: chunk } = await reader.read();
        rest += decoder.decode(chunk, { stream: !done });
        const lines = rest.split('\n'); rest = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as { type: string; doing?: string } & Partial<AssistantReply>;
          if (event.type === 'doing') { setDoing(event.doing ?? ''); if (spoken && !told) { told = true; talk.current?.sayReady(words[lang].moment, lang); } }
          if (event.type === 'answer') answer = { role: 'assistant', content: event.text ?? '', links: event.links, facts: event.facts, draft: event.draft, draftState: event.draft ? 'open' : undefined };
          if (event.type === 'offline') offline = true;
        }
        if (done) break;
      }
      if (offline) answer = await quickAnswer(question, lang);
      if (answer) add(answer); else setStatus(words[lang].lost);
      return answer;
    } catch { setStatus(words[lang].lost); return null; } finally { working.current = false; setBusy(false); setDoing(''); }
  }


  /** Returns what to say aloud. A reason from the server is only shown, because it is in English. */
  async function confirm(index: number, spoken?: Lang): Promise<string> {
    const lang = spoken ?? language;
    const draft = messages[index]?.draft;
    if (!draft || messages[index].draftState !== 'open' || working.current) return '';
    working.current = true; setBusy(true); setStatus('');
    const settle = (state: 'open' | 'done', message: Message) => setMessages((current) => [...current.map((old, i) => (i === index ? { ...old, draftState: state } : old)), message]);
    try {
      const { answer, more, link } = await saveDraft(draft, lang);
      settle('done', { role: 'assistant', content: more ? `${answer} ${more}` : answer, links: [link] }); if (!spoken) speak(answer, lang);
      return answer;
    } catch (error) {
      const problem = `${error instanceof Error ? error.message : 'It could not be completed.'} ${lang === 'ar' ? 'إذا انقطع الاتصال، شوف الصفحة قبل ما تجرّب مرة ثانية.' : 'If the connection was interrupted, check the page before you try again.'}`;
      settle('open', { role: 'assistant', content: problem });
      return words[lang].notSaved;
    } finally { working.current = false; setBusy(false); }
  }
  function cancel(index: number, spoken?: Lang) {
    setMessages((current) => [...current.map((old, i) => (i === index ? { ...old, draftState: 'cancelled' as const } : old)), { role: 'assistant', content: words[spoken ?? language].cancelled }]);
  }

  live.current = { messages, language, send, confirm, cancel };

  const rtl = language === 'ar' ? 'rtl' : 'ltr';
  const draftCard = (message: Message, draft: AssistantDraft, index: number) => <div dir={rtl} data-draft={draft.kind} className="mt-3 rounded-xl border border-ui-border bg-[#0f1826] p-3">
    <p className="mb-2 font-semibold text-white">{draftTitle(draft, language)}</p>
    <dl className="space-y-1.5">{draftRows(draft, language).map(([label, value]) => <div key={label}><dt className="text-xs text-ui-textMuted">{label}</dt><dd dir="auto" className="whitespace-pre-wrap break-words">{value}</dd></div>)}</dl>
    {message.draftState === 'open' ? <div className="mt-3 flex gap-2">
      <button type="button" disabled={busy} onClick={() => void confirm(index)} className="min-h-10 flex-1 rounded-lg bg-brand-primaryBlue px-3 text-sm font-semibold text-white disabled:opacity-50">{draft.kind === 'notification' ? t.sendIt : t.confirm}</button>
      <button type="button" disabled={busy} onClick={() => cancel(index)} className="min-h-10 rounded-lg border border-ui-border px-3 text-sm disabled:opacity-50">{t.cancel}</button>
    </div> : <p className="mt-2 text-xs text-ui-textMuted">{message.draftState === 'done' ? t.done : message.draftState === 'replaced' ? t.replaced : t.off}</p>}
  </div>;
  const last = messages.length - 1;
  const answered = messages[last]?.role === 'assistant' ? messages[last] : null;
  const asked = messages.filter((message) => message.role === 'user').at(-1)?.content;
  const look = { off: '', starting: 'from-slate-500 to-slate-700', listening: 'from-sky-300 via-blue-500 to-indigo-700', thinking: 'from-indigo-300 via-violet-500 to-blue-700', speaking: 'from-emerald-200 via-teal-400 to-blue-600' }[phase];
  return <><div className="fixed bottom-4 right-4 z-40 flex flex-col items-end print:hidden">
    {open && <section aria-label="Portal assistant" className="mb-3 flex h-[min(680px,calc(100dvh-7rem))] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-ui-border bg-[#0f1826] shadow-2xl">
      <header className="flex items-center gap-3 border-b border-ui-border px-4 py-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-primaryBlue text-white"><SparklesIcon className="h-5 w-5" /></span>
        <strong className="min-w-0 flex-1 truncate">Infinity Assistant</strong>
        <button type="button" onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')} aria-label={language === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'} className="h-9 rounded-lg px-2 text-sm text-ui-textMuted hover:text-white">{language === 'ar' ? 'EN' : 'عربي'}</button>
        <button type="button" onClick={() => { if (voice) talk.current?.quiet(); else speaker().unlock(); setVoice(!voice); }} aria-pressed={voice} aria-label={t.aloud} title={t.aloud} className="flex h-9 w-9 items-center justify-center rounded-lg text-ui-textMuted hover:text-white">{voice ? <SpeakerWaveIcon className="h-5 w-5 text-white" /> : <SpeakerXMarkIcon className="h-5 w-5" />}</button>
        {messages.length > 0 && <button type="button" disabled={busy} onClick={() => { setMessages([]); setStatus(''); }} aria-label={t.fresh} title={t.fresh} className="flex h-9 w-9 items-center justify-center rounded-lg text-ui-textMuted hover:text-white disabled:opacity-40"><PlusIcon className="h-5 w-5" /></button>}
        <button type="button" aria-label="Close assistant" onClick={close} className="flex h-9 w-9 items-center justify-center rounded-lg text-ui-textMuted hover:text-white"><XMarkIcon className="h-5 w-5" /></button>
      </header>
      <div ref={log} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {!messages.length && <div dir={rtl} className="space-y-4">
          <div><p className="text-lg font-semibold text-white">{t.hello}</p><p className="mt-1 text-sm text-ui-textMuted">{t.about}</p></div>
          <div className="flex flex-col items-start gap-2">{t.ideas.map((idea) => <button key={idea} type="button" disabled={busy} onClick={() => void send(idea)} className="min-h-10 rounded-xl border border-ui-border px-3 py-2 text-start text-sm text-ui-textPrimary hover:bg-ui-softBg disabled:opacity-50">{idea}</button>)}</div>
        </div>}
        {messages.map((message, index) => <div key={index} dir="auto" className={`w-fit max-w-[88%] break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${message.role === 'user' ? 'ml-auto bg-brand-primaryBlue text-white' : 'mr-auto bg-ui-softBg text-ui-textPrimary'}`}>
          <Rich value={message.content} />
          {message.draft && draftCard(message, message.draft, index)}
          {!!message.links?.length && <div className="mt-2 flex flex-wrap gap-2">{message.links.map((link) => <Link key={link.href} href={link.href} onClick={() => { if (window.innerWidth < 640) close(); }} className="rounded-lg border border-ui-border px-2.5 py-1.5 text-xs hover:bg-[#0f1826]">{link.label}</Link>)}</div>}
        </div>)}
        {busy && <p role="status" dir={rtl} className="flex items-center gap-2 text-sm text-ui-textMuted"><SparklesIcon className="h-4 w-4 motion-safe:animate-pulse" />{doing ? (language === 'ar' ? doingAr[doing] ?? t.thinking : doing) : t.thinking}…</p>}
        {status && <p className="text-sm text-amber-300" role="alert" dir="auto">{status}</p>}
      </div>
      <form dir={rtl} onSubmit={(event) => { event.preventDefault(); void send(input); }} className="border-t border-ui-border p-3">
        <div className="flex items-end gap-2">
          <button type="button" aria-label={t.talk} title={t.talk} disabled={busy} onClick={() => void startTalk()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-ui-border hover:bg-ui-softBg disabled:opacity-40"><MicrophoneIcon className="h-5 w-5" /></button>
          <textarea ref={box} rows={1} value={input} maxLength={1500} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(input); } }} aria-label="Message" dir="auto" placeholder={t.ask} className="max-h-28 min-h-11 min-w-0 flex-1 resize-none rounded-xl border border-ui-border bg-ui-surface px-3 py-2.5 text-sm" />
          <button type="submit" aria-label={t.send} disabled={busy || !input.trim()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-primaryBlue text-white disabled:opacity-40"><PaperAirplaneIcon className="h-5 w-5 rtl:-scale-x-100" /></button>
        </div>
        <p className="mt-2 text-xs text-ui-textMuted">{t.note}</p>
      </form>
    </section>}
    <div className="flex items-center gap-2">
      {!open && <button type="button" onClick={() => { setOpen(true); void startTalk(); }} aria-label={t.talkNow} title={t.talkNow} className="flex h-12 w-12 items-center justify-center rounded-full border border-ui-border bg-[#0f1826] text-white shadow-xl hover:bg-ui-softBg"><MicrophoneIcon className="h-6 w-6" /></button>}
      <button type="button" onClick={() => { if (open) close(); else setOpen(true); }} aria-label="Open portal assistant" aria-expanded={open} className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-primaryBlue text-white shadow-xl">{open ? <XMarkIcon className="h-7 w-7" /> : <SparklesIcon className="h-7 w-7" />}</button>
    </div>
  </div>
  {inTalk && <div role="dialog" aria-modal="true" aria-label={t.talk} data-phase={phase} dir={rtl} className="fixed inset-0 z-[70] flex flex-col items-center bg-[#070d18] px-5 pb-6 pt-5 text-center print:hidden">
    <p className="text-sm font-semibold text-ui-textMuted">Infinity Assistant</p>
    <div className="flex min-h-0 w-full max-w-xl flex-1 flex-col items-center justify-center gap-6">
      <button type="button" onClick={() => { if (phase === 'speaking') talk.current?.quiet(); else if (phase === 'listening') talk.current?.doneSpeaking(); }} aria-label={phase === 'speaking' ? t.interrupt : phase === 'listening' ? t.goOn : t[phase]} className={`relative shrink-0 rounded-full transition-all duration-500 ${answered?.draft ? 'mt-8 h-24 w-24' : 'h-44 w-44 sm:h-56 sm:w-56'}`}>
        <span ref={circle} aria-hidden="true" className="absolute inset-0" style={{ transform: 'scale(calc(1 + var(--loud, 0) * 0.28))' }}>
          <span className={`absolute -inset-6 rounded-full bg-gradient-to-br opacity-40 blur-2xl transition-colors duration-700 ${look}`} />
          <span className={`absolute inset-0 rounded-full bg-gradient-to-br shadow-2xl motion-safe:animate-spin ${phase === 'thinking' ? '[animation-duration:2.5s]' : '[animation-duration:12s]'} ${look}`} />
          <span className="absolute inset-3 rounded-full bg-[radial-gradient(circle_at_32%_28%,rgba(255,255,255,0.65),transparent_55%)]" />
        </span>
      </button>
      <div><p role="status" className="text-xl font-bold text-white">{micOff && phase === 'listening' ? t.muted : phase === 'thinking' && doing ? (language === 'ar' ? doingAr[doing] ?? t.thinking : doing) : t[phase]}</p><p className="mt-1 text-sm text-ui-textMuted">{phase === 'speaking' ? t.interrupt : phase === 'listening' ? t.goOn : ' '}</p></div>
      <div className="min-h-0 w-full overflow-y-auto" aria-live="polite">
        {asked && <p dir="auto" className="text-sm text-ui-textMuted">{asked}</p>}
        {answered && <div dir="auto" className="mt-2 text-base leading-relaxed text-white">{answered.draft ? <div className="mx-auto max-w-sm text-start text-sm">{draftCard(answered, answered.draft, last)}</div> : <Rich value={answered.content} />}</div>}
      </div>
    </div>
    <div className="mt-5 flex items-center gap-6">
      <button type="button" onClick={endTalk} aria-label={t.showChat} title={t.showChat} className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"><ChatBubbleLeftRightIcon className="h-6 w-6" /></button>
      <button type="button" aria-pressed={micOff} onClick={() => { talk.current?.mute(!micOff); setMicOff(!micOff); }} aria-label={micOff ? t.unmute : t.mute} title={micOff ? t.unmute : t.mute} className={`relative flex h-14 w-14 items-center justify-center rounded-full ${micOff ? 'bg-white text-slate-900' : 'bg-white/10 text-white hover:bg-white/20'}`}><MicrophoneIcon className="h-6 w-6" />{micOff && <span aria-hidden="true" className="absolute h-8 w-0.5 rotate-45 bg-red-600" />}</button>
      <button ref={endButton} type="button" onClick={endTalk} aria-label={t.endTalk} title={t.endTalk} className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-white hover:bg-red-500"><XMarkIcon className="h-7 w-7" /></button>
    </div>
    <p className="mt-4 text-xs text-ui-textMuted">{t.note}</p>
  </div>}</>;
}
