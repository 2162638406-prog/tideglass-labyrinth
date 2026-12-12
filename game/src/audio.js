// All sound is synthesized with WebAudio: a low tidal pad under the run and
// small chimes, thuds and splashes for events. Nothing is loaded.

let ctx = null;
let master = null;
let muted = false;
let padNodes = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, { type = "sine", gain = 0.18, slide = 0, delay = 0 } = {}) {
  if (!ensureAudio()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.12, freq = 900, delay = 0 } = {}) {
  if (!ensureAudio()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = freq;
  const env = ctx.createGain(); env.gain.value = gain;
  src.connect(filter).connect(env).connect(master);
  src.start(t0);
}

export const sfx = {
  step: () => noise(0.05, { gain: 0.025, freq: 500 }),
  splash: () => noise(0.16, { gain: 0.06, freq: 1400 }),
  bump: () => tone(90, 0.09, { type: "triangle", gain: 0.1, slide: -30 }),
  shard: () => { tone(880, 0.35, { gain: 0.16 }); tone(1318, 0.45, { gain: 0.14, delay: 0.09 }); tone(1760, 0.5, { gain: 0.1, delay: 0.18 }); },
  coin: () => { tone(1244, 0.12, { gain: 0.1 }); tone(1864, 0.2, { gain: 0.08, delay: 0.06 }); },
  heart: () => { tone(523, 0.25, { gain: 0.14 }); tone(784, 0.35, { gain: 0.12, delay: 0.1 }); },
  flare: () => noise(0.3, { gain: 0.1, freq: 2600 }),
  dash: () => noise(0.18, { gain: 0.07, freq: 1800 }),
  hurt: () => { tone(220, 0.3, { type: "sawtooth", gain: 0.12, slide: -120 }); noise(0.2, { gain: 0.1, freq: 700 }); },
  gateOpen: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.5, { gain: 0.13, delay: i * 0.11 })),
  wardenNear: () => tone(146, 0.5, { type: "triangle", gain: 0.07, slide: 40 }),
  win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.7, { gain: 0.14, delay: i * 0.13 })),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, { type: "triangle", gain: 0.12, delay: i * 0.16 })),
  click: () => tone(660, 0.07, { gain: 0.07 }),
  chalk: () => noise(0.08, { gain: 0.05, freq: 3200 }),
};

// A slow two-oscillator pad with a breathing filter; depth shifts its root.
export function startPad(depth = 0) {
  if (!ensureAudio() || padNodes) return;
  const roots = [110, 98, 87.3];
  const gain = ctx.createGain(); gain.gain.value = 0.045;
  const filter = ctx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 420;
  const oscs = [roots[depth] || 110, (roots[depth] || 110) * 1.5, (roots[depth] || 110) * 2.02]
    .map((freq) => { const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = freq; o.connect(filter); o.start(); return o; });
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 160;
  lfo.connect(lfoGain).connect(filter.frequency); lfo.start();
  filter.connect(gain).connect(master);
  padNodes = { oscs, lfo, gain };
}

export function stopPad() {
  if (!padNodes) return;
  padNodes.oscs.forEach((o) => o.stop());
  padNodes.lfo.stop();
  padNodes = null;
}
