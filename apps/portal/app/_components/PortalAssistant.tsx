'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChatBubbleLeftRightIcon, MicrophoneIcon, SpeakerWaveIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { parseAmmanDateTime } from '../../../../lib/ammanTime';
import { answerTopic, detectTopic, findPage, helpText, isGreeting, suggestions, topicPage, wantsPage, type AssistantFacts } from './assistantAnswers';
import { advanceAssistantFlow, startAssistantFlow, type AssistantFlow } from './assistantWorkflow';

type Message = { role: 'user' | 'assistant'; content: string; link?: { href: string; label: string } };
type SpeechRecognitionLike = { lang: string; interimResults: boolean; onresult: ((event: any) => void) | null; onerror: ((event: any) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void };

export function PortalAssistant() {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<'en' | 'ar'>('en');
  const [voice, setVoice] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [flow, setFlow] = useState<AssistantFlow | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const [listening, setListening] = useState(false);

  useEffect(() => () => { recognition.current?.stop(); window.speechSynthesis?.cancel(); }, []);

  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [messages, status, flow, open]);

  function speak(text: string) {
    if (!voice || !('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'ar' ? 'ar-JO' : 'en-US';
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(utterance);
  }

  function microphone() {
    const browser = window as any;
    const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Recognition) { setStatus('Speech input is not supported by this browser. / الإدخال الصوتي غير مدعوم في هذا المتصفح.'); return; }
    if (listening) { recognition.current?.stop(); return; }
    const listener: SpeechRecognitionLike = new Recognition();
    listener.lang = language === 'ar' ? 'ar-JO' : 'en-US'; listener.interimResults = false;
    listener.onresult = event => setInput(String(event.results?.[0]?.[0]?.transcript || ''));
    listener.onerror = () => setStatus('Microphone unavailable. Check browser permissions. / تحقق من إذن الميكروفون.');
    listener.onend = () => setListening(false);
    recognition.current = listener; setListening(true); listener.start();
  }

  async function confirmFlow() {
    if (!flow || flow.step !== 'confirm' || busy) return;
    setBusy(true); setStatus('');
    try {
      const companiesResponse = await fetch('/api/portal/companies', { cache: 'no-store' });
      const companies = await companiesResponse.json();
      if (!companiesResponse.ok || !Array.isArray(companies) || !companies[0]?.id) throw new Error('Company information is unavailable.');
      const values = flow.values;
      let path: string; let body: Record<string, unknown>;
      if (flow.kind === 'booking') {
        const start = parseAmmanDateTime(values.date, values.start);
        const end = parseAmmanDateTime(values.date, values.end);
        if (!start || !end || end <= start) throw new Error('The booking date or time is invalid.');
        path = '/api/portal/bookings';
        body = { companyId: companies[0].id, facilityArea: values.court, startTime: start.toISOString(), endTime: end.toISOString(), customerName: values.customer, customerPhone: values.phone || null, status: 'PENDING', source: 'ADMIN' };
      } else {
        const amount = Number(values.amount);
        if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('The invoice amount is invalid.');
        path = '/api/portal/invoices';
        body = { companyId: companies[0].id, clientName: values.customer, description: values.description, amount, subtotal: amount, currency: 'JOD', status: 'DRAFT', lineItems: [{ description: values.description, quantity: 1, unitPrice: amount, lineTotal: amount }] };
      }
      const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || result.error || 'The action could not be completed.');
      if (!result.id) throw new Error('The server did not return an identifier. Check the relevant page before retrying.');
      const answer = flow.kind === 'booking' ? (language === 'ar' ? 'تم إنشاء الحجز المعلّق.' : 'The pending booking was created.') : (language === 'ar' ? `تم إنشاء مسودة الفاتورة ${result.number || ''}.` : `Draft invoice ${result.number || ''} was created.`);
      const warning = Array.isArray(result.warnings) ? result.warnings.join(' ') : '';
      setMessages(current => [...current, { role: 'assistant', content: `${answer}${warning ? ` ${warning}` : ''}`, link: flow.kind === 'booking' ? { href: '/bookings', label: 'Bookings / الحجوزات' } : { href: `/invoices/${encodeURIComponent(result.id)}`, label: 'Open invoice / فتح الفاتورة' } }]);
      speak(answer); setFlow(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The action could not be completed.';
      setMessages(current => [...current, { role: 'assistant', content: `${message} Check the relevant page before retrying if the connection was interrupted.` }]);
      setFlow(null);
    } finally { setBusy(false); }
  }

  async function send(text: string) {
    const question = text.trim(); if (!question || busy) return;
    const history: Message[] = [...messages, { role: 'user', content: question }];
    setMessages(history); setInput(''); setBusy(true); setStatus('');
    const workflow = flow ? advanceAssistantFlow(flow, question, language) : startAssistantFlow(question, language);
    if (workflow) {
      setFlow(workflow.flow); setMessages([...history, { role: 'assistant', content: workflow.reply }]);
      setBusy(false); speak(workflow.reply); return;
    }
    const search = /^(?:find|search(?: for)?|ابحث عن|ابحثي عن|بحث عن)\s+(.+)$/i.exec(question);
    if (search) {
      try {
        const response = await fetch(`/api/portal/assistant-search?${new URLSearchParams({ q: search[1].trim() })}`, { cache: 'no-store' });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Search is unavailable.');
        const rows = result.registrations as Array<{ customerName: string; packageName: string; status: string; isFrozen: boolean }>;
        const answer = rows.length ? rows.map(row => `${row.customerName} — ${row.packageName} — ${row.isFrozen ? 'FROZEN' : row.status}`).join('\n') : (language === 'ar' ? 'لم أجد تسجيلات مطابقة.' : 'No matching registrations found.');
        setMessages([...history, { role: 'assistant', content: answer, link: { href: '/registrations', label: 'Registrations / التسجيلات' } }]);
        speak(answer);
      } catch (error) { setStatus(error instanceof Error ? error.message : 'Search is unavailable.'); }
      setBusy(false); return;
    }
    const reply = (content: string, link?: Message['link']) => { setMessages([...history, { role: 'assistant', content, link }]); setBusy(false); speak(content); };
    const page = findPage(question);
    if (page && wantsPage(question)) { reply(language === 'ar' ? 'يمكنك فتح الصفحة من هنا.' : 'You can open the page here.', page); return; }
    const topic = detectTopic(question);
    if (topic) {
      try {
        const response = await fetch('/api/portal/assistant-context', { cache: 'no-store' });
        if (!response.ok) throw new Error('unavailable');
        reply(answerTopic(topic, await response.json() as AssistantFacts, language), findPage(topicPage[topic]) || undefined);
      } catch { reply(language === 'ar' ? 'البيانات غير متاحة الآن. حاول مرة أخرى.' : 'Portal data is unavailable right now. Please try again.'); }
      return;
    }
    if (page) { reply(language === 'ar' ? 'يمكنك فتح الصفحة من هنا.' : 'You can open the page here.', page); return; }
    reply(helpText(language, isGreeting(question)));
  }

  return <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end print:hidden">
    {open && <section aria-label="Portal assistant" className="mb-3 flex h-[min(600px,75vh)] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-ui-border bg-[#0f1826] shadow-2xl">
      <header className="flex items-center justify-between border-b border-ui-border p-4"><strong>Infinity Assistant / المساعد</strong><button type="button" aria-label="Close assistant" onClick={() => setOpen(false)}><XMarkIcon className="h-5 w-5" /></button></header>
      <div className="flex items-center gap-3 border-b border-ui-border px-4 py-2 text-sm"><select aria-label="Language" value={language} onChange={e => setLanguage(e.target.value as 'en' | 'ar')}><option value="en">English</option><option value="ar">العربية</option></select><button type="button" onClick={() => setVoice(!voice)} aria-pressed={voice} className="flex items-center gap-1"><SpeakerWaveIcon className="h-4 w-4" />{voice ? 'Voice on' : 'Voice off'}</button></div>
      <div ref={log} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite"><p className="text-xs text-ui-textMuted">{language === 'ar' ? 'الإجابات من بيانات البوابة الحالية. قد يستخدم الإدخال الصوتي خدمة المتصفح.' : 'Answers come from your live portal data. Speech input may use your browser’s online service.'}</p>{messages.map((message, index) => <div key={index} className={`rounded-xl p-3 text-sm ${message.role === 'user' ? 'ml-7 bg-brand-primaryBlue text-white' : 'mr-7 bg-ui-softBg text-ui-textPrimary'}`} dir="auto"><p className="whitespace-pre-wrap">{message.content}</p>{message.link && <Link className="mt-2 inline-block underline" href={message.link.href} onClick={() => setOpen(false)}>{message.link.label}</Link>}</div>)}{status && <p className="text-xs text-ui-textMuted" role="status">{status}</p>}{flow?.step === 'confirm' && <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void confirmFlow()} className="rounded-lg bg-brand-primaryBlue px-3 py-2 text-sm text-white disabled:opacity-50">{language === 'ar' ? 'تأكيد' : 'Confirm'}</button><button type="button" disabled={busy} onClick={() => { setFlow(null); setMessages(current => [...current, { role: 'assistant', content: language === 'ar' ? 'تم الإلغاء ولم يتم إنشاء شيء.' : 'Cancelled. Nothing was created.' }]); }} className="rounded-lg border border-ui-border px-3 py-2 text-sm">{language === 'ar' ? 'إلغاء' : 'Cancel'}</button></div>}</div>
      {!flow && <div className="flex flex-wrap gap-2 px-3 pb-3" dir={language === 'ar' ? 'rtl' : 'ltr'}>{suggestions[language].map(text => <button key={text} type="button" disabled={busy} onClick={() => void send(text)} className="rounded-full border border-ui-border px-3 py-1.5 text-xs text-ui-textPrimary hover:bg-ui-softBg disabled:opacity-50">{text}</button>)}</div>}
      <form onSubmit={event => { event.preventDefault(); void send(input); }} className="flex gap-2 border-t border-ui-border p-3"><button type="button" aria-label="Speak" aria-pressed={listening} onClick={microphone} className="rounded-lg border border-ui-border p-2"><MicrophoneIcon className="h-5 w-5" /></button><input value={input} onChange={e => setInput(e.target.value)} aria-label="Message" dir="auto" placeholder={language === 'ar' ? 'اكتب رسالتك' : 'Ask a question'} className="min-w-0 flex-1 rounded-lg border border-ui-border bg-ui-surface p-2 text-sm" /><button disabled={busy || !input.trim()} className="rounded-lg bg-brand-primaryBlue px-3 py-2 text-sm text-white disabled:opacity-50">{language === 'ar' ? 'إرسال' : 'Send'}</button></form>
    </section>}
    <button type="button" onClick={() => setOpen(!open)} aria-label="Open portal assistant" className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-primaryBlue text-white shadow-xl"><ChatBubbleLeftRightIcon className="h-7 w-7" /></button>
  </div>;
}
