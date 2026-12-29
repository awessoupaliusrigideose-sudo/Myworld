class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;
  public volume = 0.35;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'triangle', gainScale = 1, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, this.volume * 0.12 * gainScale), now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public brush() {
    this.playTone(190 + Math.random() * 55, 0.06, 'sine', 0.45);
  }

  public select() {
    this.playTone(440, 0.09, 'triangle', 0.6);
    this.playTone(660, 0.11, 'sine', 0.4, 0.04);
  }

  public spawn() {
    this.playTone(523.25, 0.12, 'triangle', 0.7);
    this.playTone(659.25, 0.15, 'triangle', 0.55, 0.06);
  }

  public milestone() {
    this.playTone(329.63, 0.35, 'triangle', 0.75, 0);
    this.playTone(392.0, 0.35, 'triangle', 0.7, 0.09);
    this.playTone(493.88, 0.45, 'sine', 0.75, 0.18);
    this.playTone(659.25, 0.55, 'sine', 0.6, 0.27);
  }

  public save() {
    this.playTone(587.33, 0.12, 'sine', 0.55);
    this.playTone(880, 0.2, 'sine', 0.45, 0.08);
  }
}

export const soundFx = new SoundEngine();
