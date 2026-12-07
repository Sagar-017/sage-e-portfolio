/**
 * SAGE-E's sound kit, synthesised live with the browser's Web Audio API: no files, no
 * services, nothing to pay for or license.
 *
 *  - voice(): a warm, cute robot voice — soft FM "coo" syllables with smooth pitch glides
 *    and a light vibrato (no harsh buzz), now and then a faint radio-tuning swish.
 *  - servo()/step()/whir(): gentle motor hum, soft rubber-foot thumps and gravel scuffs.
 *  - ambient(): wind, rain, birdsong and crickets that follow the habitat.
 *
 * Sound is OFF until the visitor turns it on (browsers need that click anyway).
 */

export type VoiceKind = 'chatter' | 'happy' | 'sad' | 'angry' | 'startled' | 'yawn' | 'question' | 'giggle';

type Listener = () => void;
const KEY = 'sage-e-sound';
const r = (a: number, b: number) => a + Math.random() * (b - a);

/** One syllable: pitch path (start → peak → end), length and pause after. */
interface Syl { f0: number; f1: number; f2: number; dur: number; gap: number; vib?: number }

function plan(kind: VoiceKind): Syl[] {
  const out: Syl[] = [];
  const add = (f0: number, f1: number, f2: number, dur: number, gap = r(0.04, 0.08), vib = 0) => out.push({ f0, f1, f2, dur, gap, vib });
  switch (kind) {
    case 'happy': // bouncy rising "wee-oo-wee!"
      for (let i = 0; i < 3; i++) { const f = 420 + i * 70; add(f, f * 1.25, f * 1.1, r(0.09, 0.13)); }
      add(560, 900, 820, 0.26, 0, 7);
      break;
    case 'question': // "hmm-mm?" rising at the end
      add(380, 440, 400, 0.14); add(400, 380, 360, 0.12); add(360, 520, 680, 0.26, 0);
      break;
    case 'sad': // soft "awww" falling
      add(520, 480, 360, 0.3, 0.06, 5); add(400, 380, 260, 0.36, 0, 4);
      break;
    case 'angry': // grumbly low "hmph hmph"
      for (let i = 0; i < 3; i++) { const f = r(190, 230); add(f, f * 1.08, f * 0.8, r(0.09, 0.12), 0.05); }
      break;
    case 'startled': // "WHOA!" quick upward squeak
      add(500, 1100, 950, 0.2, 0.04); add(900, 980, 900, 0.07, 0);
      break;
    case 'yawn': // long sleepy "haaa-ummm"
      add(480, 560, 200, 1.0, 0.08, 3); add(210, 200, 180, 0.26, 0);
      break;
    case 'giggle': // "hee-hee-hee"
      for (let i = 0; i < 4; i++) { const f = 820 - i * 40; add(f, f * 1.12, f * 0.95, 0.07, 0.05); }
      break;
    default: { // conversational burble
      const n = Math.round(r(3, 5)), base = r(360, 460);
      for (let i = 0; i < n; i++) { const f = base * r(0.85, 1.2); add(f, f * r(1.05, 1.3), f * r(0.85, 1.1), r(0.08, 0.15)); }
    }
  }
  return out;
}

interface AmbientCfg { wind: number; rain: number; birds: boolean; crickets: boolean }

class Sfx {
  muted = true;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noiseBuf: AudioBuffer | null = null;
  private brownBuf: AudioBuffer | null = null;
  private listeners = new Set<Listener>();
  private voiceUntil = 0;
  private lastStep = 0;
  private servoGain: GainNode | null = null;
  private servoOsc: OscillatorNode | null = null;
  private amb: AmbientCfg = { wind: 0, rain: 0, birds: false, crickets: false };
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private critterTimer = 0;

  constructor() {
    try { this.muted = localStorage.getItem(KEY) !== '0'; } catch { /* private mode */ }
    // An AudioContext can only start after a user gesture; resume on the first one.
    const unlock = () => { if (!this.muted) { this.ac(); this.applyAmbient(); } };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  subscribe = (l: Listener) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getMuted = () => this.muted;

  setMuted(m: boolean) {
    this.muted = m;
    try { localStorage.setItem(KEY, m ? '1' : '0'); } catch { /* ignore */ }
    if (m) this.servo(false);
    else this.ac();
    this.applyAmbient();
    this.listeners.forEach((l) => l());
  }

  private ac() {
    if (this.muted) return null;
    if (!this.ctx) {
      try {
        const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const c = new C();
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -18; comp.ratio.value = 3;
        this.out = c.createGain();
        this.out.gain.value = 0.6;
        this.out.connect(comp).connect(c.destination);
        this.ctx = c;
      } catch { return null; }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private white(c: AudioContext) {
    if (!this.noiseBuf) {
      this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuf;
  }
  /** Brown noise: deep, soft rumble (wind, thunder, footsteps). */
  private brown(c: AudioContext) {
    if (!this.brownBuf) {
      this.brownBuf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
      const d = this.brownBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    }
    return this.brownBuf;
  }

  private burst(c: AudioContext, t: number, dur: number, type: BiquadFilterType, freq: number, q: number, gain: number, brown = false) {
    const n = c.createBufferSource();
    n.buffer = brown ? this.brown(c) : this.white(c);
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f).connect(g).connect(this.out);
    n.start(t, Math.random() * 1.5, dur + 0.05);
  }

  private tone(c: AudioContext, t: number, type: OscillatorType, f0: number, f1: number, dur: number, gain: number) {
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.015, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + dur + 0.02);
  }

  /** Cute robot voice. Skipped while another line is still playing unless forced. */
  voice(kind: VoiceKind = 'chatter', force = false) {
    const c = this.ac();
    if (!c) return;
    const now = c.currentTime;
    if (!force && now < this.voiceUntil - 0.05) return;
    let t = now + 0.03;
    if (Math.random() < 0.2) { // faint radio-dial swish before speaking
      this.burst(c, t, 0.16, 'bandpass', 1800, 1.2, 0.025);
      t += 0.08;
    }
    const bus = c.createBiquadFilter(); bus.type = 'lowpass'; bus.frequency.value = 2600; bus.Q.value = 0.5;
    bus.connect(this.out);
    for (const s of plan(kind)) {
      const end = t + s.dur;
      // carrier
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(s.f0, t);
      o.frequency.linearRampToValueAtTime(s.f1, t + s.dur * 0.45);
      o.frequency.linearRampToValueAtTime(s.f2, end);
      // gentle FM for a soft "vowel" colour
      const mod = c.createOscillator(); mod.type = 'sine';
      mod.frequency.setValueAtTime(s.f0 * 2, t);
      mod.frequency.linearRampToValueAtTime(s.f2 * 2, end);
      const idx = c.createGain();
      idx.gain.setValueAtTime(s.f0 * 0.6, t);
      idx.gain.linearRampToValueAtTime(s.f0 * 0.25, end);
      mod.connect(idx).connect(o.frequency);
      // vibrato
      if (s.vib) {
        const v = c.createOscillator(); v.frequency.value = s.vib;
        const vg = c.createGain(); vg.gain.value = s.f1 * 0.03;
        v.connect(vg).connect(o.frequency);
        v.start(t); v.stop(end + 0.05);
      }
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.025);
      g.gain.setValueAtTime(0.22, end - Math.min(0.06, s.dur * 0.4));
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      o.connect(g).connect(bus);
      o.start(t); o.stop(end + 0.05);
      mod.start(t); mod.stop(end + 0.05);
      t = end + s.gap;
    }
    this.voiceUntil = t;
  }

  /** Soft motor hum while walking or climbing. */
  servo(on: boolean, rate = 1) {
    const c = on ? this.ac() : this.ctx;
    if (!c) return;
    if (!this.servoGain) {
      if (!on) return;
      this.servoGain = c.createGain(); this.servoGain.gain.value = 0;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 0.7;
      this.servoOsc = c.createOscillator(); this.servoOsc.type = 'triangle'; this.servoOsc.frequency.value = 55;
      this.servoOsc.connect(lp).connect(this.servoGain);
      // a whisper of gear noise on top
      const n = c.createBufferSource(); n.buffer = this.brown(c); n.loop = true;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.8;
      const ng = c.createGain(); ng.gain.value = 0.35;
      n.connect(bp).connect(ng).connect(this.servoGain);
      this.servoGain.connect(this.out);
      this.servoOsc.start(); n.start();
    }
    const t = c.currentTime;
    this.servoGain.gain.setTargetAtTime(on && !this.muted ? 0.05 : 0, t, 0.12);
    if (on) this.servoOsc!.frequency.setTargetAtTime(48 + 14 * rate, t, 0.2);
  }

  /** A footstep: soft rubber-pad thump and a little gravel scuff. */
  step() {
    const c = this.ac();
    if (!c) return;
    const now = c.currentTime;
    if (now - this.lastStep < 0.16) return;
    this.lastStep = now;
    const t = now + 0.005;
    this.tone(c, t, 'sine', r(80, 95), 45, 0.09, 0.14);
    this.burst(c, t + 0.01, r(0.06, 0.1), 'lowpass', r(500, 900), 0.7, 0.05);
  }

  /** Smooth servo sweep for arm/body motions. */
  whir(dur = 0.4) {
    const c = this.ac();
    if (!c) return;
    const t = c.currentTime + 0.01;
    const o = c.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(r(140, 170), t);
    o.frequency.linearRampToValueAtTime(r(260, 320), t + dur * 0.5);
    o.frequency.linearRampToValueAtTime(r(180, 210), t + dur);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.out);
    o.start(t); o.stop(t + dur + 0.02);
  }

  /** Soft "bloop" for pokes and hops. */
  boing() {
    const c = this.ac();
    if (!c) return;
    const t = c.currentTime + 0.01;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.08);
    o.frequency.exponentialRampToValueAtTime(300, t + 0.2);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + 0.25);
  }

  thud() {
    const c = this.ac();
    if (!c) return;
    const t = c.currentTime + 0.01;
    this.tone(c, t, 'sine', 110, 38, 0.3, 0.32);
    this.burst(c, t, 0.25, 'lowpass', 350, 0.7, 0.18, true);
  }

  /** "gulp gulp" for the water bottle. */
  gulp() {
    const c = this.ac();
    if (!c) return;
    const t = c.currentTime + 0.02;
    for (let i = 0; i < 3; i++) {
      this.tone(c, t + i * 0.32, 'sine', 330, 160, 0.12, 0.12);
      this.tone(c, t + i * 0.32 + 0.1, 'sine', 900, 1400, 0.05, 0.03);
    }
  }

  thunder() {
    const c = this.ac();
    if (!c) return;
    const t = c.currentTime + 0.02;
    this.burst(c, t, 3.2, 'lowpass', 160, 0.8, 0.5, true);
    this.burst(c, t + 0.15, 1.4, 'lowpass', 420, 0.6, 0.18, true);
  }

  // ---------------------------------------------------------------- ambience
  ambient(cfg: AmbientCfg) {
    this.amb = cfg;
    this.applyAmbient();
  }

  private applyAmbient() {
    const c = this.muted ? this.ctx : this.ac();
    if (!c) return;
    const on = !this.muted;
    if (!this.windGain) {
      // wind: brown noise through a slowly breathing low-pass
      const n = c.createBufferSource(); n.buffer = this.brown(c); n.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400; lp.Q.value = 0.6;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.09;
      const lg = c.createGain(); lg.gain.value = 260;
      lfo.connect(lg).connect(lp.frequency);
      this.windGain = c.createGain(); this.windGain.gain.value = 0;
      n.connect(lp).connect(this.windGain).connect(this.out);
      n.start(); lfo.start();
      // rain: white noise, band-limited to a soft hiss
      const rn = c.createBufferSource(); rn.buffer = this.white(c); rn.loop = true;
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
      const lp2 = c.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 5000;
      this.rainGain = c.createGain(); this.rainGain.gain.value = 0;
      rn.connect(hp).connect(lp2).connect(this.rainGain).connect(this.out);
      rn.start();
    }
    const t = c.currentTime;
    this.windGain.gain.setTargetAtTime(on ? 0.05 + this.amb.wind * 0.06 : 0, t, 0.8);
    this.rainGain!.gain.setTargetAtTime(on ? this.amb.rain * 0.07 : 0, t, 0.8);
    window.clearTimeout(this.critterTimer);
    if (on && (this.amb.birds || this.amb.crickets)) this.critters();
  }

  private critters() {
    const c = this.ctx;
    if (!c || this.muted) return;
    const t = c.currentTime + 0.05;
    if (this.amb.birds) {
      const n = Math.round(r(2, 5)), base = r(2400, 3400);
      for (let i = 0; i < n; i++) {
        const st = t + i * r(0.09, 0.16);
        this.tone(c, st, 'sine', base * r(0.9, 1.1), base * r(1.25, 1.5), r(0.05, 0.09), 0.018);
      }
    } else if (this.amb.crickets) {
      for (let k = 0; k < 2; k++) for (let i = 0; i < 3; i++) this.tone(c, t + k * 0.35 + i * 0.045, 'sine', 4400, 4300, 0.03, 0.01);
    }
    this.critterTimer = window.setTimeout(() => this.critters(), this.amb.birds ? r(3000, 9000) : r(700, 1600));
  }
}

export const sfx = new Sfx();
