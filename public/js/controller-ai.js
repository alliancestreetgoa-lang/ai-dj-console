// The AI set (famous songs in YouTube's own player, or music the AI makes live) as the controller's decks see it.
// YouTube lets a page change only a song's volume, speed and position. Everything a deck does to a famous song is
// built from those three (hot cues, loops, beat jumps, the cue point, tempo, the mix point), plus the AI DJ's own
// sounds: pads, DJ moves, live instruments and its voice.
const NOTE = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class AISet {
  constructor({ engine, app, fam, moves, ui, STYLES, notify }) {
    Object.assign(this, { engine, app, fam, moves, ui, STYLES, notify });
    this.hot = {}; // song id -> hot cue times (8 pads x 4 pages)
    this.cuePoint = {}; // song id -> the CUE button's point
    this.loop = null; // { id, in, out, on }
  }
  $(q) {
    return document.querySelector(q);
  }
  get famous() {
    return this.app.source === 'famous';
  }
  playing() {
    return !!(this.engine.playing || this.fam.active);
  }
  // the famous song on air, once it plays
  song() {
    const f = this.fam;
    return this.famous && f.active && !f.waiting && f.cur ? f.cur : null;
  }
  bpm() {
    const m = /(\d+(\.\d+)?)\s*BPM/.exec((this.$('#pill-bpm') || {}).textContent || '');
    if (m) return +m[1];
    const s = this.STYLES[this.app.style || 'house'] || {};
    return Array.isArray(s.bpm) ? (s.bpm[0] + s.bpm[1]) / 2 : 124;
  }
  beat() {
    return 60 / this.bpm();
  }
  time() {
    return this.fam.time();
  }
  // a control that needs a famous song on air: say what to do otherwise
  need(what) {
    if (this.song()) return true;
    this.notify(!this.playing() ? 'Press PLAY to start the AI set first.' : this.famous ? 'Wait for the song to start.' : `${what} works on famous songs and on your own files. This music is made live by the AI, so the AI DJ plays a move instead.`);
    return false;
  }
  seek(t) {
    const d = this.fam.snap && this.fam.snap.duration;
    this.fam.seek(Math.max(0, d ? Math.min(d - 1, t) : t));
  }

  play() {
    this.$('#btn-play').click();
  }
  mixNow() {
    const b = this.$('#btn-skip');
    if (b && !b.disabled) {
      b.click();
      this.notify('Mixing into the next song now.');
    } else this.notify('Press PLAY to start the AI set first.');
  }
  // CUE: the first press on a song saves the point, later presses jump back to it
  cue() {
    if (!this.playing()) return this.play();
    const c = this.song();
    if (!c) return this.move('reload');
    const p = this.cuePoint[c.id];
    if (p == null) {
      this.cuePoint[c.id] = this.time();
      this.notify(`Cue point saved at ${NOTE(this.time())}. Press CUE again to jump back to it.`);
    } else {
      this.seek(p);
      this.notify(`Back to the cue point at ${NOTE(p)}.`);
    }
  }
  jump(beats) {
    if (!this.song()) return this.need('Beat jump') || this.move(beats < 0 ? 'reload' : 'cutfill');
    this.seek(this.time() + beats * this.beat());
    this.notify(`Jumped ${beats > 0 ? 'forward' : 'back'} ${Math.abs(beats)} beats.`);
  }
  // loops: IN marks the start, OUT the end and starts looping, RELOOP / EXIT leaves or re-enters the loop
  loopIn() {
    const c = this.song();
    if (!c) return this.need('A loop') || this.move('roll');
    this.loop = { id: c.id, in: this.time(), out: null, on: false };
    this.notify(`Loop IN at ${NOTE(this.loop.in)}. Press OUT to start the loop.`);
  }
  loopOut() {
    const c = this.song();
    if (!c) return this.need('A loop') || this.move('roll');
    if (!this.loop || this.loop.id !== c.id) this.loop = { id: c.id, in: this.time() - 4 * this.beat(), out: null, on: false };
    let out = this.time();
    if (out <= this.loop.in + 0.25) out = this.loop.in + 4 * this.beat();
    Object.assign(this.loop, { out, on: true });
    this.seek(this.loop.in);
    this.notify(`Looping ${this.beats()} beats. RELOOP / EXIT leaves the loop; CUE / LOOP CALL halves or doubles it.`);
  }
  reloop() {
    const c = this.song();
    if (!c) return this.need('A loop') || this.move('reload');
    const L = this.loop;
    if (L && L.id === c.id && L.on) {
      L.on = false;
      return this.notify('Loop off: the song plays on.');
    }
    if (L && L.id === c.id && L.out) {
      L.on = true;
      this.seek(L.in);
      return this.notify(`Reloop: ${this.beats()} beats.`);
    }
    this.loop = { id: c.id, in: this.time(), out: this.time() + 4 * this.beat(), on: true };
    this.notify('4-beat loop. Press RELOOP / EXIT again to leave it.');
  }
  looping() {
    const c = this.song();
    return !!(c && this.loop && this.loop.on && this.loop.id === c.id);
  }
  beats() {
    return +((this.loop.out - this.loop.in) / this.beat()).toFixed(2);
  }
  // CUE / LOOP CALL: in a loop, halve or double it; otherwise go to the previous / next saved cue
  call(dir) {
    if (this.looping()) {
      const L = this.loop;
      L.out = L.in + Math.max(0.25 * this.beat(), Math.min(32 * this.beat(), (L.out - L.in) * (dir > 0 ? 2 : 0.5)));
      return this.notify(`Loop: ${this.beats()} beats.`);
    }
    const c = this.song();
    if (!c) return this.need('Cue call') || this.move(dir < 0 ? 'reload' : 'chop');
    const t = this.time();
    const list = [...(this.hot[c.id] || []), this.cuePoint[c.id]].filter((x) => x != null).sort((a, b) => a - b);
    const target = dir < 0 ? [...list].reverse().find((x) => x < t - 1.5) : list.find((x) => x > t + 0.5);
    if (target == null) return this.jump(dir * 16);
    this.seek(target);
    this.notify(`Cue at ${NOTE(target)}.`);
  }
  tick() {
    const L = this.loop;
    if (!L || !L.on) return;
    const c = this.song();
    if (!c || c.id !== L.id) return void (this.loop = null);
    if (performance.now() - (this.fam.seekAt || 0) < 250) return; // the player still reports the old time just after a jump
    if (this.time() >= L.out - 0.03) this.seek(L.in);
  }
  // hot cues: an empty pad saves the moment, a saved pad jumps to it (SHIFT + pad clears it)
  hotCue(i, page) {
    const c = this.song();
    if (!c) return this.need('Hot cues') || this.move(['chop', 'build', 'cutfill', 'roll', 'reload', 'brk', 'chop', 'roll'][i]);
    const list = (this.hot[c.id] = this.hot[c.id] || []);
    const k = page * 8 + i;
    if (list[k] == null) {
      list[k] = this.time();
      this.notify(`Hot cue ${k + 1} saved at ${NOTE(list[k])}.`);
    } else {
      this.seek(list[k]);
      this.notify(`Hot cue ${k + 1}: ${NOTE(list[k])}.`);
    }
  }
  clearHot(i, page) {
    const c = this.song();
    if (c && this.hot[c.id]) delete this.hot[c.id][page * 8 + i];
    this.notify(`Hot cue ${page * 8 + i + 1} cleared.`);
  }
  hotAt(i, page) {
    const c = this.song();
    const v = c && this.hot[c.id] ? this.hot[c.id][page * 8 + i] : null;
    return v == null ? null : NOTE(v);
  }
  move(id) {
    this.ui.djMove(id);
  }
  // the deck's tempo fader: the AI's beat follows it, the famous song too, in the speeds YouTube offers
  tempo(v, range) {
    this.engine.userSet('tempo', 0.5 + (v - 0.5) * (range / 8));
    if (!this.song()) return;
    const want = 1 + (v - 0.5) * 2 * (range / 100);
    const rates = this.fam.rates();
    const r = rates.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a), 1);
    this.fam.setRate(r);
    if (Math.abs(r - want) > 0.004) this.notify(`Tempo: YouTube plays this song at ${Math.round(r * 100)}% (the nearest speed it offers to ${(want * 100).toFixed(1)}%).`);
  }
  sync() {
    this.engine.userSet('tempo', 0.5);
    if (this.song()) this.fam.setRate(1);
    this.notify('SYNC: back to the song\'s own tempo; the AI DJ\'s beat follows the song.');
  }
  // PITCH colour FX on an AI channel: bends the famous song's speed (pitch and tempo together, like a record)
  bend(v) {
    if (!this.song()) return;
    const want = 1 + (v - 0.5) * 0.5;
    const rates = this.fam.rates();
    this.fam.setRate(rates.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a), 1));
  }
  // the jog wheel: a scratch sound while it is touched, and the song moves by how far it was turned
  scratch(on) {
    on ? this.ui.padDown('scratch') : this.ui.padUp('scratch');
  }
  nudge(seconds) {
    if (!this.song() || Math.abs(seconds) < 0.05) return;
    this.seek(this.time() + seconds);
    this.notify(`Jog: ${seconds > 0 ? 'forward' : 'back'} ${Math.abs(seconds).toFixed(1)} s.`);
  }
  reverse(down) {
    down ? this.ui.padDown('rewind') : this.ui.padUp('rewind');
  }
  // the mix point: when the AI DJ starts mixing into the next song (16 beats earlier or later)
  mixPoint(dir) {
    const c = this.song();
    if (!c) return this.need('The mix point');
    const v = this.fam.view();
    const t = this.time();
    const dur = this.fam.snap.duration || 0;
    const at = Math.max(t + 8, Math.min(dur - 26, v.mixAt + dir * 16 * this.beat())); // the player mixes by itself in the last 25 s
    c.mixOver = Math.max(1, c.played + (at - t));
    this.notify(`Mix point: the AI DJ mixes into the next song at ${NOTE(at)} (in ${NOTE(at - t)}). LINK mixes now.`);
  }
  // ACTIVE PART on the AI set: DRUMS and INST are the AI's live drum machine and lead synth, VOCAL is the AI DJ's voice
  part(id) {
    if (id === 'vocal') {
      this.ui.toggleVoice();
      return this.notify(`VOCAL: the AI DJ's voice is ${this.ui.voice() ? 'on' : 'off'}.`);
    }
    if (!this.engine.hy.on) this.$('#hy-on') && this.$('#hy-on').click();
    this.ui.hyPart(id === 'drums' ? 'drums' : 'lead');
    const p = this.engine.hy.parts[id === 'drums' ? 'drums' : 'lead'];
    this.notify(`${id === 'drums' ? 'DRUMS: the AI drum machine' : 'INST: the AI lead synth'} is ${p && p.on ? 'playing' : 'off'}.`);
  }
  partOn(id) {
    if (id === 'vocal') return !!this.ui.voice();
    const p = this.engine.hy.on && this.engine.hy.parts[id === 'drums' ? 'drums' : 'lead'];
    return !!(p && p.on);
  }
  // KEY on the AI set: the live instruments, which play in the song's key
  key() {
    const b = this.$('#hy-on');
    if (b) b.click();
    this.notify(this.engine.hy.on ? 'KEY: the AI live instruments are on and play in the key of the music.' : 'KEY: the AI live instruments are off.');
  }
  // PART ISO on an AI channel: the AI's live instruments in or out of the mix
  iso() {
    this.isoOff = !this.isoOff;
    this.engine.userSet('live', this.isoOff ? 0 : 0.5);
    this.notify(`PART ISO: the AI live instruments are ${this.isoOff ? 'out of' : 'back in'} the mix.`);
  }
}
