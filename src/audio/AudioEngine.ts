import { CONFIG } from '../config/config';

export type AudioSource = 'off' | 'mic' | 'file';

export interface AudioLevels {
  bass: number;
  mid: number;
  treble: number;
}

/**
 * Web Audio analysis for microphone or file input. Produces smoothed, auto-gained
 * bass / mid / treble levels (≈0..1.2). Nothing is created until the user opts in.
 */
export class AudioEngine {
  readonly levels: AudioLevels = { bass: 0, mid: 0, treble: 0 };
  sensitivity: number = CONFIG.audio.defaultSensitivity;
  source: AudioSource = 'off';
  fileName = '';

  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private bins: Uint8Array<ArrayBuffer> | null = null;
  private node: AudioNode | null = null;
  private stream: MediaStream | null = null;
  private element: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private readonly peaks = { bass: 0.25, mid: 0.2, treble: 0.12 };
  /** Bumped on every source change so a superseded async request can tell it lost. */
  private generation = 0;

  private ensureContext(): { ctx: AudioContext; analyser: AnalyserNode } {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = CONFIG.audio.fftSize;
      this.analyser.smoothingTimeConstant = 0.72;
      this.bins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    }
    return { ctx: this.ctx, analyser: this.analyser! };
  }

  async useMicrophone(): Promise<void> {
    this.stopSource();
    const gen = this.generation;
    const { ctx, analyser } = this.ensureContext();
    await ctx.resume();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    if (gen !== this.generation) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream;
    const src = ctx.createMediaStreamSource(stream);
    src.connect(analyser); // analysed only, never played back
    this.node = src;
    this.source = 'mic';
  }

  async useFile(file: File): Promise<void> {
    this.stopSource();
    const { ctx, analyser } = this.ensureContext();
    await ctx.resume();
    this.objectUrl = URL.createObjectURL(file);
    const el = new Audio();
    el.src = this.objectUrl;
    el.loop = true;
    el.crossOrigin = 'anonymous';
    this.element = el;
    const src = ctx.createMediaElementSource(el);
    src.connect(analyser);
    analyser.connect(ctx.destination);
    this.node = src;
    this.source = 'file';
    this.fileName = file.name;
    const gen = this.generation;
    try {
      await el.play();
    } catch (err) {
      if (gen !== this.generation) return; // superseded: whoever replaced it already cleaned up
      this.stopSource();
      throw err;
    }
  }

  togglePlayback(): boolean {
    if (!this.element) return false;
    if (this.element.paused) void this.element.play();
    else this.element.pause();
    return !this.element.paused;
  }

  get playing(): boolean {
    return !!this.element && !this.element.paused;
  }

  stopSource() {
    this.generation++;
    this.node?.disconnect();
    this.node = null;
    try {
      this.analyser?.disconnect();
    } catch {
      /* not connected */
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.element) {
      this.element.pause();
      this.element.removeAttribute('src');
      this.element.load();
      this.element = null;
    }
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
    this.source = 'off';
    this.fileName = '';
  }

  /** Advance analysis; dt-based smoothing keeps response identical at any frame rate. */
  update(dt: number) {
    const active = this.source !== 'off' && this.analyser && this.bins && this.ctx;
    let raw: AudioLevels = { bass: 0, mid: 0, treble: 0 };
    if (active) {
      this.analyser!.getByteFrequencyData(this.bins!);
      const nyquist = this.ctx!.sampleRate / 2;
      const band = ([lo, hi]: [number, number]) => {
        const n = this.bins!.length;
        const a = Math.max(1, Math.floor((lo / nyquist) * n));
        const b = Math.min(n - 1, Math.ceil((hi / nyquist) * n));
        let sum = 0;
        for (let i = a; i <= b; i++) sum += this.bins![i];
        return sum / ((b - a + 1) * 255);
      };
      const b = CONFIG.audio.bands;
      raw = { bass: band(b.bass), mid: band(b.mid), treble: band(b.treble) };
    }
    const decay = Math.exp(-dt * 0.12);
    for (const key of ['bass', 'mid', 'treble'] as const) {
      // Slow auto-gain: track the recent peak so quiet and loud sources both read well.
      const floor = key === 'treble' ? 0.06 : 0.1;
      this.peaks[key] = Math.max(raw[key], this.peaks[key] * decay, floor);
      const norm = Math.min(1.25, raw[key] / this.peaks[key]);
      const target = active ? Math.pow(norm, 2.2) * this.sensitivity : 0;
      const rate = target > this.levels[key] ? CONFIG.audio.attackRate : CONFIG.audio.releaseRate;
      this.levels[key] += (target - this.levels[key]) * (1 - Math.exp(-dt * rate));
    }
  }

  dispose() {
    this.stopSource();
    void this.ctx?.close();
    this.ctx = null;
    this.analyser = null;
  }
}
