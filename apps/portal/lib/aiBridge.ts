import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';

/**
 * Talks to the AI model behind the portal assistant. Three ways, in this order:
 * 1. AI_URL + AI_KEY (+ AI_MODEL): a hosted service that speaks the OpenAI format.
 * 2. The helper: the question waits here until scripts/ai-helper.mjs, running on the
 *    owner's computer, fetches it, answers it with the model there and sends the answer back.
 *    That computer only makes outgoing calls, so nothing on it is reachable from the internet.
 * 3. In development: Ollama on this machine.
 * Questions live in memory for a few seconds. They are never logged or stored.
 */
type Call = { id?: string; function: { name: string; arguments: Record<string, unknown> } };
export type AiMessage = { role: 'system' | 'user' | 'assistant' | 'tool'; content: string; tool_calls?: Call[]; tool_name?: string };
export type AiRequest = { messages: AiMessage[]; tools: unknown[]; maxTokens?: number };
export class AiOffline extends Error {}

const LOCAL_MODEL = 'qwen3.5:9b';
const PICKUP_MS = 8_000;
const HELPER_ALIVE_MS = 45_000;

type Job = { id: string; body: string; taken: boolean; createdAt: number; done: (status: number, answer: string) => void };
type State = { jobs: Map<string, Job>; pollers: Set<() => void>; lastSeen: number };
const shared = globalThis as unknown as { __portalAiBridge?: State };
const state = (shared.__portalAiBridge ??= { jobs: new Map(), pollers: new Set(), lastSeen: 0 });

/** Fingerprint of the helper's key. It cannot be turned back into the key, so it is safe here. AI_BRIDGE_HASH=off closes the door. */
const HELPER_KEY_HASH = 'dc427d3f46256942772ef0e229cd78e0187f56a68441e99407eaa3be690b954c';
const hash = () => { const set = process.env.AI_BRIDGE_HASH?.trim() || (process.env.NODE_ENV === 'production' ? HELPER_KEY_HASH : ''); return /^[0-9a-f]{64}$/.test(set) ? set : ''; };
const hosted = () => {
  const url = process.env.AI_URL?.trim().replace(/\/$/, '');
  const key = process.env.AI_KEY?.trim();
  return url && key ? { url, key, model: process.env.AI_MODEL?.trim() || 'Qwen3.5-9B' } : null;
};

/** The assistant speaks Ollama's format; this rewrites a question for the OpenAI format. */
export function toOpenAi(input: AiRequest, model: string) {
  let count = 0;
  let open: string[] = [];
  const messages = input.messages.map((message, index) => {
    if (message.role === 'tool') return { role: 'tool', tool_call_id: open.shift() ?? `call_${count}`, content: message.content };
    if (message.tool_calls?.length) {
      open = message.tool_calls.map(() => `call_${++count}`);
      return {
        role: 'assistant', content: message.content || null,
        tool_calls: message.tool_calls.map((call, i) => ({ id: open[i], type: 'function', function: { name: call.function.name, arguments: JSON.stringify(call.function.arguments ?? {}) } })),
      };
    }
    // Some models refuse a system message that is not the first one.
    if (message.role === 'system' && index) return { role: 'user', content: `[Instruction from the portal, not from the user] ${message.content}` };
    return { role: message.role, content: message.content };
  });
  return { model, messages, tools: input.tools, stream: false, temperature: 0.2, max_tokens: input.maxTokens ?? 900, chat_template_kwargs: { enable_thinking: false } };
}

export function fromOpenAi(answer: any): AiMessage {
  const message = answer?.choices?.[0]?.message;
  if (!message) throw new Error('Empty answer from the AI service.');
  const args = (value?: string) => { try { const parsed = JSON.parse(value || '{}'); return parsed && typeof parsed === 'object' ? parsed : {}; } catch { return {}; } };
  return {
    role: 'assistant', content: message.content ?? '',
    ...(message.tool_calls?.length ? { tool_calls: message.tool_calls.map((call: any) => ({ function: { name: String(call.function?.name), arguments: args(call.function?.arguments) } })) } : {}),
  };
}

async function askHosted(service: { url: string; key: string; model: string }, input: AiRequest, timeoutMs: number) {
  const send = () => fetch(`${service.url}/chat/completions`, {
    method: 'POST', signal: AbortSignal.timeout(timeoutMs),
    headers: { authorization: `Bearer ${service.key}`, 'content-type': 'application/json' },
    body: JSON.stringify(toOpenAi(input, service.model)),
  });
  let response = await send();
  if (response.status === 429 || response.status >= 500) { await new Promise((done) => setTimeout(done, 1500)); response = await send(); }
  if (!response.ok) throw new AiOffline(`The AI service answered ${response.status}.`);
  return fromOpenAi(await response.json());
}

function askHelper(body: string, timeoutMs: number) {
  if (Date.now() - state.lastSeen > HELPER_ALIVE_MS && !state.pollers.size) throw new AiOffline('The AI helper is not running.');
  return new Promise<{ status: number; answer: string }>((resolve, reject) => {
    const id = randomUUID();
    const timers: NodeJS.Timeout[] = [];
    const finish = () => { state.jobs.delete(id); timers.forEach(clearTimeout); };
    const job: Job = { id, body, taken: false, createdAt: Date.now(), done: (status, answer) => { finish(); resolve({ status, answer }); } };
    state.jobs.set(id, job);
    timers.push(setTimeout(() => { if (!job.taken) { finish(); reject(new AiOffline('The AI helper did not pick up the question.')); } }, PICKUP_MS));
    timers.push(setTimeout(() => { finish(); reject(new AiOffline('The AI helper took too long.')); }, timeoutMs));
    state.pollers.forEach((wake) => wake());
  });
}

export async function askAi(input: AiRequest, timeoutMs = 90_000): Promise<AiMessage> {
  const service = hosted();
  try {
    if (service) return await askHosted(service, input, timeoutMs);
    const body = JSON.stringify({
      model: LOCAL_MODEL, messages: input.messages, tools: input.tools, stream: false, think: false, keep_alive: '1h',
      options: { temperature: 0.2, num_ctx: 8192, num_predict: input.maxTokens ?? 900 },
    });
    let result: { status: number; answer: string };
    if (hash()) result = await askHelper(body, timeoutMs);
    else if (process.env.NODE_ENV !== 'production') {
      const response = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', signal: AbortSignal.timeout(timeoutMs), headers: { 'content-type': 'application/json' }, body });
      result = { status: response.status, answer: await response.text() };
    } else throw new AiOffline('No AI service is set up.');
    if (result.status !== 200) throw new AiOffline(`The AI model answered ${result.status}.`);
    const message = JSON.parse(result.answer)?.message;
    if (!message) throw new AiOffline('The AI model sent an empty answer.');
    return { role: 'assistant', content: String(message.content ?? ''), ...(message.tool_calls?.length ? { tool_calls: message.tool_calls } : {}) };
  } catch (error) {
    if (error instanceof AiOffline) throw error;
    throw new AiOffline(error instanceof Error ? error.message : 'The AI is unavailable.');
  }
}

/** Speech to words, and words to speech. Only the owner's computer does this, so recordings go nowhere else. */
export async function useVoice(job: { kind: 'listen'; audio: string; language: string } | { kind: 'speak'; text: string; language: string }): Promise<Record<string, unknown>> {
  const result = await askHelper(JSON.stringify(job), 45_000);
  if (result.status !== 200) throw new AiOffline('The voice is not available.');
  return JSON.parse(result.answer);
}

/* ---------------- the helper's side (/api/ai-bridge) ---------------- */
export function helperAllowed(header: string | null): boolean {
  const expected = hash();
  if (!expected || !header?.startsWith('Bearer ')) return false;
  return timingSafeEqual(createHash('sha256').update(header.slice(7)).digest(), Buffer.from(expected, 'hex'));
}

/** Waits up to `waitMs` for a question, so the helper asks a few times a minute and still answers at once. */
export async function takeJob(waitMs: number, signal: AbortSignal): Promise<{ id: string; body: string } | null> {
  state.lastSeen = Date.now();
  const next = () => {
    for (const job of state.jobs.values()) if (!job.taken) { job.taken = true; return { id: job.id, body: job.body }; }
    return null;
  };
  const ready = next();
  if (ready || signal.aborted) return ready;
  return new Promise((resolve) => {
    const stop = (job: { id: string; body: string } | null) => {
      clearTimeout(timer); state.pollers.delete(wake); signal.removeEventListener('abort', gone);
      state.lastSeen = Date.now(); resolve(job);
    };
    const wake = () => { const job = next(); if (job) stop(job); };
    const gone = () => stop(null);
    const timer = setTimeout(() => stop(null), waitMs);
    state.pollers.add(wake); signal.addEventListener('abort', gone);
  });
}

export function answerJob(id: string, status: number, answer: string): boolean {
  state.lastSeen = Date.now();
  const job = state.jobs.get(id);
  if (!job?.taken) return false;
  job.done(status, answer);
  return true;
}
