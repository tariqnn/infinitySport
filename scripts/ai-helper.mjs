/**
 * Lends this computer's local AI (Ollama) and voice to the Infinity Sports portal assistant.
 * It only makes outgoing calls; nothing on this computer is opened to the internet.
 * It passes questions to one model in Ollama, and speech to ai-voice.py. It cannot read files or run anything else, and it never logs a question.
 * Start: scripts/start-ai-helper.cmd    Stop: close the window.
 * Key: ~/.infinity/ai-helper.key (its SHA-256 fingerprint is in apps/portal/lib/aiBridge.ts).
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const SERVER = process.env.INFINITY_PORTAL_URL ?? 'https://portal.infinitysportsjo.com';
const OLLAMA = 'http://127.0.0.1:11434';
const MODEL = 'qwen3.5:9b';
const PYTHON = join(homedir(), '.infinity', 'voice', 'env', 'Scripts', 'python.exe');
const key = readFileSync(process.env.INFINITY_KEY_FILE ?? join(homedir(), '.infinity', 'ai-helper.key'), 'utf8').trim();
const headers = { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const say = (...words) => console.log(new Date().toLocaleTimeString('en-GB'), ...words);

/** Ollama reloads the model, about 20 seconds, whenever the size of its memory changes. So use the size another program already loaded it with. */
async function fitting(options) {
  try {
    const { models } = await (await fetch(`${OLLAMA}/api/ps`, { signal: AbortSignal.timeout(2_000) })).json();
    const loaded = models.find((model) => model.name === MODEL)?.context_length;
    return loaded > options.num_ctx ? { ...options, num_ctx: loaded } : options;
  } catch { return options; }
}

let voice = null; let count = 0;
// Fixed sentences are said again and again. Kept in memory only, never on disk.
const spoken = new Map();
const waiting = new Map();
function startVoice() {
  if (!existsSync(PYTHON)) return null;
  const child = spawn(PYTHON, [fileURLToPath(new URL('./ai-voice.py', import.meta.url))], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf8' } });
  const stop = () => { if (voice === child) { voice = null; waiting.forEach((done) => done({ error: 'stopped' })); waiting.clear(); } };
  child.on('error', stop); child.on('exit', stop); child.stdin.on('error', stop);
  createInterface({ input: child.stdout }).on('line', (line) => { try { const { id, ...data } = JSON.parse(line); waiting.get(id)?.(data); waiting.delete(id); } catch { /* not an answer */ } });
  return child;
}
async function useVoice(job) {
  const sentence = job.kind === 'speak' ? `${job.language} ${job.text}` : '';
  if (spoken.has(sentence)) return { status: 200, answer: spoken.get(sentence) };
  voice ??= startVoice();
  if (!voice) return { status: 503, answer: '{}' };
  const id = `v${++count}`;
  const result = await Promise.race([new Promise((done) => { waiting.set(id, done); voice.stdin.write(`${JSON.stringify({ ...job, id })}\n`); }), sleep(60_000).then(() => ({ error: 'slow' }))]);
  waiting.delete(id);
  if (sentence && !result.error) { spoken.set(sentence, JSON.stringify(result)); if (spoken.size > 60) spoken.delete(spoken.keys().next().value); }
  return { status: result.error ? 503 : 200, answer: JSON.stringify(result) };
}

async function solve(body) {
  if (body?.kind === 'listen' || body?.kind === 'speak') return useVoice(body);
  if (body?.model !== MODEL) return { status: 400, answer: '{}' };
  try {
    const response = await fetch(`${OLLAMA}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, stream: false, options: await fitting(body.options ?? {}) }), signal: AbortSignal.timeout(110_000) });
    const answer = await response.text();
    let speed = '';
    try { const { prompt_eval_count: read, prompt_eval_duration: readTime, eval_count: wrote, eval_duration: writeTime } = JSON.parse(answer); speed = `, read ${read} in ${(readTime / 1e9).toFixed(1)} s, wrote ${wrote} in ${(writeTime / 1e9).toFixed(1)} s`; } catch { /* only for the log */ }
    return { status: response.status, answer, speed };
  } catch { return { status: 503, answer: '{}' }; }
}

let down = false;
async function work() {
  for (;;) {
    try {
      const response = await fetch(`${SERVER}/api/ai-bridge`, { headers, signal: AbortSignal.timeout(40_000) });
      if (!response.ok) throw new Error(`the portal said ${response.status}`);
      const { job } = await response.json();
      if (down) say('Connected again.');
      down = false;
      if (!job) continue;
      const started = Date.now();
      let body = null;
      try { body = JSON.parse(job.body); } catch { /* answered with 400 below */ }
      const result = await solve(body);
      await fetch(`${SERVER}/api/ai-bridge`, { method: 'POST', headers, body: JSON.stringify({ id: job.id, status: result.status, answer: result.answer }), signal: AbortSignal.timeout(20_000) });
      say(`${{ listen: 'heard', speak: 'spoke' }[body?.kind] ?? 'answered'} (${result.status}) in ${((Date.now() - started) / 1000).toFixed(1)} s${result.speed ?? ''}`);
    } catch (error) {
      if (!down) say('No connection, trying again:', error.message);
      down = true;
      await sleep(5_000);
    }
  }
}

voice = startVoice();
say(`Ready. Answering for ${SERVER} with ${MODEL}, voice ${voice ? 'on' : 'off'}. Close this window to stop.`);
// A few at a time, so the next sentence is spoken while the last one plays.
await Promise.all([work(), work(), work()]);
