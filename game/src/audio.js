// Sky Courier — generated WebAudio: engine, wind, chimes, thuds, jingles.
// No audio files; everything is synthesised. Starts on first user gesture.
'use strict';
SC.audio = (() => {
  let ctx = null, master = null, engine = null, engineGain = null;
  let windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows airspeed.
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    engine = [ctx.createOscillator(), ctx.createOscillator()];
    engine[0].type = 'sawtooth'; engine[1].type = 'square';
    engine[0].frequency.value = 72; engine[1].frequency.value = 36.5;
    const g2 = ctx.createGain(); g2.gain.value = 0.5;
    engine[0].connect(lp); engine[1].connect(g2); g2.connect(lp);
    lp.connect(engineGain); engineGain.connect(master);
    engine.forEach((o) => o.start());

    // Wind: looped noise through a bandpass, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; data[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 640; bp.Q.value = 0.55;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(bp); bp.connect(windGain); windGain.connect(master);
    src.start();
    return true;
  }

  function tone(freq, t0, dur, type, vol, slideTo) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, filterFreq, vol, type) {
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = filterFreq;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }

  return {
    unlock() { ensure(); },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.9; },
    get muted() { return muted; },
    // Called every frame while flying; speed01 = 0..1 of max speed.
    engine(speed01, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const f = 58 + speed01 * 95;
      engine[0].frequency.setTargetAtTime(f, t, 0.08);
      engine[1].frequency.setTargetAtTime(f * 0.5 + 1.5, t, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.055 + speed01 * 0.05 : 0, t, 0.12);
      windGain.gain.setTargetAtTime(flying ? speed01 * speed01 * 0.16 : 0, t, 0.15);
    },
    click() { if (ensure()) tone(880, ctx.currentTime, 0.07, 'triangle', 0.12); },
    hover() { if (ctx) tone(1320, ctx.currentTime, 0.04, 'sine', 0.035); },
    ring(combo) {
      if (!ensure()) return;
      const t = ctx.currentTime;
      const base = 660 * Math.pow(1.059, Math.min(combo, 10));
      tone(base, t, 0.34, 'sine', 0.22);
      tone(base * 1.5, t + 0.07, 0.4, 'sine', 0.18);
      tone(base * 2, t + 0.14, 0.46, 'triangle', 0.12);
    },
    miss() { if (ensure()) tone(330, ctx.currentTime, 0.25, 'triangle', 0.1, 220); },
    drop() { // crate release: latch click + falling whistle
      if (!ensure()) return;
      const t = ctx.currentTime;
      tone(520, t, 0.09, 'square', 0.08, 300);
      tone(1180, t + 0.05, 0.55, 'sine', 0.07, 420);
      noiseBurst(0.3, 1400, 0.06, 'bandpass');
    },
    dropHit(perfect) {
      if (!ensure()) return;
      const t = ctx.currentTime;
      const notes = perfect ? [784, 988, 1175, 1568] : [659, 880, 1046];
      notes.forEach((f, i) => tone(f, t + i * 0.09, 0.42, 'triangle', 0.2));
      noiseBurst(0.18, 500, 0.12);
    },
    thud(big) {
      if (!ensure()) return;
      noiseBurst(big ? 0.5 : 0.3, big ? 180 : 320, big ? 0.5 : 0.3);
      tone(big ? 62 : 84, ctx.currentTime, 0.35, 'sine', 0.3, 38);
    },
    splash() { if (ensure()) noiseBurst(0.45, 900, 0.22, 'bandpass'); },
    thunder() { if (ensure()) { noiseBurst(1.4, 140, 0.4); noiseBurst(0.5, 900, 0.1, 'highpass'); } },
    warn() { if (ensure()) { const t = ctx.currentTime; tone(196, t, 0.16, 'square', 0.07); tone(196, t + 0.2, 0.16, 'square', 0.07); } },
    success() {
      if (!ensure()) return;
      const t = ctx.currentTime;
      [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.13, 0.5, 'triangle', 0.2));
      tone(1318, t + 0.55, 0.8, 'sine', 0.16);
    },
    fail() {
      if (!ensure()) return;
      const t = ctx.currentTime;
      [392, 330, 262, 196].forEach((f, i) => tone(f, t + i * 0.18, 0.45, 'triangle', 0.18));
    },
    unlockJingle() {
      if (!ensure()) return;
      const t = ctx.currentTime;
      [784, 988, 1175].forEach((f, i) => tone(f, t + i * 0.1, 0.4, 'sine', 0.18));
    },
  };
})();
