import { sentences, spokenText } from '../../lib/spokenText';

/** Microphone and loudspeaker of the assistant. Recordings are sent once to be written out, and kept nowhere. */
export class VoiceProblem extends Error {
  constructor(readonly kind: 'microphone' | 'offline' | 'signin') { super(kind); }
}

const END_SILENCE_MS = 1000;
const GIVE_UP_MS = 45_000;
const LONGEST_MS = 60_000;
const languageOf = (text: string) => (/[\u0600-\u06FF]/.test(text) ? 'ar' as const : 'en' as const);

export class VoiceTalk {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: AudioBufferSourceNode | null = null;
  private turn = 0;
  private stopListening: (() => void) | null = null;
  private finishSound: (() => void) | null = null;
  private ready = new Map<string, AudioBuffer>();
  playing = false;

  /** Must be called from a click, or the browser keeps the sound off. */
  private sound() {
    this.context ??= new AudioContext();
    if (this.context.state === 'suspended') void this.context.resume();
    return this.context;
  }
  unlock() { this.sound(); }

  async openMicrophone() {
    this.sound();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new VoiceProblem('microphone');
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch { throw new VoiceProblem('microphone'); }
  }

  /** Waits for someone to speak and stop. Null when nobody speaks for a while, or when it was stopped. */
  listen(onLevel: (level: number) => void): Promise<Blob | null> {
    const stream = this.stream;
    if (!stream) return Promise.resolve(null);
    const context = this.sound();
    const input = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    input.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((item) => MediaRecorder.isTypeSupported(item));
    const record = () => {
      const recorder = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32_000 });
      const parts: Blob[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) parts.push(event.data); };
      recorder.start();
      return { recorder, parts };
    };
    return new Promise((resolve) => {
      let current = record();
      let floor = 0.004; let loud = 0; let spoke = false; let quiet = 0; let muted = false;
      let started = Date.now(); let last = started;
      const finish = (keep: boolean) => {
        clearInterval(timer); input.disconnect(); this.stopListening = null; onLevel(0);
        const { recorder, parts } = current;
        recorder.onstop = () => resolve(keep && parts.length ? new Blob(parts, { type: (recorder.mimeType || 'audio/webm').split(';')[0] }) : null);
        if (recorder.state === 'inactive') resolve(null); else recorder.stop();
      };
      const timer = setInterval(() => {
        const now = Date.now(); const passed = Math.min(now - last, 200); last = now;
        // Never listen to the assistant's own voice.
        if (this.playing) { muted = true; return; }
        if (muted) { muted = false; current.recorder.stop(); current = record(); started = now; loud = 0; quiet = 0; spoke = false; return; }
        analyser.getFloatTimeDomainData(samples);
        const level = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
        onLevel(Math.min(1, level * 9));
        const voice = level > Math.max(0.01, floor * (spoke ? 2.2 : 3));
        if (voice) { loud += passed; quiet = 0; if (loud > 160) spoke = true; }
        else { quiet += passed; if (!spoke) loud = Math.max(0, loud - passed); floor = floor * 0.95 + Math.min(level, 0.03) * 0.05; }
        if (spoke && quiet >= END_SILENCE_MS) finish(true);
        else if (now - started > (spoke ? LONGEST_MS : GIVE_UP_MS)) finish(spoke);
        else if (!stream.active) finish(false);
      }, 40);
      this.stopListening = () => finish(false);
    });
  }

  async understand(recording: Blob, language: 'en' | 'ar'): Promise<string> {
    const response = await fetch(`/api/portal/assistant/voice?language=${language}`, { method: 'POST', headers: { 'Content-Type': recording.type }, body: recording }).catch(() => null);
    if (response?.status === 401) throw new VoiceProblem('signin');
    if (!response?.ok) throw new VoiceProblem('offline');
    return String((await response.json()).text ?? '').trim();
  }

  /** Makes a short phrase ahead of time, so it can be said without a wait. */
  prepare(text: string) { if (!this.ready.has(text)) void this.fetchSound(text, languageOf(text)).then((sound) => this.ready.set(text, sound), () => undefined); }
  sayReady(text: string) { if (this.ready.has(text)) void this.say(text); }

  private async fetchSound(text: string, language: 'en' | 'ar') {
    const known = this.ready.get(text);
    if (known) return known;
    const response = await fetch('/api/portal/assistant/voice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, language }) });
    if (!response.ok) throw new VoiceProblem('offline');
    return this.sound().decodeAudioData(await response.arrayBuffer());
  }

  private play(buffer: AudioBuffer) {
    return new Promise<void>((resolve) => {
      const context = this.sound();
      const source = context.createBufferSource();
      source.buffer = buffer; source.connect(context.destination);
      this.source = source; this.finishSound = resolve;
      source.onended = () => resolve();
      source.start();
    });
  }

  /** The browser's own voice, only when the natural one cannot be reached. */
  private playBasic(text: string, language: 'en' | 'ar') {
    return new Promise<void>((resolve) => {
      const synthesis = window.speechSynthesis;
      // An English voice cannot read Arabic, so stay silent then.
      if (!synthesis || !synthesis.getVoices().some((voice) => voice.lang.toLowerCase().startsWith(language))) { resolve(); return; }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === 'ar' ? 'ar-JO' : 'en-US';
      utterance.onend = () => resolve(); utterance.onerror = () => resolve();
      this.finishSound = resolve;
      synthesis.speak(utterance);
    });
  }

  /** Reads an answer sentence by sentence; the next one is made while the last one plays. */
  async say(answer: string, onStart?: () => void) {
    this.quiet();
    const turn = this.turn;
    const language = languageOf(answer);
    const parts = sentences(spokenText(answer, language));
    if (!parts.length) return;
    try {
      const make = (index: number) => { const sound = this.fetchSound(parts[index], language); sound.catch(() => undefined); return sound; };
      let next: Promise<AudioBuffer> | null = make(0);
      for (let i = 0; i < parts.length && next; i += 1) {
        let buffer: AudioBuffer | null = null;
        try { buffer = await next; } catch { /* the browser's voice reads the rest */ }
        if (turn !== this.turn) return;
        this.playing = true; if (i === 0) onStart?.();
        if (!buffer) { await this.playBasic(parts.slice(i).join(' '), language); return; }
        next = i + 1 < parts.length ? make(i + 1) : null;
        await this.play(buffer);
        if (turn !== this.turn) return;
      }
    } finally { if (turn === this.turn) this.playing = false; }
  }

  /** Stops talking at once. */
  quiet() {
    this.turn += 1; this.playing = false;
    try { this.source?.stop(); } catch { /* it had already ended */ }
    this.source = null;
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
    this.finishSound?.(); this.finishSound = null;
  }

  /** Ends the conversation and lets go of the microphone. */
  end() {
    this.quiet(); this.stopListening?.();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }
}
