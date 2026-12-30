/**
 * Decides when a person started and stopped speaking, from how loud the microphone is.
 * The room's own noise is measured all the time, also while someone speaks: the small gaps between words show it.
 * So a loud hall or a crowd in the background does not count as a person who never stops talking.
 */
const WINDOW_MS = 2_500;
const SMOOTH = 5;

export class TurnDetector {
  private recent: number[] = [];
  private history: { level: number; ms: number }[] = [];
  private span = 0;
  private loud = 0;
  private quiet = 0;
  private peak = 0;
  floor = 0.004;
  spoke = false;

  private readonly endSilence: number;

  constructor(endSilence = 800) { this.endSilence = endSilence; }

  /** Starts again, but remembers the room. */
  reset() { this.loud = 0; this.quiet = 0; this.peak = 0; this.spoke = false; }

  /** They already started, by speaking over the assistant. */
  begin(level: number) { this.spoke = true; this.peak = level; this.quiet = 0; }

  /** Nothing like a voice right now, and nobody has spoken yet. */
  get calm() { return !this.spoke && this.loud === 0; }

  /** `level` is the loudness of the last moment and `ms` how long that was. True when the person has finished. */
  hear(level: number, ms: number) {
    this.recent.push(level);
    if (this.recent.length > SMOOTH) this.recent.shift();
    const now = this.recent.reduce((sum, value) => sum + value, 0) / this.recent.length;
    this.history.push({ level: now, ms }); this.span += ms;
    while (this.span > WINDOW_MS) this.span -= this.history.shift()!.ms;
    const sorted = this.history.map((item) => item.level).sort((a, b) => a - b);
    this.floor = Math.max(0.002, sorted[Math.floor(sorted.length * 0.15)]);
    if (this.spoke) this.peak = Math.max(this.peak * 0.999, now);
    // To begin, a voice must stand out from the room. To go on, it must stay nearer to its own loudness than to the room's.
    const bar = this.spoke ? Math.max(0.007, this.floor * 1.35, this.floor + (this.peak - this.floor) * 0.22) : Math.max(0.01, this.floor * 2);
    if (now > bar) {
      this.loud += ms;
      // A bounce or a shout in the background takes back some of the silence, not all of it.
      this.quiet = Math.max(0, this.quiet - ms * 2.5);
      if (this.loud > 160 && !this.spoke) this.begin(now);
    } else {
      this.quiet += ms;
      if (!this.spoke) this.loud = Math.max(0, this.loud - ms);
    }
    return this.spoke && this.quiet >= this.endSilence;
  }
}
