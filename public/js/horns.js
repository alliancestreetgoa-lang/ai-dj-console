// The air horn and the brass. Built from the research in reports/DJ air horn and trumpet use.md:
//  - The air horn is the stadium canister horn, measured from free recordings: one bright, steady tone near 415 Hz
//    whose harmonics 3 to 11 (1.2 to 4.6 kHz) form a plateau. Not a chord and no pitch fall; a quick start and stop.
//  - A trumpet gets brighter as it gets louder, starts a little flat, and its vibrato comes in late.
//  - Every horn or brass sound rings into an echo whose repeats get darker and thinner: in time with the beat when
//    there is one, a short slap over a famous song at full volume, long repeats over a cut or a quiet song.
// These functions are mixed into the sound engine (engine.js), so `this` is the Engine.

// The canister horn's harmonics 1 to 24, as linear levels (the average of two measured recordings).
const HORN_HARMONICS = [0.24, 0.1, 0.79, 1.0, 0.94, 0.79, 0.63, 0.6, 0.56, 0.5, 0.47, 0.35, 0.25, 0.21, 0.18, 0.17, 0.15, 0.12, 0.11, 0.11, 0.11, 0.09, 0.07, 0.06];
const HORN_HZ = 415; // G#4: the canister horn's own note
// The horn is three copies of the tone a few cents apart (the middle one loudest), for a bigger horn. Each copy's peak
// is 1, so this keeps the stack's peak at about 1.
const HORN_STACK = [[-7, 0.36], [0, 1], [6, 0.36]];
const HORN_VOICE = 0.58;
// How loud the horn and the brass are, set by measurement on 5 Dec 2026 against the AI music's usual level (house, about
// -9.3 dB RMS where it was measured, peaks about 1.2): the held horn about 2 dB under the music (its peaks about 0.85,
// well under the music's), a held trumpet note and the tutari about 3 dB under. The research's rule: a horn should
// peak no louder than the record, and cut through with its tone rather than its volume.
export const BRASS_GAIN = { horn: 1.3, trumpet: 1.55, tutari: 1.2 };

// How a horn or brass sound rings out. time: seconds between repeats (0: one beat of the music); fb: how much of each
// repeat comes back; wet: the echo's level; dark and thin: the filters inside the loop, which every repeat passes
// again, so each one comes back darker and thinner.
const SPACE = {
  beat: { time: 0, fb: 0.42, wet: 0.42, dark: 3600, thin: 380 }, // in time with the beat: dies within a bar
  bridge: { time: 0, fb: 0.56, wet: 0.5, dark: 3000, thin: 450 }, // in time, and longer: the repeats straddle a cut
  slap: { time: [0.09, 0.14], fb: 0.2, wet: 0.3, dark: 4800, thin: 300 }, // over a famous song at full volume
  long: { time: [0.35, 0.45], fb: 0.55, wet: 0.48, dark: 2600, thin: 520 }, // a free echo over a cut or a quiet song
};
// The sound of each kind: lo, a low cut (12 dB an octave); pk and pkGain, a lift where the ear is most sensitive;
// top, the highest it reaches.
const EQ = {
  horn: { lo: 250, pk: 2800, pkGain: 2.5, top: 10000 },
  trumpet: { lo: 160, pk: 1350, pkGain: 2, top: 9000 },
  tutari: { lo: 200, pk: 1150, pkGain: 5, top: 7000 },
};
// The pads that sound while they are held (the others play their whole sound): a tap gives a short blast, a hold a
// long one, quick taps a salute.
export const HOLD = new Set(['horn', 'trumpet']);
// One sound of each group at a time: a new one cuts off the one before (a horn cuts off the trumpet, a boom cuts off
// an 808 drop). A hit (a drop or an impact) also cuts off a riser that is still climbing.
export const CHOKE = { horn: 'horn', trumpet: 'horn', fanfare: 'horn', baraat: 'horn', tutari: 'horn', braam: 'horn', boom: 'hit', drop808: 'hit', riser: 'riser' };
export const CHOKE_CUTS = { hit: ['riser'] };
// The sounds that make their own chain and register themselves (the others are given a volume of their own by shot()).
export const OWN_VOICE = new Set(['horn', 'trumpet', 'fanfare', 'baraat', 'tutari']);

// The baraat band's riff: an original march-style phrase (not a film tune). [step of the key's scale, beat, beats long]
const BARAAT = [
  [0, 0, 0.5], [0, 0.5, 0.5], [2, 1, 0.5], [4, 1.5, 0.5], [7, 2, 1], [6, 3, 0.5], [4, 3.5, 0.5],
  [5, 4, 0.75], [4, 4.75, 0.25], [2, 5, 0.5], [4, 5.5, 0.5], [0, 6, 1.6],
];
// The band's lines: steps below the tune, how loud, how bright
const BAND = [[0, 1, 0.85], [-2, 0.62, 0.7], [-7, 0.55, 0.5]];
// A fanfare call: three quick notes and a held one, ending in a fall
const CALL = [[4, 0, 1 / 3], [4, 1 / 3, 1 / 3], [4, 2 / 3, 1 / 3], [7, 1, 2.2]];
// The dhol under the baraat band, in eighths over a bar: L the low side, H the high side, '.' rest
const DHOL = 'LHHLHLHH';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export const HornMethods = {
  // ---------- shared parts ----------
  // The canister horn's tone as one wave. Its harmonics are given phases (Schroeder's) that keep the wave's peaks low:
  // about 9.5 dB more loudness for the same peak than the spiky real wave, so the safety limiter is left alone.
  hornWave() {
    if (this._hornWave) return this._hornWave;
    const A = HORN_HARMONICS;
    const P = A.map((a) => a * a);
    const sum = P.reduce((s, p) => s + p, 0);
    const re = new Float32Array(A.length + 1);
    const im = new Float32Array(A.length + 1);
    for (let k = 1; k <= A.length; k++) {
      let s = 0;
      for (let l = 1; l < k; l++) s += ((k - l) * P[l - 1]) / sum;
      const phi = -2 * Math.PI * s;
      re[k] = A[k - 1] * Math.cos(phi);
      im[k] = -A[k - 1] * Math.sin(phi);
    }
    this._hornWave = this.ctx.createPeriodicWave(re, im); // scaled by the browser so that its peak is 1
    return this._hornWave;
  },
  // Which echo suits a horn now, when the caller has not said: in time with the beat if a beat is running; over a
  // famous song, a slap while it plays at full volume and long repeats when the DJ has turned it down or cut it.
  hornSpace() {
    if (this.playing || this.br) return 'beat';
    const lv = typeof this.songLevel === 'function' ? this.songLevel() : null;
    if (lv == null) return 'long';
    return lv >= 0.6 ? 'slap' : 'long';
  },
  // One horn or brass sound's own chain: its EQ, its echo, a little of the shared reverb, and a volume of its own (out)
  // so that the next press can cut it off. kind: 'horn', 'trumpet' or 'tutari' (see EQ). level: how loud (1: measured).
  brassChain(kind, space, dest, level = 1) {
    const c = this.ctx;
    const S = SPACE[space] || SPACE.long;
    const E = EQ[kind] || EQ.horn;
    const gain = (v) => {
      const n = c.createGain();
      n.gain.value = v;
      return n;
    };
    const bq = (type, f, q, g = 0) => {
      const n = c.createBiquadFilter();
      n.type = type;
      n.frequency.value = f;
      n.Q.value = q;
      n.gain.value = g;
      return n;
    };
    const input = gain(1);
    const lo = bq('highpass', E.lo, 0.707);
    const pk = bq('peaking', E.pk, 0.9, E.pkGain);
    const top = bq('lowpass', E.top * (0.9 + Math.random() * 0.2), 0.5); // each sound a little brighter or darker
    const out = gain(1);
    const vol = gain(level * (BRASS_GAIN[kind] || 1) * (this.brassLevel ?? 1));
    input.connect(lo).connect(pk).connect(top).connect(out);
    // the echo: a delay that feeds itself through a low-pass and a high-pass filter
    const beat = 60 / (this.bpm || 120);
    const time = S.time ? S.time[0] + Math.random() * (S.time[1] - S.time[0]) : Math.min(1, beat);
    const send = gain(S.wet);
    const dl = c.createDelay(1.6);
    dl.delayTime.value = time;
    const fb = gain(Math.max(0, S.fb + (Math.random() - 0.5) * 0.1));
    const dk = bq('lowpass', S.dark, 0.6);
    const th = bq('highpass', S.thin, 0.6);
    top.connect(send).connect(dl).connect(dk).connect(th).connect(fb).connect(dl);
    th.connect(out);
    // a little room around it
    const room = gain(0.1);
    top.connect(room).connect(this.reverb);
    out.connect(vol).connect(dest);
    const nodes = [input, lo, pk, top, out, vol, send, dl, fb, dk, th, room];
    let freed = false;
    // Let the chain go once its echo has died away (a loop with a delay in it would otherwise stay alive).
    const free = (after) => {
      if (freed) return;
      freed = true;
      setTimeout(() => nodes.forEach((n) => {
        try {
          n.disconnect();
        } catch {}
      }), Math.max(0.5, after) * 1000);
    };
    return { input, out, free, space };
  },

  // ---------- the air horn ----------
  // One blast of the canister horn into `dest` from t. It lasts `len` seconds, or (len null) until release() is called.
  // cents: its pitch against 415 Hz.
  hornBlast(t, dest, { len = null, cents = 0, level = 1 } = {}) {
    const c = this.ctx;
    const env = c.createGain();
    const a = 0.012 + Math.random() * 0.01; // full level within 12 to 22 ms
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + a);
    env.connect(dest);
    const wave = this.hornWave();
    const drift = Math.random() * 18; // the canister's slow upward drift, in cents
    const base = cents + (Math.random() - 0.5) * 14; // no two blasts at quite the same pitch
    const oscs = HORN_STACK.map(([dc, v]) => {
      const o = c.createOscillator();
      o.setPeriodicWave(wave);
      o.frequency.value = HORN_HZ;
      const d = base + dc + (Math.random() - 0.5) * 5;
      o.detune.setValueAtTime(d, t);
      o.detune.linearRampToValueAtTime(d + drift, t + 1.8);
      const g = c.createGain();
      g.gain.value = v * HORN_VOICE;
      o.connect(g).connect(env);
      o.start(t);
      return o;
    });
    let end = 0;
    // Ends the blast at `at` (at once if left out): the horn stops within about 70 ms, as the real one does.
    const release = (at) => {
      if (end) return end;
      end = Math.max(at ?? c.currentTime, t + a + 0.02, c.currentTime + 0.004);
      env.gain.cancelScheduledValues(end);
      env.gain.setValueAtTime(level, end);
      env.gain.setTargetAtTime(0, end, 0.02);
      for (const o of oscs) o.stop(end + 0.3);
      return end;
    };
    if (len != null) release(t + len);
    return { t, release };
  },
  // The pitch of the horn in cents against 415 Hz. Over music whose key is known (AI music, or a song whose key was
  // found), the key note or its fifth nearest 415 Hz, so the horn is in key; otherwise the horn's own note.
  hornCents() {
    const T = this.br ? this.br.track : this.playing && this.cur ? this.cur.track : null;
    if (!T || (T.audio && !T.keyFound) || T.root == null) return 0;
    const at = 1200 * Math.log2(HORN_HZ / 440) + 6900; // 415 Hz in cents above MIDI note 0
    let best = 0;
    let gap = 1e9;
    for (const pc of [T.root % 12, (T.root + 7) % 12]) {
      for (let m = 60; m <= 72; m++) {
        if (m % 12 !== pc) continue;
        const d = m * 100 - at;
        if (Math.abs(d) < gap) {
          gap = Math.abs(d);
          best = d;
        }
      }
    }
    return best;
  },
  // The AI DJ's horn, or a pad press that is not held: a pattern whose main blast lands at `at`.
  //   single  one blast (a small moment; the first beat of a drop)
  //   salute  short hits leading in, then a long blast on `at` (the big moment, after a shout or at a cut)
  //   triple  three even blasts (a celebration, never a way from one song to the next)
  //   long    one held blast (to fill a gap; kept short)
  // beat: a beat's length when `at` is on a beat grid, otherwise 0. space: the echo (see SPACE); left out, it suits
  // what is playing. bus: where it goes (the AI DJ's move has its own volume); left out, the effects.
  // Returns the time of the first blast.
  hornCall(at, pattern = 'single', { beat = 0, space, bus = null, level = 1 } = {}) {
    const c = this.ctx;
    const sp = space || this.hornSpace();
    const ch = this.brassChain('horn', sp, bus || this.sink || this.fx, level);
    const cents = this.hornCents();
    const vary = (x) => x * (0.9 + Math.random() * 0.2); // blast lengths +-10%
    const blasts = [];
    if (pattern === 'salute') {
      const hits = Math.random() < 0.4 ? 4 : 3;
      const gap = beat ? beat / 4 : 0.12 + Math.random() * 0.04;
      for (let i = hits; i >= 1; i--) blasts.push([at - i * gap, gap * 0.55]);
      blasts.push([at, beat ? Math.min(1.6, beat * 1.5) : vary(1.0)]);
    } else if (pattern === 'triple') {
      const gap = beat || 0.3;
      for (let i = 0; i < 3; i++) blasts.push([at + i * gap, vary(gap * 0.6)]);
    } else if (pattern === 'long') blasts.push([at, beat ? Math.min(1.6, beat * 2) : vary(1.15)]);
    else blasts.push([at, beat ? Math.min(0.8, beat) : vary(0.55)]);
    const first = Math.max(c.currentTime + 0.005, blasts[0][0]);
    let last = first;
    for (const [t, len] of blasts) {
      const tt = Math.max(c.currentTime + 0.005, t);
      this.hornBlast(tt, ch.input, { len, cents });
      last = Math.max(last, tt + len);
    }
    this.voiceOn('horn', ch, first, last);
    this.mark('horn', first, last - first);
    ch.free(last - c.currentTime + 6);
    return first;
  },

  // ---------- the trumpet ----------
  // One trumpet note: two sawtooth waves a few cents apart through two low-pass filters in a row whose cutoff follows
  // the volume (louder is brighter). It starts a little flat (or rips up from five semitones below), its vibrato comes
  // in only after 0.3 s, and it ends quickly or with a fall. len null: until release() is called.
  // vel: how hard it is played (0 to 1). Returns { release(at, fall) }.
  trumpetNote(t, midi, dest, { len = null, vel = 0.8, rip = false, fall = false, level = 1 } = {}) {
    const c = this.ctx;
    const f = mtof(midi);
    const L = level * (0.55 + 0.45 * vel);
    const a = 0.018 + (1 - vel) * 0.018; // 18 to 36 ms
    const k = 2.5 + vel * 8.5; // how far the filter opens with the volume
    const env = c.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(L * 1.1, t + a); // a little over, then settles: the "parp"
    env.gain.setTargetAtTime(L * 0.8, t + a, 0.045);
    const lp1 = c.createBiquadFilter();
    const lp2 = c.createBiquadFilter();
    lp1.type = lp2.type = 'lowpass';
    lp1.Q.value = 0.6;
    lp2.Q.value = 0.9;
    for (const lp of [lp1, lp2]) {
      lp.frequency.setValueAtTime(f, t);
      lp.frequency.linearRampToValueAtTime(Math.min(16000, f * (1 + k * 1.1)), t + a * 1.75); // the top comes in last
      lp.frequency.setTargetAtTime(Math.min(16000, f * (1 + k * 0.8)), t + a * 1.75, 0.06);
    }
    const tone = c.createBiquadFilter();
    tone.type = 'peaking';
    tone.frequency.value = 1300;
    tone.Q.value = 1;
    tone.gain.value = 2 + 4 * vel;
    lp1.connect(lp2).connect(tone).connect(env).connect(dest);
    // vibrato: 5.5 Hz, about 11 cents, fading in after 0.3 s
    const lfo = c.createOscillator();
    lfo.frequency.value = 5.2 + Math.random() * 0.6;
    const depth = c.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.setValueAtTime(0, t + 0.3);
    depth.gain.linearRampToValueAtTime(11, t + 0.5);
    lfo.connect(depth);
    lfo.start(t);
    const oscs = [-2, 2.5].map((dc) => {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      if (rip) {
        o.detune.setValueAtTime(dc - 500, t);
        o.detune.linearRampToValueAtTime(dc, t + 0.12);
      } else {
        o.detune.setValueAtTime(dc - (20 + Math.random() * 30), t);
        o.detune.setTargetAtTime(dc, t, 0.012);
      }
      depth.connect(o.detune);
      const g = c.createGain();
      g.gain.value = 0.5;
      o.connect(g).connect(lp1);
      o.start(t);
      return { o, dc };
    });
    // breath in the attack, far below the note
    this.noise(t, env, { dur: 0.05, type: 'bandpass', f: 1800, q: 0.8, vel: 0.02 });
    let end = 0;
    const release = (at, falls = fall) => {
      if (end) return end;
      end = Math.max(at ?? c.currentTime, t + a + 0.03, c.currentTime + 0.004);
      env.gain.cancelScheduledValues(end);
      env.gain.setValueAtTime(L * 0.8, end);
      if (falls) {
        // a fall: the pitch drops seven semitones while the tone darkens and fades
        for (const { o, dc } of oscs) {
          o.detune.cancelScheduledValues(end);
          o.detune.setValueAtTime(dc, end);
          o.detune.linearRampToValueAtTime(dc - 700, end + 0.38);
        }
        for (const lp of [lp1, lp2]) {
          lp.frequency.cancelScheduledValues(end);
          lp.frequency.setTargetAtTime(f * 0.9, end, 0.12);
        }
        env.gain.setTargetAtTime(0, end + 0.06, 0.1);
      } else env.gain.setTargetAtTime(0, end, 0.02);
      const stop = end + (falls ? 0.7 : 0.25);
      for (const { o } of oscs) o.stop(stop);
      lfo.stop(stop);
      return end;
    };
    if (len != null) release(t + len);
    return { t, release };
  },
  // The trumpet pad's note: the key note or its fifth, near B flat 4. Quick taps walk a little riff instead.
  trumpetMidi(step = 0) {
    const key = this.padKey();
    let root = 60 + key(0);
    if (root > 66) root -= 12; // keeps the riff in the trumpet's sweet range (about A3 to F5)
    return root + (key(step) - key(0));
  },
  // One short trumpet note that rips up into the key note: the AI DJ's "bap" (a held Trumpet pad plays longer notes).
  trumpetStab(t, { space, bus = null, level = 1 } = {}) {
    const c = this.ctx;
    const ch = this.brassChain('trumpet', space || this.hornSpace(), bus || this.sink || this.fx, level);
    const len = 0.32;
    this.trumpetNote(t, this.trumpetMidi(0), ch.input, { len, vel: 0.95, rip: true });
    this.voiceOn('trumpet', ch, t, t + len);
    this.mark('trumpet', t, len);
    ch.free(t + len - c.currentTime + 5);
    return len;
  },
  // A brass phrase: notes [step of the scale, beat, beats long], played from t by the band's lines `band`
  // ([steps below the tune, how loud, how bright]). The last note can end in a fall. Returns its length in seconds.
  brassPhrase(t, beat, notes, { band = [[0, 1, 0.85]], dest, fall = true, rip = false, level = 1 } = {}) {
    let end = 0;
    notes.forEach(([step, at, len], i) => {
      const lastNote = i === notes.length - 1;
      for (const [under, lv, vel] of band) {
        const midi = this.trumpetMidi(step + under);
        const s = t + at * beat + (i && Math.random() < 0.5 ? (Math.random() - 0.4) * 0.012 : 0); // a player is never exactly on the grid
        const l = Math.max(0.07, len * beat * (lastNote ? 1 : 0.82)); // short, detached notes; the last one held
        this.trumpetNote(s, midi, dest, { len: l, vel: vel * (lastNote ? 1 : 0.92), fall: lastNote && fall, rip: rip && lastNote && under === 0, level: level * lv });
        end = Math.max(end, at * beat + l);
      }
    });
    return end + (fall ? 0.45 : 0.1);
  },
  // The Fanfare pad: a call of three quick notes and a held one that falls away, then silence (for a shout, or the drop).
  fanfare(t, beat, { space, bus = null, level = 1 } = {}) {
    const c = this.ctx;
    const ch = this.brassChain('trumpet', space || this.hornSpace(), bus || this.sink || this.fx, level);
    const b = Math.max(0.36, Math.min(0.6, beat || 0.46));
    const len = this.brassPhrase(t, b, CALL, { band: [[0, 1, 0.95], [-7, 0.45, 0.6]], dest: ch.input, fall: true, level: 0.6 }); // measured: level with a held note
    this.voiceOn('fanfare', ch, t, t + len);
    this.mark('fanfare', t, len);
    ch.free(t + len - c.currentTime + 5);
    return len;
  },
  // The Baraat band pad: two bars of an original march-style riff for the band (two trumpets a third apart and a low
  // line), over the dhol: the brass band that leads the groom's procession.
  baraat(t, beat, { space, bus = null, level = 1, dhol = true } = {}) {
    const c = this.ctx;
    const ch = this.brassChain('trumpet', space || this.hornSpace(), bus || this.sink || this.fx, level);
    const b = Math.max(0.42, Math.min(0.62, beat || 60 / 112));
    const len = this.brassPhrase(t, b, BARAAT, { band: BAND, dest: ch.input, fall: false, level: 0.62 }); // three lines together
    if (dhol) {
      const dh = this.up(0.9, bus || this.sink || this.fx);
      for (let i = 0; i < 16; i++) {
        const side = DHOL[i % 8];
        if (side === '.') continue;
        const low = side === 'L';
        this.tom(t + i * (b / 2), dh, low ? 92 : 430, (low ? 0.75 : 0.5) * (i % 4 === 0 ? 1 : 0.85), low ? 0.16 : 0.08);
      }
    }
    this.voiceOn('baraat', ch, t, t + len);
    this.mark('baraat', t, len);
    ch.free(t + len - c.currentTime + 5);
    return len;
  },

  // ---------- the tutari ----------
  // Maharashtra's long curved horn. It plays no tune: two long, raw blasts that slide up into the note, the first
  // stepping up to the next natural note of the horn, each falling away at the end; then silence for the shout.
  // short: one blast only (about 2.5 s), when there is little room.
  tutari(t, { space, bus = null, level = 1, short = false } = {}) {
    const c = this.ctx;
    const ch = this.brassChain('tutari', space || 'long', bus || this.sink || this.fx, level);
    const key = this.padKey();
    let h4 = 60 + key(0); // the 4th natural note of the horn: the key note near middle C
    if (h4 < 62) h4 += 12;
    if (h4 > 70) h4 -= 12;
    const f4 = mtof(h4);
    const shape = this.shaper(1.8);
    const env = c.createGain();
    env.gain.value = 0;
    env.connect(shape).connect(ch.input);
    const oscs = [['sawtooth', 0, 0.55], ['square', 3, 0.25], ['sawtooth', -4, 0.3]].map(([type, dc, v]) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f4;
      o.detune.value = dc;
      const g = c.createGain();
      g.gain.value = v;
      o.connect(g).connect(env);
      o.start(t);
      return o;
    });
    // a slow, uneven wobble of the breath
    const lfo = c.createOscillator();
    lfo.frequency.value = 4.3;
    const wob = c.createGain();
    wob.gain.value = 9;
    lfo.connect(wob);
    oscs.forEach((o) => wob.connect(o.detune));
    lfo.start(t);
    // [start, slide-in, hold on the 4th note, then the 5th note (0: none), fall]
    const blasts = short ? [[0, 0.24, 1.2, 0.6, 0.4]] : [[0, 0.24, 1.05, 0.7, 0.36], [2.85, 0.26, 1.6, 0, 0.4]];
    let end = t;
    for (const [at, slide, hold, step, fall] of blasts) {
      const s = t + at;
      const f5 = f4 * 1.25; // the horn's next natural note, a major third up
      for (const o of oscs) {
        o.frequency.setValueAtTime(f4 * 0.75, s); // from the note below (the 3rd natural note)
        o.frequency.exponentialRampToValueAtTime(f4, s + slide);
        if (step) {
          o.frequency.setValueAtTime(f4, s + slide + hold);
          o.frequency.exponentialRampToValueAtTime(f5, s + slide + hold + 0.05);
        }
        const top = s + slide + hold + step;
        o.frequency.setValueAtTime(step ? f5 : f4, top);
        o.frequency.exponentialRampToValueAtTime((step ? f5 : f4) * 0.78, top + fall);
      }
      const top = s + slide + hold + step;
      env.gain.setValueAtTime(0, s);
      env.gain.linearRampToValueAtTime(0.5, s + 0.06);
      env.gain.linearRampToValueAtTime(0.62, s + slide);
      env.gain.setValueAtTime(0.62, top);
      env.gain.linearRampToValueAtTime(0, top + fall);
      // breath, louder than a trumpet's
      this.noise(s, ch.input, { dur: slide + hold + step, type: 'bandpass', f: 1600, q: 0.7, vel: 0.035, attack: 0.05 });
      end = top + fall;
    }
    for (const o of oscs) o.stop(end + 0.1);
    lfo.stop(end + 0.1);
    this.voiceOn('tutari', ch, t, end);
    this.mark('tutari', t, end - t);
    ch.free(end - c.currentTime + 5);
    return end - t;
  },

  // ---------- held pads (horn, trumpet) ----------
  // The listener pressed a held pad: the sound starts at t and goes on until let go (padUp), at most a few seconds.
  // Returns { release() }.
  holdStart(name, t) {
    const c = this.ctx;
    const ch = this.brassChain(name === 'trumpet' ? 'trumpet' : 'horn', this.hornSpace(), this.fx);
    let note;
    if (name === 'trumpet') {
      // quick taps (within 0.6 s of the last) walk a little riff: key note, key note, fifth, octave
      const now = performance.now();
      this.trumpetRiff = now - (this.trumpetAt || 0) < 600 ? (this.trumpetRiff || 0) + 1 : 0;
      this.trumpetAt = now;
      const step = [0, 0, 4, 7][this.trumpetRiff % 4];
      note = this.trumpetNote(t, this.trumpetMidi(step), ch.input, { vel: 0.9, rip: this.trumpetRiff % 4 === 3 });
    } else note = this.hornBlast(t, ch.input, { cents: this.hornCents() });
    this.voiceOn(name, ch, t, t + 4);
    this.mark(name, t, 4);
    let done = false;
    // until: when the listener let go, in the engine's time (see Engine.pad); none: now
    const release = (until) => {
      if (done) return;
      done = true;
      clearTimeout(safety);
      const held = Math.max(c.currentTime, Number.isFinite(until) ? until : 0) - t;
      // a held trumpet note ends in a fall; a tap is a short, clean note
      const end = name === 'trumpet' ? note.release(t + Math.max(0.12, held), held > 0.55) : note.release(t + Math.max(0.14, held));
      const v = this.voices.get(name);
      if (v && v.ch === ch) {
        v.t1 = end;
        this.emit('fxcut', { name, in: Math.max(0, end - c.currentTime) }); // its pad stops lighting when it ends
      }
      ch.free(end - c.currentTime + 6);
    };
    const safety = setTimeout(release, 4000); // a pad that is never let go (the key-up was missed) still stops
    return { release };
  },
};
