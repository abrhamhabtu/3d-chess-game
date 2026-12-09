// Physical-modeling Web Audio API sound engine for authentic wooden chessboard acoustics

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /**
   * Synthesizes a realistic wooden Staunton piece impact on a solid hardwood chessboard.
   */
  private triggerWoodThock(
    ctx: AudioContext,
    startTime: number,
    intensity = 1.0,
    pitchScale = 1.0
  ) {
    // 1. Crisp wood-on-wood contact transient (bandpass noise burst)
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(1150 * pitchScale, startTime);
    crackFilter.Q.setValueAtTime(2.2, startTime);

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.0001, startTime);
    crackGain.gain.linearRampToValueAtTime(0.42 * intensity, startTime + 0.002);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.022);

    noise.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(ctx.destination);
    noise.start(startTime);
    noise.stop(startTime + 0.03);

    // 2. Hollow wooden board body resonance (low woody thump)
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(195 * pitchScale, startTime);
    bodyOsc.frequency.exponentialRampToValueAtTime(82 * pitchScale, startTime + 0.048);

    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(420 * pitchScale, startTime);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, startTime);
    bodyGain.gain.linearRampToValueAtTime(0.48 * intensity, startTime + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.068);

    bodyOsc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodyOsc.start(startTime);
    bodyOsc.stop(startTime + 0.075);

    // 3. Hardwood upper-body formant (gives the dry "clack" character of walnut/ebony)
    const formantOsc = ctx.createOscillator();
    formantOsc.type = 'sine';
    formantOsc.frequency.setValueAtTime(430 * pitchScale, startTime);
    formantOsc.frequency.exponentialRampToValueAtTime(255 * pitchScale, startTime + 0.026);

    const formantGain = ctx.createGain();
    formantGain.gain.setValueAtTime(0.0001, startTime);
    formantGain.gain.linearRampToValueAtTime(0.22 * intensity, startTime + 0.002);
    formantGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.034);

    formantOsc.connect(formantGain);
    formantGain.connect(ctx.destination);
    formantOsc.start(startTime);
    formantOsc.stop(startTime + 0.04);
  }

  public playMove() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Slight organic pitch variation like real chess pieces
    const jitter = 0.96 + Math.random() * 0.08;
    this.triggerWoodThock(ctx, now, 1.0, jitter);
  }

  public playCapture() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Primary heavier strike + secondary clatter of captured piece
    this.triggerWoodThock(ctx, now, 1.25, 0.92);
    this.triggerWoodThock(ctx, now + 0.042, 0.58, 1.18);
  }

  public playCheck() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Assertive wooden placement + crisp double-knock cue
    this.triggerWoodThock(ctx, now, 1.2, 1.05);
    this.triggerWoodThock(ctx, now + 0.085, 0.72, 1.26);
  }

  public playGameOver() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.triggerWoodThock(ctx, now, 1.25, 0.95);
    this.triggerWoodThock(ctx, now + 0.09, 0.85, 1.12);
    this.triggerWoodThock(ctx, now + 0.19, 0.65, 1.28);
  }

  public playPinchGrab() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Subtle soft felt-base lift sound (tactile, non-electronic)
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.05);
  }

  public playInvalid() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Soft muted wooden set-back-down thud
    this.triggerWoodThock(ctx, now, 0.45, 0.72);
  }
}

export const soundEngine = new SoundEngine();
