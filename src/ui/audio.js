// 뿅! 클린빌라 — ui/audio.js
// Fully synthesized WebAudio (no audio files): wet slimy gulps, dissolving fizz, "뿅" pops pitched by tier with chord
// sweeteners on combos, soft squishy rolling by speed/size, jelly bumps, UI clicks, dash / jump / land, small jingles,
// and an optional gentle lo-fi bossa loop (scheduled with a look-ahead clock, seeded so it is the same every time).
//
// Contract (GAME.md):
//   createAudio() -> { unlock(), pop(tier), bump(strength), roll(speed, radius), music(on), setMuted(bool) }
// Extras:
//   pop(tier, combo = 1)            combo >= 2 adds a rising pentatonic sweetener (bigger with the combo).
//                                   STREAK MODE: when small things pop faster than ~4/s (a slurp stream) the individual
//                                   "뿅"s merge into a rising pentatonic chime (max ~14 notes/s, climbs with the streak,
//                                   sparkle flourish every 12 notes); tier >= 3 always gets its own full pop.
//   absorb(tier, seconds = 0.8)     engulf "gulp" + dissolving fizz for `seconds` (call from items.beginEat);
//                                   fast streams drive ONE continuous slurp/fizz layer instead of a gulp per item;
//                                   gulp(tier) and fizz(tier, seconds) are also exported separately
//   click(), dash(), jump(), land(strength 0..1), grow() (size milestone chime), tick(final?) (countdown),
//   start() (round start jingle), fanfare(stars 0..3) (results), toast() (soft notification blip)
//   setVolume({ sfx, music }), muted (getter), musicOn (getter), ready (getter: context running), dispose()
// Notes: the AudioContext is created lazily inside unlock() (must run in a user gesture on iOS). All calls are safe
// no-ops before unlock. Initial mute state comes from localStorage 'pcv-muted' ('1' = muted), shared with menu.js.
// Music is off until music(true) (main should call audio.music(menu.settings.music) after unlock).

import { T_SINK, dissolveSeconds } from '../items/timing.js';

const MASTER = 0.55;
let current = null;
/** the most recently created audio engine (HUD milestones use it; null before createAudio) */
export function currentAudio() { return current; }
const SFX_GAIN = 0.9;
const MUSIC_GAIN = 0.45;
const BPM = 86;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// pop base pitch per tier (crumb = high & tiny ... trash bag = low & round)
const POP_F = [1250, 980, 760, 560, 400, 270];
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];   // major pentatonic semitones

function lcg(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function createAudio() {
  let ctx = null, N = null;
  let muted = false;
  try { muted = localStorage.getItem('pcv-muted') === '1'; } catch (e) { /* ignore */ }
  let wantMusic = false, musicPlaying = false;
  let vol = { sfx: 1, music: 1 };
  let bumpCool = 0, popCount = 0, popWindowStart = 0, lastRollSet = 0;
  let hiddenSuspended = false;

  // ------------------------------------------------------------------ helpers
  const now = () => ctx.currentTime;
  function g(v = 1) { const n = ctx.createGain(); n.gain.value = v; return n; }
  function filt(type, f, q) { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q != null) n.Q.value = q; return n; }
  function pan(p) {
    if (ctx.createStereoPanner) { const n = ctx.createStereoPanner(); n.pan.value = clamp(p, -1, 1); return n; }
    return g(1);
  }
  function env(param, t, a, peak, d, floor = 0.0001) {
    param.cancelScheduledValues(t);
    param.setValueAtTime(floor, t);
    param.linearRampToValueAtTime(peak, t + a);
    param.exponentialRampToValueAtTime(floor, t + a + d);
  }
  function set(param, v, tc = 0.05) { if (param && Number.isFinite(v)) { try { param.setTargetAtTime(v, now(), tc); } catch (e) { /* ignore */ } } }
  function noiseBuf(type, sec) {
    const sr = ctx.sampleRate, len = Math.floor(sr * sec);
    const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (type === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
      else d[i] = w * 0.6;
    }
    const drift = d[len - 1] - d[0];
    for (let i = 0; i < len; i++) d[i] -= drift * (i / (len - 1));
    return buf;
  }
  // dissolving fizz: a dense spray of tiny high bubble pings (+ faint hiss), louder at the start
  function fizzBuf(sec) {
    const sr = ctx.sampleRate, len = Math.floor(sr * sec);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      const n = Math.floor(sec * 260);
      for (let k = 0; k < n; k++) {
        const t0 = Math.floor(Math.pow(Math.random(), 1.4) * (len - 1200));
        const f = 1600 + Math.pow(Math.random(), 1.6) * 6200, dec = 0.003 + Math.random() * 0.01;
        const a = (0.15 + Math.random() * 0.85) * (1 - t0 / len * 0.6);
        const L = Math.min(len - t0, Math.floor(dec * 6 * sr));
        const w = 2 * Math.PI * f / sr, chirp = 1 + Math.random() * 0.6;   // bubbles chirp upward
        let ph = 0;
        for (let i = 0; i < L; i++) { ph += w * (1 + chirp * i / L); d[t0 + i] += Math.sin(ph) * a * Math.exp(-i / (dec * sr)); }
      }
      for (let i = 0; i < len; i++) d[i] = d[i] * 0.32 + (Math.random() * 2 - 1) * 0.02 * (1 - i / len);
    }
    return buf;
  }
  function crackleBuf(sec) {
    const sr = ctx.sampleRate, len = Math.floor(sr * sec);
    const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * 0.012;
      if (Math.random() < 0.00045) { const a = (Math.random() * 2 - 1) * (0.25 + Math.random() * 0.6); for (let j = 0; j < 30 && i + j < len; j++) d[i + j] += a * Math.exp(-j / 5); }
    }
    return buf;
  }
  function src(buf, loop = false, rate = 1) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = loop; s.playbackRate.value = rate; return s; }
  function osc(type, f) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }
  function stopLater(node, t) { try { node.stop(t); } catch (e) { /* ignore */ } }

  // ------------------------------------------------------------------ graph
  function build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (e2) { ctx = null; return false; } }
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    const master = g(MASTER), mute = g(muted ? 0 : 1);
    const sfx = g(SFX_GAIN * vol.sfx);
    // small "room" for the sfx: two short feedback delays = cheap airy reverb so pops don't sound dry
    const verbIn = g(0.22), d1 = ctx.createDelay(0.2), d2 = ctx.createDelay(0.2), fb1 = g(0.38), fb2 = g(0.32), vlp = filt('lowpass', 3800, 0.5);
    d1.delayTime.value = 0.047; d2.delayTime.value = 0.071;
    verbIn.connect(d1); verbIn.connect(d2); d1.connect(fb1); fb1.connect(d2); d2.connect(fb2); fb2.connect(d1);
    d1.connect(vlp); d2.connect(vlp); vlp.connect(mute);
    sfx.connect(mute); sfx.connect(verbIn);
    // music bus: lo-fi = gentle lowpass + slight warmth
    const music = g(0), mlp = filt('lowpass', 3000, 0.6), mshelf = filt('lowshelf', 180, 0); mshelf.gain.value = 3;
    music.connect(mshelf); mshelf.connect(mlp); mlp.connect(mute);
    mute.connect(master); master.connect(comp); comp.connect(ctx.destination);

    N = { comp, master, mute, sfx, music, verbIn, buf: {} };
    N.buf.white = noiseBuf('white', 1.5);
    N.buf.pink = noiseBuf('pink', 2);
    N.buf.brown = noiseBuf('brown', 3);
    N.buf.fizz = fizzBuf(1.6);
    N.buf.crackle = crackleBuf(4.3);

    // rolling: brown noise -> lowpass -> squish (amplitude LFO) -> gain
    const rSrc = src(N.buf.brown, true), rLp = filt('lowpass', 300, 0.9), rBp = filt('bandpass', 520, 1.4), rMix = g(0.6), rSq = g(1);
    const rLfo = osc('sine', 3), rLfoAmt = g(0), rOut = g(0), rWet = src(N.buf.pink, true), rWetBp = filt('bandpass', 900, 3), rWetG = g(0);
    rSrc.connect(rLp); rSrc.connect(rBp); rBp.connect(rMix); rLp.connect(rSq); rMix.connect(rSq);
    rLfo.connect(rLfoAmt); rLfoAmt.connect(rSq.gain);
    rWet.connect(rWetBp); rWetBp.connect(rWetG); rWetG.connect(rSq);
    rSq.connect(rOut); rOut.connect(sfx);
    rSrc.start(0, Math.random() * 2); rWet.start(0, Math.random()); rLfo.start();
    N.roll = { lp: rLp, bp: rBp, lfo: rLfo, lfoAmt: rLfoAmt, out: rOut, wetG: rWetG, wetBp: rWetBp, k: 0 };
    // slurp stream layer (vacuum suction + dissolving fizz), driven by absorb() while many things are eaten per second
    const sSrc = src(N.buf.pink, true, 0.9), sBp = filt('bandpass', 1100, 1.6), sFz = src(N.buf.fizz, true, 1.1), sHp = filt('highpass', 1500, 0.7);
    const sFzG = g(0.8), sOut = g(0);
    sSrc.connect(sBp); sBp.connect(sOut); sFz.connect(sHp); sHp.connect(sFzG); sFzG.connect(sOut); sOut.connect(sfx);
    sSrc.start(0, Math.random()); sFz.start(0, Math.random());
    N.slurp = { out: sOut, bp: sBp };
    return true;
  }

  function unlock() {
    if (!ctx) { if (!build()) return; }
    try {
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      // iOS: a silent buffer started inside the gesture fully unlocks output
      const b = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource();
      s.buffer = b; s.connect(ctx.destination); s.start(0);
    } catch (e) { /* ignore */ }
    if (wantMusic && !musicPlaying) startMusic();
  }
  const live = () => !!(ctx && N && ctx.state === 'running');

  function onVis() {
    if (!ctx) return;
    if (document.hidden) { if (ctx.state === 'running') { ctx.suspend().catch(() => {}); hiddenSuspended = true; } }
    else if (hiddenSuspended) { hiddenSuspended = false; ctx.resume().catch(() => {}); }
  }
  document.addEventListener('visibilitychange', onVis);

  // ------------------------------------------------------------------ one-shots
  function voiceBudget() {
    // cap bursts (a combo of crumbs can trigger many pops per frame)
    const t = performance.now();
    if (t - popWindowStart > 90) { popWindowStart = t; popCount = 0; }
    return ++popCount;
  }
  function bell(f, t, peak, dec, p = 0, out = N.sfx) {
    const o1 = osc('sine', f), o2 = osc('triangle', f * 2.005), gg = g(0), g2 = g(0.18), pn = pan(p);
    o1.connect(gg); o2.connect(g2); g2.connect(gg); gg.connect(pn); pn.connect(out);
    env(gg.gain, t, 0.004, peak, dec);
    o1.start(t); o2.start(t); stopLater(o1, t + dec + 0.05); stopLater(o2, t + dec + 0.05);
  }
  function noiseHit(t, type, ftype, f, q, peak, dec, p = 0, fEnd) {
    const s = src(N.buf[type]), fl = filt(ftype, f, q), gg = g(0), pn = pan(p);
    s.connect(fl); fl.connect(gg); gg.connect(pn); pn.connect(N.sfx);
    if (fEnd) fl.frequency.exponentialRampToValueAtTime(fEnd, t + dec);
    env(gg.gain, t, 0.002, peak, dec);
    s.start(t, Math.random() * (s.buffer.duration - dec - 0.1)); stopLater(s, t + dec + 0.05);
  }

  // ---- streaks: many pops per second merge into a rising chime (no machine-gun "뿅뿅뿅")
  const ST = { heat: 0, last: -10, idx: 0, chime: -10, absHeat: 0, absLast: -10, gulp: -10 };
  const CHIME = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
  function decayHeat(h, last, tn, tau) { return h * Math.exp(-Math.max(0, tn - last) / tau); }
  function chime(combo) {
    const tn = now();
    if (tn - ST.chime > 0.7) ST.idx = 0;
    if (tn - ST.chime < 0.068) return;            // ~14 notes/s max: the rest merge into the running streak
    ST.chime = tn;
    const step = ST.idx++ % CHIME.length, t = tn + 0.005, p = Math.sin(ST.idx * 1.7) * 0.45;
    const m = 69 + CHIME[step] + (combo >= 4 ? 2 : 0);
    // a tiny wet blip (still a "뿅", just small) + a bell on the scale step
    const f = mtof(m), o = osc('sine', f * 0.6), gg = g(0), pn = pan(p);
    o.frequency.setValueAtTime(f * 0.6, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.045);
    o.connect(gg); gg.connect(pn); pn.connect(N.sfx);
    env(gg.gain, t, 0.003, 0.16, 0.07); o.start(t); stopLater(o, t + 0.15);
    bell(f * 2, t + 0.01, 0.055 + Math.min(0.03, combo * 0.006), 0.32, -p);
    if (step === CHIME.length - 1) {              // top of the run: a sparkle flourish, then it starts again
      bell(mtof(m + 12), t + 0.07, 0.06, 0.9, 0.3); bell(mtof(m + 19), t + 0.13, 0.045, 1.1, -0.3);
    }
  }
  function pop(tier = 1, combo = 1) {
    if (!live()) return;
    tier = clamp(Math.round(fin(tier, 1)), 0, 5);
    combo = clamp(Math.round(fin(combo, 1)), 1, 5);
    const tn = now();
    ST.heat = decayHeat(ST.heat, ST.last, tn, 0.35) + 1; ST.last = tn;
    if (tier < 3 && ST.heat > 2.2) { chime(combo); return; }
    const nv = voiceBudget();
    if (nv > 6) return;                        // a dozen crumbs in one frame: the first ones already say "뿅뿅뿅"
    const full = nv <= 3, lvl = nv <= 2 ? 1 : nv <= 3 ? 0.7 : 0.4;
    // combo escalation: every combo step raises the pop a whole tone ("뿅 뿅 뿅↑")
    const t = now() + 0.005, f0 = POP_F[tier] * (0.97 + Math.random() * 0.06) * Math.pow(2, (combo - 1) * 2 / 12), p = (Math.random() - 0.5) * 0.5;
    const big = tier / 5;
    // 1) the bubble "뿅": sine whose pitch shoots up as the bubble closes
    const o = osc('sine', f0 * 0.55), gg = g(0), pn = pan(p);
    o.frequency.setValueAtTime(f0 * 0.55, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 1.9, t + 0.055 + big * 0.03);
    o.frequency.exponentialRampToValueAtTime(f0 * 1.6, t + 0.16 + big * 0.06);
    o.connect(gg); gg.connect(pn); pn.connect(N.sfx);
    env(gg.gain, t, 0.004, (0.5 - big * 0.08) * lvl, 0.13 + big * 0.1);
    o.start(t); stopLater(o, t + 0.4);
    // 2) the wet "p" lip: short bandpassed noise transient
    noiseHit(t, 'white', 'bandpass', f0 * 2.6, 1.6, 0.32 * lvl, 0.025, p);
    if (!full) return;
    // 3) slimy body for bigger items: low wet slosh
    if (tier >= 2) noiseHit(t + 0.01, 'pink', 'lowpass', 1400 - big * 600, 1.2, 0.18 + big * 0.22, 0.12 + big * 0.12, p * 0.5, 220);
    if (tier >= 3) {
      const s = osc('sine', 150 - big * 50), sg = g(0);
      s.frequency.exponentialRampToValueAtTime(60, t + 0.18);
      s.connect(sg); sg.connect(N.sfx); env(sg.gain, t, 0.006, 0.35 * big, 0.2); s.start(t); stopLater(s, t + 0.3);
    }
    // 4) sparkle ping (cute top)
    bell(f0 * 2.4, t + 0.04, 0.06 + (combo > 1 ? 0.02 : 0), 0.35, -p);
    // 5) combo sweetener: a little rising pentatonic arpeggio
    if (combo >= 2 && nv === 1) {
      const base = 72 + (5 - tier) * 0.0;   // C5 root, independent of tier so combos sound harmonic
      const n = Math.min(combo + 1, 6);
      for (let i = 0; i < n; i++) {
        const st = PENTA[(i * 2 + combo - 2) % PENTA.length];
        bell(mtof(base + st), t + 0.06 + i * 0.045, 0.07 + combo * 0.01, 0.45 + i * 0.05, (i / n - 0.5) * 0.8);
      }
      if (combo >= 5) bell(mtof(base + 24), t + 0.06 + n * 0.045, 0.06, 0.9, 0);
    }
  }

  function gulp(tier = 1) {
    if (!live()) return;
    tier = clamp(Math.round(fin(tier, 1)), 0, 5);
    const t = now() + 0.005, big = tier / 5;
    // two descending "glug"s through a lowpass (slime swallowing)
    for (let k = 0; k < 2; k++) {
      const tt = t + k * (0.07 + big * 0.04), f = (460 - big * 260) * (k ? 1.25 : 1);
      const o = osc('sine', f), lp = filt('lowpass', 900, 3), gg = g(0);
      o.frequency.setValueAtTime(f, tt);
      o.frequency.exponentialRampToValueAtTime(f * 0.38, tt + 0.11 + big * 0.06);
      o.connect(lp); lp.connect(gg); gg.connect(N.sfx);
      env(gg.gain, tt, 0.006, (k ? 0.18 : 0.3) * (0.8 + big * 0.4), 0.12 + big * 0.08);
      o.start(tt); stopLater(o, tt + 0.35);
    }
    // the suck: bandpassed noise sweeping down
    noiseHit(t, 'pink', 'bandpass', 1800 - big * 700, 2.2, 0.22 + big * 0.12, 0.16 + big * 0.1, 0, 300);
  }

  function fizz(tier = 1, seconds = 0.8) {
    if (!live()) return;
    tier = clamp(Math.round(fin(tier, 1)), 0, 5);
    const dur = clamp(fin(seconds, 0.8), 0.15, 3), big = tier / 5, t = now() + 0.03;
    const s = src(N.buf.fizz, true, 1.25 - big * 0.45), hp = filt('highpass', 1400 - big * 600, 0.7), gg = g(0), pn = pan((Math.random() - 0.5) * 0.4);
    s.connect(hp); hp.connect(gg); gg.connect(pn); pn.connect(N.sfx);
    const peak = 0.12 + big * 0.16;
    gg.gain.setValueAtTime(0.0001, t);
    gg.gain.linearRampToValueAtTime(peak, t + 0.08);
    gg.gain.setValueAtTime(peak, t + dur * 0.45);
    gg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.start(t, Math.random() * 0.8); stopLater(s, t + dur + 0.05);
  }
  // the fizz lasts exactly as long as the item melts inside the slime (items/timing.js), whatever the caller passes
  function absorb(tier = 1) {
    if (!live()) return;
    tier = clamp(Math.round(fin(tier, 1)), 0, 5);
    const tn = now();
    ST.absHeat = decayHeat(ST.absHeat, ST.absLast, tn, 0.4) + 1; ST.absLast = tn;
    if (tier < 3 && ST.absHeat > 2.5) {
      // slurp stream: one continuous suction + fizz layer whose level follows the eat rate (decays by itself)
      const S = N.slurp, lvl = Math.min(0.32, 0.07 + ST.absHeat * 0.012), t = tn + 0.005;
      try {
        S.out.gain.cancelScheduledValues(t);
        S.out.gain.setTargetAtTime(lvl, t, 0.03);
        S.out.gain.setTargetAtTime(0, t + 0.12, 0.22);
        S.bp.frequency.setTargetAtTime(900 + Math.min(1400, ST.absHeat * 45), t, 0.1);
      } catch (e) { /* ignore */ }
      if (tn - ST.gulp > 0.22) { ST.gulp = tn; gulp(tier); }      // an occasional glug keeps it slimy
      return;
    }
    if (tier < 3 && tn - ST.gulp < 0.06) return;
    ST.gulp = tn;
    gulp(tier); fizz(tier, T_SINK + dissolveSeconds(tier) + 0.05);
  }

  function bump(strength = 0.5) {
    if (!live()) return;
    const s = clamp(fin(strength, 0.5), 0, 1);
    if (s < 0.04) return;
    const tm = performance.now();
    if (tm < bumpCool) return;
    bumpCool = tm + 70;
    const t = now() + 0.005;
    // jelly "boing": wobbling sine + soft thud
    const f = 150 + s * 140 + Math.random() * 20;
    const o = osc('sine', f), gg = g(0), vib = osc('sine', 16 + s * 8), va = g(f * 0.12);
    vib.connect(va); va.connect(o.frequency);
    va.gain.setValueAtTime(f * 0.14, t); va.gain.exponentialRampToValueAtTime(f * 0.01, t + 0.3);
    o.frequency.setValueAtTime(f * 1.25, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
    o.connect(gg); gg.connect(N.sfx);
    env(gg.gain, t, 0.005, 0.12 + s * 0.3, 0.22 + s * 0.12);
    o.start(t); vib.start(t); stopLater(o, t + 0.5); stopLater(vib, t + 0.5);
    noiseHit(t, 'brown', 'lowpass', 380, 0.8, 0.25 + s * 0.45, 0.09 + s * 0.06);
  }

  function roll(speed = 0, radius = 0.05) {
    if (!live()) return;
    const tm = performance.now();
    if (tm - lastRollSet < 33 && fin(speed) > 0.02) return;   // ~30 Hz parameter updates (a stop always goes through)
    lastRollSet = tm;
    const r = clamp(fin(radius, 0.05), 0.02, 2), v = Math.max(0, fin(speed));
    const k = clamp(v / (0.6 + r * 3), 0, 1);       // normalized speed for this size
    const R = N.roll;
    const size = clamp((r - 0.05) / 0.7, 0, 1);
    set(R.out.gain, Math.pow(k, 1.3) * (0.11 + size * 0.15), 0.08);
    set(R.lp.frequency, (240 + 900 * k) * (1.2 - size * 0.6), 0.08);
    set(R.bp.frequency, (700 - size * 380) * (0.8 + k * 0.5), 0.1);
    // squish rhythm ~ body rotation rate
    const rate = clamp(v / (2 * Math.PI * r) * 1.5, 0.5, 11);
    set(R.lfo.frequency, rate, 0.1);
    set(R.lfoAmt.gain, 0.55 * k, 0.1);
    set(R.wetG.gain, 0.08 * k * (1 - size * 0.5), 0.1);
    set(R.wetBp.frequency, 700 + 900 * (1 - size), 0.2);
  }

  function click() {
    if (!live()) return;
    const t = now() + 0.003;
    const o = osc('sine', 1350), gg = g(0);
    o.frequency.exponentialRampToValueAtTime(760, t + 0.04);
    o.connect(gg); gg.connect(N.sfx); env(gg.gain, t, 0.002, 0.16, 0.06);
    o.start(t); stopLater(o, t + 0.12);
    noiseHit(t, 'white', 'bandpass', 4200, 2, 0.05, 0.012);
  }
  function toast() { if (!live()) return; const t = now() + 0.01; bell(mtof(84), t, 0.07, 0.4, -0.2); bell(mtof(91), t + 0.07, 0.06, 0.5, 0.2); }
  function dash() {
    if (!live()) return;
    const t = now() + 0.005;
    noiseHit(t, 'pink', 'bandpass', 420, 1.3, 0.38, 0.36, 0, 2600);
    const o = osc('sine', 260), gg = g(0);
    o.frequency.exponentialRampToValueAtTime(820, t + 0.16);
    o.connect(gg); gg.connect(N.sfx); env(gg.gain, t, 0.01, 0.1, 0.2);
    o.start(t); stopLater(o, t + 0.3);
  }
  function jump() {
    if (!live()) return;
    const t = now() + 0.005;
    const o = osc('sine', 280), gg = g(0), vib = osc('sine', 22), va = g(30);
    vib.connect(va); va.connect(o.frequency);
    o.frequency.exponentialRampToValueAtTime(720, t + 0.14);
    o.connect(gg); gg.connect(N.sfx); env(gg.gain, t, 0.006, 0.2, 0.22);
    o.start(t); vib.start(t); stopLater(o, t + 0.32); stopLater(vib, t + 0.32);
    noiseHit(t, 'pink', 'lowpass', 900, 1, 0.12, 0.06);
  }
  function land(strength = 0.5) {
    if (!live()) return;
    const s = clamp(fin(strength, 0.5), 0, 1), t = now() + 0.005;
    noiseHit(t, 'pink', 'lowpass', 900 + s * 600, 1.4, 0.2 + s * 0.35, 0.12 + s * 0.08, 0, 180);
    const o = osc('sine', 120), gg = g(0);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.15);
    o.connect(gg); gg.connect(N.sfx); env(gg.gain, t, 0.004, 0.18 + s * 0.3, 0.18);
    o.start(t); stopLater(o, t + 0.3);
  }
  // size milestone: a small "level up" fanfare (rising arpeggio + sparkle + a wet boing). grow() and milestone() share a
  // limiter so main's tier chime and the HUD's milestone card never stack into a mess.
  let lastFanfare = -10;
  function milestone(kind = 'tier') {
    if (!live()) return;
    const tn = now();
    if (tn - lastFanfare < 1.4) return;
    lastFanfare = tn;
    const t = tn + 0.01;
    const stairs = kind === 'stairs';
    const seq = stairs ? [67, 72, 76, 79, 84] : [72, 76, 79, 84];
    seq.forEach((m, i) => bell(mtof(m), t + i * 0.075, 0.11, 0.55, (i - seq.length / 2) * 0.25));
    const tt = t + seq.length * 0.075;
    bell(mtof(stairs ? 88 : 88), tt, 0.1, 1.2, 0); bell(mtof(stairs ? 91 : 91), tt + 0.01, 0.05, 1.3, 0.3);
    bell(mtof(96), tt + 0.12, 0.04, 1.2, -0.3);
    // jelly boing under it
    const o = osc('sine', 180), gg = g(0);
    o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(420, t + 0.12); o.frequency.exponentialRampToValueAtTime(260, t + 0.3);
    o.connect(gg); gg.connect(N.sfx); env(gg.gain, t, 0.01, 0.22, 0.3); o.start(t); stopLater(o, t + 0.5);
  }
  function grow() { milestone('tier'); }
  function tick(final = false) {
    if (!live()) return;
    const t = now() + 0.005;
    noiseHit(t, 'white', 'bandpass', final ? 1500 : 2300, 6, final ? 0.5 : 0.32, 0.05);
    bell(final ? mtof(79) : mtof(91), t, final ? 0.12 : 0.08, final ? 0.6 : 0.12);
  }
  function start() {
    if (!live()) return;
    const t = now() + 0.02;
    [67, 72, 76, 79].forEach((m, i) => bell(mtof(m), t + i * 0.1, 0.11, 0.5, (i - 1.5) * 0.25));
    bell(mtof(84), t + 0.42, 0.12, 1.2, 0); bell(mtof(88), t + 0.42, 0.06, 1.2, 0);
    pop(1, 1);
  }
  function fanfare(stars = 2) {
    if (!live()) return;
    const t = now() + 0.05;
    const seq = [72, 76, 79, 84, 79, 84, 88];
    seq.forEach((m, i) => bell(mtof(m), t + i * 0.12, 0.16, i === seq.length - 1 ? 1.6 : 0.45, (i % 2 ? 0.25 : -0.25)));
    if (stars >= 3) [91, 96].forEach((m, i) => bell(mtof(m), t + 0.95 + i * 0.1, 0.07, 1.4, 0));
  }

  // ------------------------------------------------------------------ music: lo-fi bossa (86 BPM, 8 bars)
  // chords as MIDI notes (voiced around middle C), bass root
  const PROG = [
    { n: [62, 66, 69, 73, 76], b: 38 },  // Dmaj9
    { n: [62, 66, 69, 71, 76], b: 38 },  // D6/9
    { n: [62, 67, 71, 74, 78], b: 43 },  // Gmaj9 (with 3rd on top)
    { n: [62, 67, 70, 74, 76], b: 43 },  // Gm6/9
    { n: [61, 64, 66, 69, 73], b: 42 },  // F#m7
    { n: [63, 66, 69, 71, 72], b: 35 },  // B7b9
    { n: [62, 64, 67, 71, 74], b: 40 },  // Em9
    { n: [61, 66, 67, 71, 74], b: 33 },  // A13
  ];
  const SPB = 60 / BPM;            // seconds per beat
  const COMP = [[0, 1.5, 3], [0.5, 2, 3.5]];   // bossa comping (beats) for even / odd bars
  const CLAVE = [[0, 1.5, 3], [1, 2]];         // 3-2 son clave over two bars (beats)
  let M = null;   // music runtime
  function startMusic() {
    if (!ctx || !N) return;
    if (M) { M.stopping = false; set(N.music.gain, MUSIC_GAIN * vol.music, 0.8); musicPlaying = true; return; }
    const keys = g(0.55), kp = pan(0), trem = osc('sine', 4.2), tremA = g(0.12);
    trem.connect(tremA); tremA.connect(keys.gain); keys.connect(kp); kp.connect(N.music);
    const wob = osc('sine', 0.43), wobA = g(7);   // tape wobble in cents
    wob.connect(wobA);
    const bass = g(0.9); bass.connect(N.music);
    const drums = g(0.5); drums.connect(N.music);
    const vinyl = src(N.buf.crackle, true), vg = g(0.35), vhp = filt('highpass', 900, 0.5);
    vinyl.connect(vhp); vhp.connect(vg); vg.connect(N.music);
    trem.start(); wob.start(); vinyl.start();
    M = { keys, bass, drums, trem, wob, wobA, vinyl, nextT: ctx.currentTime + 0.15, step: 0, rnd: lcg(1212), timer: 0, stopping: false };
    N.music.gain.setValueAtTime(0, ctx.currentTime);
    set(N.music.gain, MUSIC_GAIN * vol.music, 0.8);
    M.timer = setInterval(schedule, 40);
    musicPlaying = true;
    schedule();
  }
  function stopMusic() {
    if (!M) { musicPlaying = false; return; }
    set(N.music.gain, 0, 0.4);
    const m = M; m.stopping = true;
    setTimeout(() => {
      if (!m.stopping) return;
      clearInterval(m.timer);
      [m.trem, m.wob, m.vinyl].forEach((n) => { try { n.stop(); } catch (e) { /* ignore */ } });
      [m.keys, m.bass, m.drums].forEach((n) => { try { n.disconnect(); } catch (e) { /* ignore */ } });
      if (M === m) M = null;
    }, 2200);
    musicPlaying = false;
  }
  function ep(t, f, dur, peak, out, type = 'sine', detuneNode = null) {
    const o = osc(type, f), gg = g(0);
    if (detuneNode) detuneNode.connect(o.detune);
    o.connect(gg); gg.connect(out);
    gg.gain.setValueAtTime(0.0001, t);
    gg.gain.linearRampToValueAtTime(peak, t + 0.012);
    gg.gain.exponentialRampToValueAtTime(peak * 0.35, t + Math.min(0.25, dur * 0.4));
    gg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); stopLater(o, t + dur + 0.05);
    o.onended = () => { try { if (detuneNode) detuneNode.disconnect(o.detune); } catch (e) { /* ignore */ } };
  }
  function rhodes(t, m, dur, vel) {
    const f = mtof(m);
    ep(t, f, dur, 0.05 * vel, M.keys, 'sine', M.wobA);
    ep(t, f * 2, dur * 0.5, 0.012 * vel, M.keys, 'sine', M.wobA);       // bell partial
    ep(t, f * 3.01, 0.12, 0.006 * vel, M.keys, 'triangle');              // tine click
  }
  function drumHit(t, kind, vel = 1) {
    if (kind === 'kick') {
      const o = osc('sine', 110), gg = g(0); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      o.connect(gg); gg.connect(M.drums); env(gg.gain, t, 0.003, 0.5 * vel, 0.22); o.start(t); stopLater(o, t + 0.3);
    } else {
      const s = src(N.buf.white), fl = kind === 'shaker' ? filt('highpass', 6500, 0.7) : filt('bandpass', 1700, 5), gg = g(0);
      s.connect(fl); fl.connect(gg); gg.connect(M.drums);
      const dec = kind === 'shaker' ? 0.045 : 0.03;
      env(gg.gain, t, kind === 'shaker' ? 0.008 : 0.001, (kind === 'shaker' ? 0.09 : 0.32) * vel, dec);
      s.start(t, Math.random()); stopLater(s, t + dec + 0.05);
    }
  }
  function scheduleBar(t0, bar) {
    const ch = PROG[bar % PROG.length], r = M.rnd;
    // keys (bossa comping)
    for (const b of COMP[bar % 2]) {
      const t = t0 + b * SPB + (r() - 0.5) * 0.012, vel = 0.8 + r() * 0.3;
      ch.n.forEach((m, i) => rhodes(t + i * 0.006, m, SPB * 1.3, vel * (i === ch.n.length - 1 ? 1.1 : 0.85)));
    }
    // bass: root (1), fifth (2&), root (3), fifth (4&)
    const bassPat = [[0, 0, 1.4], [1.5, 7, 0.45], [2, 0, 0.9], [3.5, 7, 0.45]];
    for (const [b, iv, len] of bassPat) {
      const t = t0 + b * SPB, f = mtof(ch.b + iv);
      ep(t, f, SPB * len + 0.1, 0.22, M.bass, 'triangle');
      ep(t, f * 2, SPB * len * 0.6, 0.04, M.bass, 'sine');
    }
    // drums: soft kick on 1 and 3, swung shaker 8ths, clave rim
    drumHit(t0, 'kick', 1); drumHit(t0 + 2 * SPB, 'kick', 0.7);
    for (let i = 0; i < 8; i++) drumHit(t0 + (i * 0.5 + (i % 2 ? 0.06 : 0)) * SPB, 'shaker', i % 2 ? 0.6 : 1);
    for (const b of CLAVE[bar % 2]) drumHit(t0 + b * SPB, 'rim', 0.7);
    // sparse vibraphone melody from the chord tones (+9 / 13 colour), seeded
    const notes = r() < 0.75 ? (r() < 0.5 ? 1 : 2) : 0;
    for (let i = 0; i < notes; i++) {
      const b = [0.5, 1, 2.5, 3][Math.floor(r() * 4)];
      const m = ch.n[1 + Math.floor(r() * (ch.n.length - 1))] + 12;
      const t = t0 + b * SPB;
      ep(t, mtof(m), 1.6, 0.035, M.keys, 'sine');
      ep(t, mtof(m) * 4, 0.5, 0.006, M.keys, 'sine');
    }
  }
  function schedule() {
    if (!M || !ctx || M.stopping) return;
    const ahead = ctx.currentTime + 0.35;
    // if we fell far behind (tab hidden), skip ahead rather than bursting notes
    if (M.nextT < ctx.currentTime - 0.2) M.nextT = ctx.currentTime + 0.05;
    while (M.nextT < ahead) {
      scheduleBar(M.nextT, M.step);
      M.step++;
      M.nextT += 4 * SPB;
    }
  }

  function music(on) {
    wantMusic = !!on;
    if (!live() && ctx == null) return;     // started at unlock()
    if (wantMusic) startMusic(); else stopMusic();
  }

  // ------------------------------------------------------------------ misc
  function setMuted(m) {
    muted = !!m;
    if (N) { try { const t = now(); N.mute.gain.cancelScheduledValues(t); N.mute.gain.setValueAtTime(N.mute.gain.value, t); N.mute.gain.linearRampToValueAtTime(muted ? 0 : 1, t + (muted ? 0.004 : 0.03)); } catch (e) { /* ignore */ } }
  }
  function setVolume(v = {}) {
    if (v.sfx != null) vol.sfx = clamp(fin(v.sfx, 1), 0, 2);
    if (v.music != null) vol.music = clamp(fin(v.music, 1), 0, 2);
    if (N) { set(N.sfx.gain, SFX_GAIN * vol.sfx, 0.05); if (musicPlaying) set(N.music.gain, MUSIC_GAIN * vol.music, 0.2); }
  }
  function dispose() {
    document.removeEventListener('visibilitychange', onVis);
    if (M) clearInterval(M.timer);
    try { ctx && ctx.close(); } catch (e) { /* ignore */ }
    ctx = null; N = null; M = null;
  }

  const api = {
    unlock, pop, bump, roll, music, setMuted,
    absorb, gulp, fizz, click, toast, dash, jump, land, grow, milestone, tick, start, fanfare, setVolume, dispose,
    get muted() { return muted; }, get musicOn() { return musicPlaying; }, get ready() { return live(); },
    get _ctx() { return ctx; },
  };
  current = api;
  return api;
}
