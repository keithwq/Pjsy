/**
 * Procedural Web Audio Soundscape Synthesizer (Zero External Assets)
 * - School bells ('class_bell', 'dismissal_bell', 'calisthenics_bell', 'ming_cloud_gong')
 * - Upbeat 120 BPM broadcast calisthenics exercise rhythm (distance-attenuated from sports field)
 * - Filtered rain/wind & Panchi water ambience (with indoor low-pass acoustic muffling)
 * - Gentle walking footsteps
 * - Starts muted by default or initializes safely on first user gesture to respect browser autoplay policies
 */

export function createSoundscape({ initialMuted = false } = {}) {
  let ctx = null;
  let masterGain = null;
  let ambienceGain = null;
  let ambienceFilter = null;
  let noiseStarted = false;
  let caliGain = null;
  let caliInterval = null;
  let caliStep = 0;
  let caliActive = false;
  let muted = initialMuted;
  let suspended = false;
  const bellVoices = new Set();

  function cancelBell() {
    for (const osc of bellVoices) {
      osc.disconnect();
      osc.stop();
    }
    bellVoices.clear();
  }
  let lastFootstepTime = 0;

  function ensureContext() {
    if (suspended || muted) return false;
    if (ctx) {
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        ctx.resume().catch(() => {});
      }
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0.0 : 0.65;
      masterGain.connect(ctx.destination);

      ambienceFilter = ctx.createBiquadFilter();
      ambienceFilter.type = 'lowpass';
      ambienceFilter.frequency.value = 1800;
      ambienceGain = ctx.createGain();
      ambienceGain.gain.value = 0.0;
      ambienceFilter.connect(ambienceGain);
      ambienceGain.connect(masterGain);

      caliGain = ctx.createGain();
      caliGain.gain.value = 0.0;
      caliGain.connect(masterGain);
      return true;
    } catch {
      return false;
    }
  }

  function startNoiseAmbience() {
    if (!ctx || noiseStarted) return;
    noiseStarted = true;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Soft pink-ish noise approximation
    let b0 = 0; let b1 = 0; let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.06) * 0.85;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(ambienceFilter);
    src.start();
  }

  function playTone(freq, startOffset, dur, { type = 'sine', gain = 0.18, targetGainNode = masterGain, bell = false } = {}) {
    if (!ctx || muted || !targetGainNode) return;
    const t0 = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(targetGainNode);
    if (bell) {
      bellVoices.add(osc);
      osc.onended = () => bellVoices.delete(osc);
    }
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function playBell(bellType = 'class_bell') {
    if (muted || suspended || ctx?.state !== 'running') return;
    cancelBell();
    const chime = (freq, offset, duration, opts) => playTone(freq, offset, duration, { ...opts, bell: true });
    if (bellType === 'story_farewell') {
      // A short original two-note sign-off, distinct from the simulated schedule.
      chime(587.33, 0, .72, { gain: .12 });
      chime(440, .36, 1.18, { gain: .10 });
    } else if (bellType === 'calisthenics_bell') {
      // Crisp twin signal chimes + upbeat intro triad
      chime(659.25, 0.0, 0.35, { type: 'triangle', gain: 0.22 });
      chime(880.0, 0.18, 0.45, { type: 'triangle', gain: 0.24 });
      chime(523.25, 0.48, 0.28, { type: 'sine', gain: 0.18 });
      chime(659.25, 0.66, 0.28, { type: 'sine', gain: 0.18 });
      chime(783.99, 0.84, 0.55, { type: 'sine', gain: 0.22 });
    } else if (bellType === 'dismissal_bell') {
      // Joyful dismissal melody C5-E5-G5-E5-C6
      const notes = [[523.25, 0], [659.25, 0.22], [783.99, 0.44], [659.25, 0.68], [1046.5, 0.92]];
      for (const [f, d] of notes) {
        chime(f, d, 0.48, { type: 'triangle', gain: 0.20 });
      }
    } else if (bellType === 'ming_cloud_gong') {
      // Resonant bronze cloud-board / chime strike (云板钟磬)
      for (const f of [293.66, 440.0, 587.33, 739.99]) {
        chime(f, 0.0, 1.4, { type: 'sine', gain: 0.12 });
      }
      chime(220.0, 0.36, 1.6, { type: 'sine', gain: 0.16 });
    } else {
      // Classic school Westminster chime E5-C5-D5-G4
      const notes = [[659.25, 0], [523.25, 0.32], [587.33, 0.64], [392.0, 0.96], [392.0, 1.45], [587.33, 1.77], [659.25, 2.09], [523.25, 2.41]];
      for (const [f, d] of notes) {
        chime(f, d, 0.55, { type: 'sine', gain: 0.18 });
      }
    }
  }

  function setCalisthenicsMusic(active, distToField = 20) {
    caliActive = !!active;
    if (!caliActive || muted || suspended) {
      if (caliGain && ctx) {
        caliGain.gain.setTargetAtTime(0.0, ctx.currentTime, 0.15);
      }
      if (!caliActive && caliInterval) {
        clearInterval(caliInterval);
        caliInterval = null;
      }
      return;
    }
    if (ctx?.state !== 'running') return;
    const atten = Math.max(0.03, Math.min(0.45, 1.0 - distToField / 88));
    caliGain.gain.setTargetAtTime(atten, ctx.currentTime, 0.2);

    if (!caliInterval) {
      const melody = [523.25, 523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 783.99];
      const bass = [261.63, 196.0, 261.63, 196.0, 220.0, 196.0, 174.61, 196.0];
      caliInterval = setInterval(() => {
        if (!caliActive || muted || !ctx || ctx.state !== 'running') return;
        const f = melody[caliStep % melody.length];
        const b = bass[caliStep % bass.length];
        playTone(f, 0, 0.22, { type: 'triangle', gain: 0.16, targetGainNode: caliGain });
        playTone(b, 0, 0.30, { type: 'sine', gain: 0.12, targetGainNode: caliGain });
        caliStep = (caliStep + 1) % 64;
      }, 480); // ~125 BPM rhythmic exercise beat
    }
  }

  function updateAmbience({ weather = {}, isIndoor = false, distToPanchi = 30, isMoving = false, elapsed = 0 } = {}) {
    if (muted || !ctx || ctx.state !== 'running') return;
    startNoiseAmbience();
    const p = weather.precip || 'none';
    const rainGain = p === 'heavy_rain' ? 0.18 : p === 'rain' ? 0.11 : 0.025;
    const waterBoost = distToPanchi < 14 ? (1 - distToPanchi / 14) * 0.045 : 0;
    const targetAmb = (rainGain + waterBoost) * (isIndoor ? 0.36 : 1.0);
    ambienceFilter.frequency.setTargetAtTime(isIndoor ? 520 : (p.includes('rain') ? 2400 : 1200), ctx.currentTime, 0.25);
    ambienceGain.gain.setTargetAtTime(targetAmb, ctx.currentTime, 0.25);

    if (isMoving && elapsed - lastFootstepTime > 0.42) {
      lastFootstepTime = elapsed;
      playTone(isIndoor ? 115 : 145, 0, 0.055, { type: 'sine', gain: 0.045 });
    }
  }

  function unlock() {
    ensureContext();
  }

  return {
    unlock,
    playBell,
    cancelBell,
    setCalisthenicsMusic,
    updateAmbience,
    setMuted(nextMuted) {
      muted = !!nextMuted;
      if (muted) cancelBell();
      else ensureContext();
      if (masterGain && ctx) {
        masterGain.gain.setValueAtTime(muted ? 0 : 0.65, ctx.currentTime);
      }
      if (muted && caliInterval) {
        clearInterval(caliInterval);
        caliInterval = null;
      }
      return muted;
    },
    setSuspended(next) {
      suspended = !!next;
      if (suspended) cancelBell();
      if (!ctx) return;
      if (suspended && ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      } else if (!suspended && !muted && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
        ctx.resume().catch(() => {});
      }
    },
    toggleMute() {
      return this.setMuted(!muted);
    },
    isMuted: () => muted,
    isRunning: () => ctx?.state === 'running',
  };
}
