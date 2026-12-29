'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChatBubbleLeftRightIcon, MicrophoneIcon, SpeakerWaveIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { parseAmmanDateTime } from '../../../../lib/ammanTime';
import { advanceAssistantFlow, startAssistantFlow, type AssistantFlow } from './assistantWorkflow';

type Message = { role: 'user' | 'assistant'; content: string; link?: { href: string; label: string } };
type SpeechRecognitionLike = { lang: string; interimResults: boolean; onresult: ((event: any) => void) | null; onerror: ((event: any) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void };
const links = [
  { pattern: /booking|reservation|حجز|الحجوزات/i, href: '/bookings', label: 'Bookings / الحجوزات' },
  { pattern: /registration|register|player|تسجيل|التسجيل|اللاعب/i, href: '/registrations', label: 'Registrations / التسجيلات' },
  { pattern: /invoice|finance|payment|فاتور|مالي|المدفوع/i, href: '/financials', label: 'Financials / المالية' },
  { pattern: /coach|مدرب/i, href: '/coaches', label: 'Coaches / المدربين' },
  { pattern: /dashboard|home|الرئيسية|الرئيسيه/i, href: '/', label: 'Dashboard / الرئيسية' },
];

export function PortalAssistant() {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<'en' | 'ar'>('en');
  const [voice, setVoice] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [flow, setFlow] = useState<AssistantFlow | null>(null);
  const worker = useRef<Worker | null>(null);
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const [listening, setListening] = useState(false);

  useEffect(() => () => { recognition.current?.stop(); worker.current?.terminate(); window.speechSynthesis?.cancel(); }, []);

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

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const question = input.trim(); if (!question || busy) return;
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
    const create = /create|new|add|انشئ|إنشاء|أضف|اضف|جديد/i.test(question);
    const requestedRoute = links.find(item => item.pattern.test(question));
    const route = create && requestedRoute?.href === '/bookings' ? { ...requestedRoute, href: '/bookings?new=booking', label: 'Create booking / حجز جديد' }
      : create && requestedRoute?.href === '/financials' && /invoice|فاتور/i.test(question) ? { ...requestedRoute, href: '/bookings?new=invoice', label: 'Create invoice / فاتورة جديدة' }
      : requestedRoute;
    const wantsNavigation = /open|show|go to|create|new|افتح|افتحي|عرض|انشئ|إنشاء|جديد/i.test(question);
    if (route && wantsNavigation) {
      const answer = language === 'ar' ? 'يمكنك فتح الصفحة التالية وإكمال الإجراء فيها.' : 'Open this page to review and complete the action.';
      setMessages([...history, { role: 'assistant', content: answer, link: route }]); setBusy(false); speak(answer); return;
    }
    try {
      let facts = 'Current portal data is unavailable.';
      try {
        const response = await fetch('/api/portal/assistant-context', { cache: 'no-store' });
        if (response.ok) {
          const data = await response.json();
          facts = `Current registrations: ${data.registrations}. Active registrations: ${data.activeRegistrations}.`;
          if (/how many|count|number of|كم|عدد/i.test(question) && /registration|players|members|تسجيل|اللاعب|الاشتراك/i.test(question)) {
            const answer = language === 'ar' ? `عدد التسجيلات النشطة: ${data.activeRegistrations}. إجمالي التسجيلات: ${data.registrations}.` : `Active registrations: ${data.activeRegistrations}. Total registrations: ${data.registrations}.`;
            setMessages([...history, { role: 'assistant', content: answer }]); setBusy(false); speak(answer); return;
          }
          if (/how many|count|number of|كم|عدد/i.test(question) && /booking|reservation|حجز|الحجز/i.test(question)) {
            const answer = language === 'ar' ? `عدد حجوزات اليوم بتوقيت عمّان: ${data.bookingsToday}.` : `Bookings today in Amman: ${data.bookingsToday}.`;
            setMessages([...history, { role: 'assistant', content: answer }]); setBusy(false); speak(answer); return;
          }
          if (/invoice|invoices|فاتور/i.test(question) && /outstanding|unpaid|pending|مستحق|غير مدفوع/i.test(question)) {
            const answer = language === 'ar' ? `الفواتير المستحقة: ${data.outstandingInvoices}، بقيمة متبقية ${data.outstandingAmount} دينار.` : `Outstanding invoices: ${data.outstandingInvoices}; remaining balance: JOD ${data.outstandingAmount}.`;
            setMessages([...history, { role: 'assistant', content: answer }]); setBusy(false); speak(answer); return;
          }
        }
      } catch { /* No data is better than guessed data. */ }
      if (!worker.current) worker.current = new Worker(new URL('./assistant.worker.ts', import.meta.url), { type: 'module' });
      const localWorker = worker.current;
      localWorker.onmessage = event => {
        if (event.data.type === 'status') setStatus(event.data.text);
        else if (event.data.type === 'progress') setStatus(`Downloading model: ${event.data.percent}%`);
        else if (event.data.type === 'answer') { const answer = String(event.data.text); setMessages(current => [...current, { role: 'assistant', content: answer }]); setBusy(false); setStatus(''); speak(answer); }
        else if (event.data.type === 'error') { setStatus('Could not start the local assistant. Check device memory and internet connection, then retry.'); setBusy(false); }
      };
      localWorker.onerror = () => { setStatus('Could not start the local assistant on this device.'); setBusy(false); localWorker.terminate(); worker.current = null; };
      localWorker.postMessage({ messages: [{ role: 'system', content: `You are a concise Infinity Sports portal assistant. Reply in ${language === 'ar' ? 'Arabic' : 'English'}. Never invent portal data or claim to have made changes. The following verified facts are the only current data you know: ${facts} If asked to change data, direct the user to the relevant page.` }, ...history.slice(-6).map(({ role, content }) => ({ role, content }))] });
    } catch { setStatus('Could not start the local assistant.'); setBusy(false); }
  }

  return <div className="fixed bottom-4 right-4 z-40 print:hidden">
    {open && <section aria-label="Portal assistant" className="mb-3 flex h-[min(600px,75vh)] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-ui-border bg-ui-surface shadow-2xl">
      <header className="flex items-center justify-between border-b border-ui-border p-4"><strong>Infinity Assistant / المساعد</strong><button type="button" aria-label="Close assistant" onClick={() => setOpen(false)}><XMarkIcon className="h-5 w-5" /></button></header>
      <div className="flex items-center gap-3 border-b border-ui-border px-4 py-2 text-sm"><select aria-label="Language" value={language} onChange={e => setLanguage(e.target.value as 'en' | 'ar')}><option value="en">English</option><option value="ar">العربية</option></select><button type="button" onClick={() => setVoice(!voice)} aria-pressed={voice} className="flex items-center gap-1"><SpeakerWaveIcon className="h-4 w-4" />{voice ? 'Voice on' : 'Voice off'}</button></div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite"><p className="text-xs text-ui-textMuted">The AI runs on this device after a one-time model download. Speech input may use your browser's online service. Check important answers. / يعمل المساعد على جهازك بعد تنزيل النموذج؛ قد يستخدم الإدخال الصوتي خدمة المتصفح.</p>{messages.map((message, index) => <div key={index} className={`rounded-xl p-3 text-sm ${message.role === 'user' ? 'ml-7 bg-brand-primaryBlue text-white' : 'mr-7 bg-ui-softBg text-ui-textPrimary'}`} dir="auto"><p className="whitespace-pre-wrap">{message.content}</p>{message.link && <Link className="mt-2 inline-block underline" href={message.link.href} onClick={() => setOpen(false)}>{message.link.label}</Link>}</div>)}{status && <p className="text-xs text-ui-textMuted" role="status">{status}</p>}{flow?.step === 'confirm' && <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void confirmFlow()} className="rounded-lg bg-brand-primaryBlue px-3 py-2 text-sm text-white disabled:opacity-50">{language === 'ar' ? 'تأكيد' : 'Confirm'}</button><button type="button" disabled={busy} onClick={() => { setFlow(null); setMessages(current => [...current, { role: 'assistant', content: language === 'ar' ? 'تم الإلغاء ولم يتم إنشاء شيء.' : 'Cancelled. Nothing was created.' }]); }} className="rounded-lg border border-ui-border px-3 py-2 text-sm">{language === 'ar' ? 'إلغاء' : 'Cancel'}</button></div>}</div>
      {!messages.length && <p className="px-4 pb-2 text-xs text-ui-textMuted">Try “create booking”, “create invoice”, or “find [name]”. / جرّب «حجز جديد» أو «إنشاء فاتورة» أو «ابحث عن [الاسم]».</p>}
      <form onSubmit={send} className="flex gap-2 border-t border-ui-border p-3"><button type="button" aria-label="Speak" aria-pressed={listening} onClick={microphone} className="rounded-lg border border-ui-border p-2"><MicrophoneIcon className="h-5 w-5" /></button><input value={input} onChange={e => setInput(e.target.value)} aria-label="Message" placeholder={language === 'ar' ? 'اكتب رسالتك' : 'Ask a question'} className="min-w-0 flex-1 rounded-lg border border-ui-border bg-ui-surface p-2 text-sm" /><button disabled={busy || !input.trim()} className="rounded-lg bg-brand-primaryBlue px-3 py-2 text-sm text-white disabled:opacity-50">{language === 'ar' ? 'إرسال' : 'Send'}</button></form>
    </section>}
    <button type="button" onClick={() => setOpen(!open)} aria-label="Open portal assistant" className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-primaryBlue text-white shadow-xl"><ChatBubbleLeftRightIcon className="h-7 w-7" /></button>
  </div>;
}
