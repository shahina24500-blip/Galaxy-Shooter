/**
 * Cyberpunk Procedural Audio Engine using Web Audio API
 * 100% self-contained: synthesizes all sound effects and continuous retro synthwave BGM
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private isMuted: boolean = false;
  private volume: number = 0.8;
  
  // Music scheduler state
  private musicPlaying: boolean = false;
  private nextNoteTime: number = 0;
  private currentStep: number = 0;
  private tempo: number = 124; // BPM
  private musicTimer: number | null = null;
  private bossMode: boolean = false;

  // Cyberpunk synthwave chords & scale (D minor)
  // D2, F2, G2, A2, C3, D3, F3, A3, C4, D4
  private readonly bassline = [
    36.71, 36.71, 43.65, 36.71, 48.99, 36.71, 43.65, 55.00, // Bar 1 (D1)
    34.65, 34.65, 41.20, 34.65, 43.65, 34.65, 51.91, 58.27, // Bar 2 (Bb0 / F)
    32.70, 32.70, 38.89, 32.70, 43.65, 32.70, 48.99, 65.41, // Bar 3 (C1)
    27.50, 27.50, 32.70, 27.50, 36.71, 41.20, 43.65, 48.99  // Bar 4 (A0)
  ];

  private readonly leadArp = [
    293.66, 349.23, 440.00, 523.25, 587.33, 523.25, 440.00, 349.23,
    293.66, 392.00, 440.00, 587.33, 698.46, 587.33, 440.00, 392.00,
    261.63, 329.63, 392.00, 523.25, 659.25, 523.25, 392.00, 329.63,
    220.00, 293.66, 349.23, 440.00, 587.33, 698.46, 880.00, 587.33
  ];

  constructor() {
    const savedMute = localStorage.getItem('galaxy_shooter_muted');
    if (savedMute !== null) {
      this.isMuted = savedMute === 'true';
    }
  }

  public init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      // Master Limiter / Compressor to avoid distortion
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
      compressor.knee.setValueAtTime(8, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(10, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.25, this.ctx.currentTime);
      compressor.connect(this.ctx.destination);

      // Master Gain
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
      this.masterGain.connect(compressor);

      // SFX Gain
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(0.7, this.ctx.currentTime);
      this.sfxGain.connect(this.masterGain);

      // Music Gain
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.setValueAtTime(0.4, this.ctx.currentTime);
      this.musicGain.connect(this.masterGain);

      // Start BGM scheduler
      this.startMusic();
    } catch {
      // AudioContext not allowed yet without user gesture
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    localStorage.setItem('galaxy_shooter_muted', String(this.isMuted));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
    }
    if (!this.isMuted && !this.musicPlaying) {
      this.startMusic();
    }
    return !this.isMuted;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public setBossMode(enabled: boolean) {
    this.bossMode = enabled;
    this.tempo = enabled ? 138 : 124;
  }

  // --- Sound Effects ---

  public playLaser(type: 'normal' | 'rapid' | 'spread' | 'heavy' = 'normal') {
    if (!this.ctx || this.isMuted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (type === 'rapid') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1100, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.linearRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'heavy') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(450, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.2);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.linearRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.2);
    } else {
      // Normal twin laser
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.12);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.linearRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  }

  public playEnemyLaser() {
    if (!this.ctx || this.isMuted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.14);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.linearRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playExplosion(type: 'small' | 'medium' | 'boss' = 'small') {
    if (!this.ctx || this.isMuted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const duration = type === 'boss' ? 0.8 : type === 'medium' ? 0.35 : 0.2;
    
    // Noise buffer
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(type === 'boss' ? 450 : 800, now);
    filter.frequency.exponentialRampToValueAtTime(30, now + duration);

    const gain = this.ctx.createGain();
    const peakGain = type === 'boss' ? 0.45 : type === 'medium' ? 0.3 : 0.2;
    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    noise.start(now);
    noise.stop(now + duration);

    // Add sub-bass impact for medium/boss
    if (type !== 'small') {
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(140, now);
      sub.frequency.exponentialRampToValueAtTime(35, now + duration * 0.7);
      subGain.gain.setValueAtTime(0.35, now);
      subGain.gain.linearRampToValueAtTime(0.001, now + duration * 0.7);
      sub.connect(subGain);
      subGain.connect(this.sfxGain);
      sub.start(now);
      sub.stop(now + duration * 0.7);
    }
  }

  public playPlayerHit() {
    if (!this.ctx || this.isMuted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(60, now + 0.25);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.25);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playShieldHit() {
    if (!this.ctx || this.isMuted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(350, now + 0.15);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.linearRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playCoin() {
    if (!this.ctx || this.isMuted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [987.77, 1318.51].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      const t = now + idx * 0.08;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public playPowerUp() {
    if (!this.ctx || this.isMuted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      const t = now + idx * 0.05;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playBomb() {
    if (!this.ctx || this.isMuted || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Sub rumble
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(25, now + 1.2);
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.linearRampToValueAtTime(0.001, now + 1.2);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.2);

    // Filtered noise blast
    const bufferSize = Math.floor(this.ctx.sampleRate * 1.0);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(800, now);
    filter.frequency.exponentialRampToValueAtTime(100, now + 1.0);
    filter.Q.value = 3;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.35, now);
    nGain.gain.linearRampToValueAtTime(0.001, now + 1.0);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 1.0);
  }

  public playBossWarning() {
    if (!this.ctx || this.isMuted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.45;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, t);
      osc.frequency.linearRampToValueAtTime(680, t + 0.22);
      osc.frequency.linearRampToValueAtTime(320, t + 0.4);

      gain.gain.setValueAtTime(0.3, t);
      gain.gain.linearRampToValueAtTime(0.01, t + 0.4);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.4);
    }
  }

  // --- Real-time Procedural BGM Synthesizer ---

  private startMusic() {
    if (this.musicPlaying || !this.ctx) return;
    this.musicPlaying = true;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.currentStep = 0;
    this.scheduleMusic();
  }

  private scheduleMusic = () => {
    if (!this.musicPlaying || !this.ctx || !this.musicGain) return;

    const secondsPerStep = (60 / this.tempo) / 4; // 16th notes
    const lookahead = 0.2;

    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      this.playMusicStep(this.currentStep, this.nextNoteTime);
      this.nextNoteTime += secondsPerStep;
      this.currentStep = (this.currentStep + 1) % 32;
    }

    this.musicTimer = window.setTimeout(this.scheduleMusic, 80);
  };

  private playMusicStep(step: number, time: number) {
    if (!this.ctx || !this.musicGain || this.isMuted) return;

    // 1. Synth Bassline (on every other 16th note, or syncopated)
    if (step % 2 === 0) {
      const bassFreq = this.bassline[step];
      const bassOsc = this.ctx.createOscillator();
      const bassFilter = this.ctx.createBiquadFilter();
      const bassGain = this.ctx.createGain();

      bassOsc.type = this.bossMode ? 'sawtooth' : 'triangle';
      bassOsc.frequency.setValueAtTime(bassFreq * (this.bossMode ? 1.5 : 1.0), time);

      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(this.bossMode ? 900 : 500, time);
      bassFilter.frequency.exponentialRampToValueAtTime(120, time + 0.18);

      bassGain.gain.setValueAtTime(0.22, time);
      bassGain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(this.musicGain);

      bassOsc.start(time);
      bassOsc.stop(time + 0.18);
    }

    // 2. Drums: Kick on beats 0, 4, 8, 12, 16, 20, 24, 28 (four-on-the-floor)
    if (step % 4 === 0) {
      const kickOsc = this.ctx.createOscillator();
      const kickGain = this.ctx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(150, time);
      kickOsc.frequency.exponentialRampToValueAtTime(35, time + 0.12);

      kickGain.gain.setValueAtTime(0.28, time);
      kickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

      kickOsc.connect(kickGain);
      kickGain.connect(this.musicGain);
      kickOsc.start(time);
      kickOsc.stop(time + 0.12);
    }

    // Snare on steps 4, 12, 20, 28 (beats 2 & 4)
    if (step % 8 === 4) {
      const snareBuffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.1), this.ctx.sampleRate);
      const data = snareBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      const snareSource = this.ctx.createBufferSource();
      snareSource.buffer = snareBuffer;

      const snareFilter = this.ctx.createBiquadFilter();
      snareFilter.type = 'highpass';
      snareFilter.frequency.setValueAtTime(1000, time);

      const snareGain = this.ctx.createGain();
      snareGain.gain.setValueAtTime(0.18, time);
      snareGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);

      snareSource.connect(snareFilter);
      snareFilter.connect(snareGain);
      snareGain.connect(this.musicGain);

      snareSource.start(time);
      snareSource.stop(time + 0.1);
    }

    // Hi-hat on every offbeat (steps 2, 6, 10, 14...)
    if (step % 2 === 1) {
      const hhBuffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.04), this.ctx.sampleRate);
      const data = hhBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      const hhSource = this.ctx.createBufferSource();
      hhSource.buffer = hhBuffer;

      const hhFilter = this.ctx.createBiquadFilter();
      hhFilter.type = 'highpass';
      hhFilter.frequency.setValueAtTime(6000, time);

      const hhGain = this.ctx.createGain();
      hhGain.gain.setValueAtTime(0.07, time);
      hhGain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

      hhSource.connect(hhFilter);
      hhFilter.connect(hhGain);
      hhGain.connect(this.musicGain);

      hhSource.start(time);
      hhSource.stop(time + 0.04);
    }

    // 3. Arpeggiated Lead Synth
    if (step % 2 === 0 || this.bossMode) {
      const leadFreq = this.leadArp[step % this.leadArp.length];
      const leadOsc = this.ctx.createOscillator();
      const leadGain = this.ctx.createGain();

      leadOsc.type = 'square';
      leadOsc.frequency.setValueAtTime(leadFreq, time);

      leadGain.gain.setValueAtTime(0.06, time);
      leadGain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);

      leadOsc.connect(leadGain);
      leadGain.connect(this.musicGain);

      leadOsc.start(time);
      leadOsc.stop(time + 0.14);
    }
  }

  public stop() {
    if (this.musicTimer) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicPlaying = false;
  }
}

export const sound = new SoundEngine();
