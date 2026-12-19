// audio.js — every sound is synthesised in code with WebAudio: engine hum
// pitched by RPM, slipstream wind by airspeed, ring chime, stall warning
// beep, touchdown thump and UI clicks. No audio files, starts on first gesture.

export function createAudio() {
  return { ctx: null, muted: false, engine: null, wind: null, master: null };
}

export function startAudio(audio) {
  if (audio.ctx) { audio.ctx.resume(); return; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  audio.ctx = ctx;
  audio.master = ctx.createGain();
  audio.master.gain.value = audio.muted ? 0 : 0.55;
  audio.master.connect(ctx.destination);

  // Engine: two detuned saws through a lowpass, pitch follows RPM.
  const engineGain = ctx.createGain(); engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 520; filter.Q.value = 2.2;
  const oscA = ctx.createOscillator(); oscA.type = 'sawtooth'; oscA.frequency.value = 62;
  const oscB = ctx.createOscillator(); oscB.type = 'square'; oscB.frequency.value = 31;
  oscA.connect(filter); oscB.connect(filter);
  filter.connect(engineGain); engineGain.connect(audio.master);
  oscA.start(); oscB.start();
  audio.engine = { oscA, oscB, filter, gain: engineGain };

  // Wind: looping filtered noise, gain follows airspeed.
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.72 + white * 0.28;
    data[i] = last * 1.6;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer; noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass'; band.frequency.value = 640; band.Q.value = 0.55;
  const windGain = ctx.createGain(); windGain.gain.value = 0;
  noise.connect(band); band.connect(windGain); windGain.connect(audio.master);
  noise.start();
  audio.wind = { band, gain: windGain };
}

export function updateAudio(audio, plane, flying) {
  if (!audio.ctx || !audio.engine) return;
  const t = audio.ctx.currentTime;
  const rpmFrac = plane.rpm / 3170;
  audio.engine.oscA.frequency.setTargetAtTime(46 + rpmFrac * 128, t, 0.08);
  audio.engine.oscB.frequency.setTargetAtTime(23 + rpmFrac * 64, t, 0.08);
  audio.engine.filter.frequency.setTargetAtTime(340 + rpmFrac * 980, t, 0.1);
  audio.engine.gain.gain.setTargetAtTime(flying ? 0.05 + rpmFrac * 0.13 : 0, t, 0.12);
  audio.wind.gain.gain.setTargetAtTime(flying ? Math.min(0.30, plane.speed / 300) : 0, t, 0.15);
  audio.wind.band.frequency.setTargetAtTime(420 + plane.speed * 9, t, 0.2);
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.value = muted ? 0 : 0.55;
}

function tone(audio, freq, dur, type, gain, slideTo) {
  if (!audio.ctx) return;
  const ctx = audio.ctx;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(g); g.connect(audio.master);
  osc.start(); osc.stop(ctx.currentTime + dur + 0.02);
}

export function playRingChime(audio, combo) {
  tone(audio, 740 + combo * 60, 0.34, 'sine', 0.20);
  tone(audio, 1180 + combo * 80, 0.42, 'sine', 0.14);
}
export function playWarningBeep(audio) { tone(audio, 1560, 0.11, 'square', 0.045); }
export function playClick(audio) { tone(audio, 520, 0.06, 'triangle', 0.10); }
export function playDropWhistle(audio) { tone(audio, 1250, 0.8, 'sine', 0.07, 380); }
export function playThump(audio, hard) { tone(audio, hard ? 62 : 88, 0.32, 'sine', hard ? 0.42 : 0.24, 40); }
export function playFanfare(audio) {
  [523, 659, 784, 1046].forEach((f, i) =>
    setTimeout(() => tone(audio, f, 0.42, 'triangle', 0.16), i * 135));
}
export function playCrash(audio) {
  tone(audio, 130, 0.7, 'sawtooth', 0.30, 34);
  tone(audio, 74, 0.9, 'square', 0.22, 28);
}
