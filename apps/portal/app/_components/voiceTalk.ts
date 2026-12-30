import type { Language } from '../../lib/language';
import { sentences, spokenText } from '../../lib/spokenText';

/** Microphone and loudspeaker of the assistant. Recordings are sent once to be written out, and kept nowhere. */
export class VoiceProblem extends Error {
  constructor(readonly kind: 'microphone' | 'offline' | 'signin') { super(kind); }
}

const END_SILENCE_MS = 800;
const GIVE_UP_MS = 45_000;
const LONGEST_MS = 60_000;
const loudness = (samples: Float32Array) => Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);

/** A long first sentence is cut at its first comma, so the talking starts while the rest is still being made. */
export function quickStart(parts: string[]) {
  const cut = (parts[0] ?? '').length > 40 ? parts[0].slice(0, 70).search(/(?<=.{12})[،,]\s/u) : -1;
  return cut < 0 ? parts : [parts[0].slice(0, cut + 1), parts[0].slice(cut + 1).trim(), ...parts.slice(1)];
}

export class VoiceTalk {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: AudioBufferSourceNode | null = null;
  private turn = 0;
  private stopListening: (() => void) | null = null;
  private finishSound: (() => void) | null = null;
  private ready = new Map<string, AudioBuffer>();
  playing = false;
  /** True from the moment an answer is being made until its last word. */
  private saying = false;
  private startedPlaying = 0;
  private heardLevel = 0;
  private speaker: AnalyserNode | null = null;
  private micOff = false;
  /** The last recording began by speaking over the assistant. */
  interrupted = false;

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

  /** How loud the person or the assistant is right now, 0 to 1, for the moving circle. */
  level() {
    if (!this.playing || !this.speaker) return this.heardLevel;
    const samples = new Float32Array(this.speaker.fftSize);
    this.speaker.getFloatTimeDomainData(samples);
    return Math.min(1, loudness(samples) * 5);
  }

  mute(off: boolean) { this.micOff = off; this.heardLevel = 0; this.stream?.getAudioTracks().forEach((track) => { track.enabled = !off; }); }

  /**
   * Waits for someone to speak and stop. Null when nobody speaks for a while, or when it was stopped.
   * It may start while the assistant is talking: speaking over the assistant silences it, like in a normal conversation.
   */
  listen(): Promise<Blob | null> {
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
      return { recorder, parts, since: Date.now() };
    };
    this.interrupted = false;
    return new Promise((resolve) => {
      let current = record();
      let floor = 0.004; let echo = 0.01; let loud = 0; let spoke = false; let quiet = 0; let answering = false;
      let started = Date.now(); let last = started;
      const again = () => { current.recorder.stop(); current = record(); };
      const finish = (keep: boolean) => {
        clearInterval(timer); input.disconnect(); this.stopListening = null; this.heardLevel = 0;
        const { recorder, parts } = current;
        recorder.onstop = () => resolve(keep && parts.length ? new Blob(parts, { type: (recorder.mimeType || 'audio/webm').split(';')[0] }) : null);
        if (recorder.state === 'inactive') resolve(null); else recorder.stop();
      };
      const timer = setInterval(() => {
        const now = Date.now(); const passed = Math.min(now - last, 200); last = now;
        if (!stream.active) { finish(false); return; }
        if (this.micOff) { started = now; loud = 0; spoke = false; return; }
        analyser.getFloatTimeDomainData(samples);
        const level = loudness(samples);
        if (this.saying) {
          answering = true; started = now;
          // The loudspeaker leaks a little into the microphone, so interrupting takes a clearly louder voice for a moment.
          const learning = this.playing && now - this.startedPlaying < 500;
          const bar = this.playing ? Math.max(0.03, echo * 3) : Math.max(0.015, floor * 4);
          if (learning) echo = Math.max(echo, level); else if (level < bar) echo = echo * 0.98 + level * 0.02;
          // The short pauses inside "no no, wait" must not start the count again.
          loud = !learning && level > bar ? loud + passed : Math.max(0, loud - passed * 0.35);
          if (loud >= 280) { this.quiet(); this.interrupted = true; spoke = true; quiet = 0; }
          else if (!loud && now - current.since > 1200) again();
          return;
        }
        if (answering) { answering = false; if (!spoke) { again(); started = now; loud = 0; quiet = 0; return; } }
        this.heardLevel = Math.min(1, level * 9);
        const voice = level > Math.max(0.01, floor * (spoke ? 2.2 : 3));
        if (voice) { loud += passed; quiet = 0; if (loud > 160) spoke = true; }
        else { quiet += passed; if (!spoke) loud = Math.max(0, loud - passed); floor = floor * 0.95 + Math.min(level, 0.03) * 0.05; }
        if (spoke && quiet >= END_SILENCE_MS) finish(true);
        else if (now - started > (spoke ? LONGEST_MS : GIVE_UP_MS)) finish(spoke);
      }, 40);
      this.stopListening = () => finish(false);
    });
  }

  /** The words, and the language they were spoken in. `language` is only the one used so far. */
  async understand(recording: Blob, language: Language): Promise<{ text: string; language: Language }> {
    const send = () => fetch(`/api/portal/assistant/voice?language=${language}`, { method: 'POST', headers: { 'Content-Type': recording.type }, body: recording }).catch(() => null);
    let response = await send();
    // One hiccup must not end the conversation.
    if (!response || response.status >= 500) { await new Promise((done) => setTimeout(done, 400)); response = await send(); }
    if (response?.status === 401) throw new VoiceProblem('signin');
    if (!response?.ok) throw new VoiceProblem('offline');
    const heard = await response.json();
    return { text: String(heard.text ?? '').trim(), language: heard.language === 'ar' ? 'ar' : 'en' };
  }

  /** Makes a short phrase ahead of time, so it can be said without a wait. */
  prepare(text: string, language: Language) { if (!this.ready.has(text)) void this.fetchSound(text, language).then((sound) => this.ready.set(text, sound), () => undefined); }
  sayReady(text: string, language: Language) { if (this.ready.has(text)) void this.say(text, language); }

  private async fetchSound(text: string, language: Language) {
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
      source.buffer = buffer; 
      if (!this.speaker) { this.speaker = context.createAnalyser(); this.speaker.fftSize = 512; this.speaker.connect(context.destination); }
      source.connect(this.speaker);
      this.source = source; this.finishSound = resolve;
      source.onended = () => resolve();
      source.start();
    });
  }

  /** The browser's own voice, only when the natural one cannot be reached. */
  private playBasic(text: string, language: Language) {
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
  async say(answer: string, language: Language, onStart?: () => void) {
    this.quiet();
    const turn = this.turn;
    const parts = quickStart(sentences(spokenText(answer, language)));
    if (!parts.length) return;
    this.saying = true;
    try {
      const make = (index: number) => { const sound = this.fetchSound(parts[index], language); sound.catch(() => undefined); return sound; };
      let next: Promise<AudioBuffer> | null = make(0);
      for (let i = 0; i < parts.length && next; i += 1) {
        let buffer: AudioBuffer | null = null;
        try { buffer = await next; } catch { /* the browser's voice reads the rest */ }
        if (turn !== this.turn) return;
        if (!this.playing) this.startedPlaying = Date.now();
        this.playing = true; if (i === 0) onStart?.();
        if (!buffer) { await this.playBasic(parts.slice(i).join(' '), language); return; }
        next = i + 1 < parts.length ? make(i + 1) : null;
        await this.play(buffer);
        if (turn !== this.turn) return;
      }
    } finally { if (turn === this.turn) { this.playing = false; this.saying = false; } }
  }

  /** Stops talking at once. */
  quiet() {
    this.turn += 1; this.playing = false; this.saying = false;
    try { this.source?.stop(); } catch { /* it had already ended */ }
    this.source = null;
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
    this.finishSound?.(); this.finishSound = null;
  }

  /** Ends the conversation and lets go of the microphone. */
  end() {
    this.quiet(); this.stopListening?.();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null; this.micOff = false;
  }
}
