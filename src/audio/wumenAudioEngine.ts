/**
 * SPEC §8.2 & §8.3: Scale-Adaptive Web Audio Engine + Hot-Swappable Voice Segment Support
 * - Zero external network dependency: synthesizes serene Jiangnan pentatonic Guqin harmonics,
 *   autumn courtyard breeze, subtle Panchi water ripples, and indoor 600Hz low-pass muffling.
 * - Supports hot-swapping daughter's recorded segments in public/audio/voice/<id>.mp3:
 *   automatically detects real AudioBuffer duration for seamless camera-voice synchronization!
 */
export class WumenAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private outdoorFilter: BiquadFilterNode | null = null;
  private breezeGain: GainNode | null = null;
  private muted = false;
  private started = false;
  private pentatonicTimer: number | null = null;
  private activeVoice: HTMLAudioElement | null = null;

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0.0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Filtered soft autumn breeze noise bed (SPEC §8.3: smoothly LPF'd to 600Hz when entering 2F interior!)
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < bufSize; i++) {
        b0 = b0 * 0.96 + (Math.random() * 2 - 1) * 0.04;
        data[i] = b0;
      }
      const noiseSrc = this.ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      this.outdoorFilter = this.ctx.createBiquadFilter();
      this.outdoorFilter.type = 'lowpass';
      this.outdoorFilter.frequency.value = 1800;

      this.breezeGain = this.ctx.createGain();
      this.breezeGain.gain.value = 0.08;

      noiseSrc.connect(this.outdoorFilter);
      this.outdoorFilter.connect(this.breezeGain);
      this.breezeGain.connect(this.masterGain);
      noiseSrc.start();

      this.started = true;
      this.scheduleGuqinNote();
    } catch {
      // Silently tolerate autoplay/AudioContext restrictions in headless environments
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0.0 : 0.42, this.ctx.currentTime, 0.08);
    }
    if (this.activeVoice) {
      this.activeVoice.muted = m;
    }
  }

  /** Cross-fades soundscape smoothly by logarithmic zoom depth s = log10(Z_scale) ∈ [0..4] (SPEC §8.3). */
  public updateByLogScale(logScaleS: number): void {
    if (!this.ctx || !this.outdoorFilter || !this.breezeGain) return;
    const now = this.ctx.currentTime;
    // Outdoor (s < 1.7): crisp 1800Hz breeze; Indoor/Book (s >= 1.7): muffled 600Hz quiet classroom!
    const indoorMix = Math.max(0, Math.min(1, (logScaleS - 1.55) / 0.85));
    const freq = 1800 * (1 - indoorMix) + 580 * indoorMix;
    const vol = 0.09 * (1 - indoorMix * 0.65);
    this.outdoorFilter.frequency.setTargetAtTime(freq, now, 0.2);
    this.breezeGain.gain.setTargetAtTime(vol, now, 0.2);
  }

  /** Plays a gentle Jiangnan pentatonic plucked Guqin harmonic note (宫商角徵羽). */
  private playGuqinPluck(freq: number, gainPeak = 0.09, decaySec = 3.2): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.25;

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + decaySec);

    osc.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(this.masterGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + decaySec + 0.05);
    osc2.stop(now + decaySec + 0.05);
  }

  private scheduleGuqinNote(): void {
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33]; // C major pentatonic
    const nextMs = 2400 + Math.random() * 2800;
    this.pentatonicTimer = window.setTimeout(() => {
      if (!this.muted && this.ctx && this.ctx.state === 'running') {
        const note = scale[Math.floor(Math.random() * scale.length)];
        this.playGuqinPluck(note, 0.055, 3.6);
      }
      this.scheduleGuqinNote();
    }, nextMs);
  }

  /** Plays subtle on-site foley cues for the 12 micro-interactions (SPEC §7). */
  public playCue(kind: 'bell' | 'knock' | 'water' | 'page' | 'postbox' | 'guqin' | 'school_bell' | 'shutter'): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (kind === 'knock') {
      // Two gentle wooden door knocks ("笃、笃")
      [0, 0.24].forEach((offset) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(165, now + offset);
        osc.frequency.exponentialRampToValueAtTime(72, now + offset + 0.09);
        g.gain.setValueAtTime(0.24, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + offset);
        osc.stop(now + offset + 0.12);
      });
    } else if (kind === 'bell') {
      this.playGuqinPluck(1046.5, 0.08, 2.8);
      window.setTimeout(() => this.playGuqinPluck(1318.5, 0.05, 2.4), 260);
    } else if (kind === 'guqin') {
      [392.0, 440.0, 523.25, 659.25].forEach((f, idx) => {
        window.setTimeout(() => this.playGuqinPluck(f, 0.08, 2.6), idx * 340);
      });
    } else if (kind === 'school_bell') {
      [523.25, 659.25, 587.33, 392.0].forEach((f, idx) => {
        window.setTimeout(() => this.playGuqinPluck(f, 0.09, 1.8), idx * 420);
      });
    } else if (kind === 'water') {
      this.playGuqinPluck(493.88, 0.04, 1.4);
    } else if (kind === 'page' || kind === 'postbox' || kind === 'shutter') {
      this.playGuqinPluck(kind === 'shutter' ? 880 : 329.63, 0.05, 0.9);
    }
  }

  /** Attempts to play an optional local MP3 voice segment when enableCustomVoiceFiles is enabled. */
  public async tryPlayVoice(src: string, enabled = false): Promise<number | null> {
    if (!enabled) return null;
    if (this.activeVoice) {
      this.activeVoice.pause();
      this.activeVoice = null;
    }
    try {
      const resp = await fetch(src, { method: 'HEAD' });
      if (!resp.ok) return null;
      const audio = new Audio(src);
      audio.muted = this.muted;
      this.activeVoice = audio;
      await audio.play();
      return Number.isFinite(audio.duration) && audio.duration > 1 ? audio.duration : null;
    } catch {
      return null;
    }
  }

  public stopVoice(): void {
    if (this.activeVoice) {
      this.activeVoice.pause();
      this.activeVoice = null;
    }
  }

  public dispose(): void {
    if (this.pentatonicTimer !== null) clearTimeout(this.pentatonicTimer);
    this.stopVoice();
    void this.ctx?.close();
  }
}
