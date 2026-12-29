/**
 * Lends this computer's local AI (Ollama) to the Infinity Sports portal assistant.
 * It only makes outgoing calls; nothing on this computer is opened to the internet.
 * It passes questions to one model in Ollama. It cannot read files or run anything, and it never logs a question.
 * Start: scripts/start-ai-helper.cmd    Stop: close the window.
 * Key: ~/.infinity/ai-helper.key (its SHA-256 fingerprint is in apps/portal/lib/aiBridge.ts).
 */
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const SERVER = process.env.INFINITY_PORTAL_URL ?? 'https://portal.infinitysportsjo.com';
const OLLAMA = 'http://127.0.0.1:11434';
const MODEL = 'qwen3.5:9b';
const key = readFileSync(process.env.INFINITY_KEY_FILE ?? join(homedir(), '.infinity', 'ai-helper.key'), 'utf8').trim();
const headers = { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const say = (...words) => console.log(new Date().toLocaleTimeString('en-GB'), ...words);

async function solve(text) {
  let body;
  try { body = JSON.parse(text); } catch { return { status: 400, answer: '{}' }; }
  if (body?.model !== MODEL) return { status: 400, answer: '{}' };
  try {
    const response = await fetch(`${OLLAMA}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, stream: false }), signal: AbortSignal.timeout(110_000) });
    return { status: response.status, answer: await response.text() };
  } catch { return { status: 503, answer: '{}' }; }
}

say(`Ready. Answering for ${SERVER} with ${MODEL}. Close this window to stop.`);
let down = false;
for (;;) {
  try {
    const response = await fetch(`${SERVER}/api/ai-bridge`, { headers, signal: AbortSignal.timeout(40_000) });
    if (!response.ok) throw new Error(`the portal said ${response.status}`);
    const { job } = await response.json();
    if (down) say('Connected again.');
    down = false;
    if (!job) continue;
    const started = Date.now();
    const result = await solve(job.body);
    await fetch(`${SERVER}/api/ai-bridge`, { method: 'POST', headers, body: JSON.stringify({ id: job.id, ...result }), signal: AbortSignal.timeout(20_000) });
    say(`answered (${result.status}) in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  } catch (error) {
    if (!down) say('No connection, trying again:', error.message);
    down = true;
    await sleep(5_000);
  }
}
