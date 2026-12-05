// The AI DJ's hands on a famous song.
//
// A famous song plays in YouTube's own player, and this app may not reshape or analyse its sound. What a DJ can still
// do with one deck is here: ride the volume fader, jump to another moment of the song, change its speed in YouTube's
// own steps, and play sounds of its own over it. Only the player functions YouTube documents are used (setVolume,
// seekTo, setPlaybackRate), only on a song that has been playing steadily for a few seconds (so never on an advert),
// and only while the page is on screen. Whatever happens, the song's volume and speed are put back.
//
// Two things live here:
//   moves  what the DJ does to a song while it plays: fader chops, build-up and drop, cut and drum fill, loop roll,
//          reload, beat break, and pad sounds the DJ fires itself;
//   ways   the different ways the DJ leaves a song for the next one: the DJ type's own beat break, a long blend,
//          a build-up, a quick cut, a brake stop, a wind-up, a loop roll, an echo out, a spin-back.
// The DJ does not know a famous song's tempo or where its beats fall (it may not listen to it), so every move is
// timed on the DJ's own beat, at the DJ type's tempo.
import { STYLES } from './styles.js';
import { makeBridge, MUSIC } from './engine.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => a + Math.random() * (b - a);
// one key of a table of weights, by chance
function draw(table, allow = () => true) {
  const keys = Object.keys(table).filter((k) => table[k] > 0 && allow(k));
  let x = Math.random() * keys.reduce((a, k) => a + table[k], 0);
  for (const k of keys) {
    x -= table[k];
    if (x <= 0) return k;
  }
  return keys[keys.length - 1] || '';
}

// The moves the listener can also play by hand: id, name on the button, key, and how the log names it.
export const MOVES = [
  ['chop', 'Chop', '1', 'fader chops'],
  ['build', 'Build & drop', '2', 'a build-up and drop'],
  ['cutfill', 'Cut & fill', '3', 'a cut and a drum fill'],
  ['roll', 'Loop roll', '4', 'a loop roll'],
  ['reload', 'Reload', '5', 'a reload: rewind, and the song starts again'],
  ['brk', 'Beat break', '6', "a beat break: the AI's own beat alone, then the song again"],
];
const MOVE_TEXT = Object.fromEntries(MOVES.map(([id, , , text]) => [id, text]));
const MOVE_LABEL = { chop: 'fader chops', build: 'build-up', cutfill: 'cut & fill', roll: 'loop roll', reload: 'reload', brk: 'beat break', shot: 'DJ effect' };
const PAD_TEXT = { horn: 'an air horn', siren: 'a siren', laser: 'lasers', whistle: 'a whistle', scratch: 'a scratch', boom: 'a boom', sweep: 'a sweep down', drop808: 'an 808 drop', hatroll: 'a hat roll', kickroll: 'a kick roll' };

// The ways out of a song. kind: which of the engine's recipes carries the gap (see `recipe` in engine.js).
// pre: the DJ first does something to the song itself, and the beat starts the moment the song is out.
export const WAYS = {
  classic: { kind: 'classic', short: '', text: '' }, // the DJ type's own recipe; the screen describes it
  long: { kind: 'long', short: 'long blend', text: "a long blend: the song fades for twice as long under the AI's own beat" },
  build: { kind: 'build', short: 'build-up, and the next song is the drop', text: 'a snare-roll build-up over the song, and the next song is the drop' },
  cut: { kind: 'fill', short: 'quick cut', text: 'a quick cut: one bar of drums, and the next song' },
  brake: { kind: 'solo', pre: true, short: 'brake stop', text: "a brake stop: the song slows to a halt, then the AI's own beat" },
  windup: { kind: 'fill', pre: true, short: 'wind-up', text: 'a wind-up: the song speeds up under a drum roll, a cut, and the next song' },
  rollout: { kind: 'solo', pre: true, short: 'loop roll out', text: "a loop roll: one beat of the song repeats and fades, then the AI's own beat" },
  echo: { kind: 'solo', pre: true, short: 'echo out', text: "an echo out: the song pulses away, then the AI's own beat" },
  spinback: { kind: 'solo', pre: true, short: 'spin-back', text: "a spin-back: the record is pulled back, then the AI's own beat" },
};

// What each DJ type does by itself ("Auto"). gap: seconds between two moves, on average. moves and ways: how often
// each is chosen against the others. shots: the pad sounds this kind of DJ fires. drop: the sound on top of the boom
// when a build-up lands.
const TYPE = {
  house: { gap: 24, moves: { build: 3, cutfill: 2, roll: 2, shot: 1.5, chop: 0.5, brk: 1 }, ways: { classic: 4, long: 3, echo: 2, build: 1, rollout: 1, cut: 0.5, brake: 0.5 }, shots: ['sweep', 'boom'], drop: 'sweep' },
  techno: { gap: 26, moves: { build: 3, roll: 3, cutfill: 1.5, shot: 1, chop: 0.5, brk: 1 }, ways: { long: 4, classic: 3, rollout: 2, echo: 1.5, build: 1, cut: 0.5, brake: 0.5 }, shots: ['sweep', 'boom'], drop: 'sweep' },
  hiphop: { gap: 20, moves: { shot: 3, chop: 2, cutfill: 3, build: 1.5, roll: 1, brk: 1.5 }, ways: { cut: 3, classic: 3, spinback: 2, brake: 2, echo: 2, rollout: 1, build: 0.5 }, shots: ['horn', 'scratch', 'siren', 'drop808', 'hatroll'], drop: 'drop808' },
  festival: { gap: 20, bars: 4, moves: { build: 4.5, chop: 1, shot: 2, roll: 2, cutfill: 1.5, brk: 0.5 }, ways: { classic: 4, windup: 2, cut: 2, rollout: 1, brake: 1, echo: 1, spinback: 1 }, shots: ['boom', 'laser', 'sweep', 'horn'], drop: 'laser' },
  dnb: { gap: 20, moves: { reload: 3, shot: 2.5, build: 2, cutfill: 2, chop: 0.5, roll: 1, brk: 1 }, ways: { classic: 3, spinback: 3, cut: 2, build: 1, brake: 1, echo: 1, rollout: 1 }, shots: ['siren', 'horn', 'laser', 'scratch'], drop: 'siren' },
  afro: { gap: 22, moves: { shot: 2.5, cutfill: 2.5, brk: 2.5, build: 1.5, chop: 0.5, roll: 1 }, ways: { classic: 4, long: 2, echo: 2, cut: 1, spinback: 1, brake: 1, rollout: 1 }, shots: ['whistle', 'horn', 'siren', 'boom'], drop: 'whistle' },
  bollywood: { gap: 20, moves: { cutfill: 3, shot: 3, build: 2.5, chop: 1, brk: 2, roll: 1 }, ways: { classic: 4, cut: 3, spinback: 2, brake: 1.5, echo: 1, build: 1, windup: 1 }, shots: ['horn', 'whistle', 'siren', 'boom', 'scratch'], drop: 'horn' },
  pop: { gap: 22, moves: { build: 3, cutfill: 2, chop: 1, shot: 2, roll: 1, brk: 1 }, ways: { classic: 3, cut: 2, build: 2, echo: 2, brake: 1, spinback: 1, windup: 1, rollout: 1 }, shots: ['horn', 'boom', 'sweep', 'laser', 'scratch'], drop: 'boom' },
};

// The ways of playing the listener can choose. Each is built from what one of the world's top five DJs is known for
// (see reports/Top five DJs mixing techniques.md). A playbook overrides the DJ type's own habits:
//   gap    seconds between two moves        secs  how long a song gets, in seconds (a range: every song differs),
//   bars   length of a build-up, in bars          from the DJ's measured sets where they were found
//                                           mix   [[chance, from, to], ...]: other lengths some songs get instead
//                                                 (Garrix: a quarter cut short; Alok: short bursts and long sing-alongs)
//   voice  how often the DJ voice is used (0 to 1)
export const BOOKS = {
  auto: { name: 'Auto', like: '', desc: 'the DJ type decides' },
  // Tomorrowland 2026: about 3 minutes a song (about 20 an hour), nearly all his own remixes and mashups, joined by blends
  // with the incoming bass turned down first; the low end taken out before a drop and put back on it; short microphone lines
  hits: { name: 'Hit after hit', like: 'David Guetta', desc: 'about 3 minutes a song, smooth blends, big drops, a few words on the mic', gap: 24, secs: [160, 200], bars: 2, voice: 0.25, moves: { build: 5, brk: 1.5, cutfill: 1, chop: 0.5, shot: 0.5 }, ways: { long: 3, classic: 3, build: 2, cut: 0.5 }, shots: ['boom', 'sweep'], drop: 'boom', shouts: ['Make some noise!', 'Put your hands up!', 'Everybody!'] },
  // Tomorrowland: about 2:20 a song (about 25 an hour, a quarter of them under 90 seconds), his own catalogue; drop swaps,
  // the next build-up started as the chorus ends, echo exits and an echo tail before the drop
  drops: { name: 'Big drops', like: 'Martin Garrix', desc: 'quick changes, drop swaps, echo exits, an echo tail before the drop', gap: 18, secs: [120, 180], mix: [[0.24, 60, 90]], bars: 4, voice: 0.1, echoTail: true, moves: { build: 5, cutfill: 1, chop: 0.5, shot: 1, brk: 0.5 }, ways: { build: 4, echo: 3, cut: 1, classic: 1 }, shots: ['sweep', 'boom', 'laser'], drop: 'laser' },
  // Tomorrowland 2025: 22 songs in an hour (about 2:48 each), one after another with almost nothing on top; no microphone
  journey: { name: 'Long journey', like: 'Anyma', desc: 'one song after another, almost nothing on top, slow tension', gap: 46, secs: [150, 190], bars: 4, voice: 0, moves: { build: 3, brk: 1, cutfill: 0.5 }, ways: { classic: 4, cut: 2, long: 1 } },
  // Tomorrowland 2025: 22 to 24 songs an hour (about 2:20 to 2:34 each) with 12 to 15 hooks laid on top; lights off and phone torches
  bass: { name: 'Bass party', like: 'Alok', desc: 'long sing-alongs between short bursts, a countdown into the drop, phones up', gap: 18, secs: [130, 180], mix: [[0.35, 60, 120], [0.2, 240, 330]], bars: 2, voice: 0.3, moves: { build: 3.5, shot: 2, brk: 2, chop: 0.75, cutfill: 2, roll: 0.5 }, ways: { build: 3, classic: 3, cut: 2, brake: 1, echo: 1 }, shots: ['drop808', 'boom', 'horn'], drop: 'drop808', shouts: ['Phones up!', 'Lights off, phones up!', 'Make some noise!'] },
  // Tomorrowland 2025: 34 songs in 78 minutes (about 2:08 each) and 29 layers on top, the most of the five; hard switches
  // on the drop; crowd commands built into the set ("Who is ready to jump", "1, 2, 3, jump", a countdown)
  mc: { name: 'Party MC', like: 'Dimitri Vegas & Like Mike', desc: 'crowd commands before every drop, horns, quick switches', gap: 16, secs: [115, 155], mix: [[0.2, 55, 75]], bars: 2, voice: 0.9, moves: { build: 5, shot: 3, chop: 1, cutfill: 2, brk: 1, roll: 0.5 }, ways: { build: 3, cut: 3, windup: 2, spinback: 1, brake: 1 }, shots: ['horn', 'siren', 'laser', 'boom', 'whistle'], drop: 'horn', shouts: ['Who is ready to jump?', 'One, two, three, jump!', 'Jump!', 'Hands up!', 'Make some noise!'] },
};

// Fader chops: one bar in sixteen steps. x: the song is heard. Every pattern ends in silence, so the song slams back in.
// How often a trick may come back in one hour (the research: reload once a set, loop roll twice, a sound three times).
const LIMIT = { reload: 1, roll: 2, sample: 3 };
const CHOPS = ['xx..xx..xx..xx..', 'xx.xx.xx.xx.x...', 'xxx...xx..x.x...', 'x.x.xx..x.x.xx..'];

// What the DJ voice says.
const SAY = {
  count: ['Three', 'Two', 'One'],
  hype: ['Make some noise!', 'Hands up!', 'Everybody!', 'Here we go!', "Let's go!"],
  reload: ['Rewind!', 'Once more!', 'Pull up!'],
};
const VOICES = ['Daniel', 'Alex', 'Reed', 'Rishi', 'Samantha', 'Karen', 'Moira', 'Tessa'];
const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Kathy|Ralph|Fred|Grandma|Grandpa|Eddy|Flo|Rocko|Sandy|Shelley)\b/;

export class Moves {
  // fam: the famous-song player. engine: the sound engine. emit(type, data): 'move' | 'way' | 'log'.
  // style(): the DJ type that is on.
  // typePace(): the DJ pace of the type that is on, in seconds a song.
  constructor({ fam, engine, emit, style, typePace }) {
    this.fam = fam;
    this.typePace = typePace || (() => 150);
    this.engine = engine;
    this.emit = emit;
    this.style = style;
    this.book = 'auto'; // 'off', 'auto' or the id of a playbook
    this.voice = true;
    this.on = null; // what is under way: { kind, text, t0, t1, exit, beat, bus }
    this.token = 0;
    this.nextAt = 0; // page time of the next move the DJ does by itself
    this.last = '';
    this.lastWay = '';
    this.lastShot = '';
    this.used = []; // what the DJ used in the last hour: { k, at } (k: 'reload', 'roll' or 'sample:<name>')
    this.song = null; // notes on the song on air: { c, n, reloaded, jumped }
    this.seed = (Date.now() % 90000) + 5000;
    try {
      if (window.speechSynthesis) window.speechSynthesis.getVoices();
    } catch {}
  }

  // How often something was used in the last hour. The research behind this: top DJs ration their tricks, since
  // every trick wears out with repetition. A reload at most once a set, a loop roll twice, any one sound three times.
  count(k) {
    const now = performance.now();
    this.used = this.used.filter((u) => now - u.at < 3600e3);
    return this.used.filter((u) => u.k === k).length;
  }
  note(k) {
    this.used.push({ k, at: performance.now() });
  }
  // A recognisable sound (horn, siren, laser...) at most three times an hour. The generic boom is not counted, nor the
  // riser, which belongs to the build-up itself.
  fresh(name) {
    return name === 'boom' || this.count('sample:' + name) < LIMIT.sample;
  }
  // Takes a sound for a move if it is still fresh, and says whether it may be played.
  sample(name) {
    if (!name || !this.fresh(name)) return false;
    if (name !== 'boom') this.note('sample:' + name);
    return true;
  }

  // The habits in force: the DJ type's own, with a playbook's on top.
  rules() {
    const T = TYPE[this.style()] || TYPE.house;
    const B = BOOKS[this.book] && this.book !== 'auto' ? BOOKS[this.book] : null;
    return {
      gap: B ? B.gap : T.gap,
      bars: B ? B.bars : T.bars || 2,
      voice: B ? B.voice : 0.25,
      moves: B ? B.moves : T.moves,
      ways: B ? B.ways : T.ways,
      shots: (B && B.shots) || T.shots,
      drop: (B && B.drop) || T.drop,
      shouts: (B && B.shouts) || SAY.hype,
      echoTail: !!(B && B.echoTail),
    };
  }

  // How long this song gets, as a share of the DJ type's pace: a DJ does not give every song the same time.
  // A style has its own time per song (from the DJ's measured sets); Auto plays the type's pace, give or take a fifth.
  // A share, so that the listener's "Quick hits" still shortens it and "Whole songs" still plays every song in full.
  pace() {
    if (this.book === 'off') return 1;
    const B = this.book !== 'auto' && BOOKS[this.book];
    if (B && B.secs) {
      let [lo, hi] = B.secs;
      let r = Math.random();
      for (const [chance, a, b] of B.mix || []) {
        if ((r -= chance) < 0) {
          [lo, hi] = [a, b];
          break;
        }
      }
      return Math.round((between(lo, hi) / Math.max(30, this.typePace())) * 100) / 100;
    }
    return Math.round(between(0.8, 1.2) * 100) / 100;
  }

  set(book) {
    this.book = BOOKS[book] || book === 'off' ? book : 'auto';
    if (this.book === 'off') this.cancel();
    this.nextAt = performance.now() + 4000;
  }

  // ---------- the DJ decides by itself (called twice a second while a song plays) ----------
  tick() {
    const f = this.fam;
    const c = f.cur;
    if (!c) return;
    const now = performance.now();
    if (!this.song || this.song.c !== c) {
      this.song = { c, n: 0, reloaded: false, jumped: false };
      this.nextAt = now + between(8000, 13000);
    }
    if (this.book === 'off' || this.on || now < this.nextAt || !f.steady()) return;
    const v = f.view();
    const room = Math.min(v.mixAt, v.duration - 9) - v.time; // seconds before the DJ starts to leave this song
    if (room < 14) return;
    const R = this.rules();
    const kind = draw(R.moves, (k) => {
      if (k === this.last) return false;
      if (k === 'reload') return v.time >= 10 && v.time <= 40 && !this.song.reloaded && this.count('reload') < LIMIT.reload;
      if (k === 'brk') return v.time >= 20 && room >= 22;
      if (k === 'build') return room >= 12 + R.bars * 2.5;
      if (k === 'roll') return room >= 18 && this.count('roll') < LIMIT.roll;
      if (k === 'shot') return R.shots.some((x) => this.fresh(x));
      return true;
    });
    if (kind) this.do(kind, true);
  }

  // ---------- one move ----------
  // by: true when the DJ chose it itself, false when the listener pressed a button.
  async do(kind, by = false) {
    const f = this.fam;
    if (this.on || f.busy) return this.refuse(by, 'The DJ is in the middle of something. Try again in a moment.');
    if (!f.steady()) return this.refuse(by, 'A move needs a song that has been playing for a few seconds.');
    if (!this[kind] || !(await this.engine.wake())) return false;
    if (this.on || f.busy || !f.steady()) return false;
    const R = this.rules();
    const style = this.style();
    const token = ++this.token;
    const h = this.hands(token, style);
    const m = (this.on = { kind, text: MOVE_TEXT[kind] || kind, label: MOVE_LABEL[kind] || kind, t0: performance.now(), t1: 0, exit: false, beat: false, bus: h.bus, by });
    if (this.song) this.song.n++;
    this.last = kind;
    try {
      await this[kind](h, m, R);
    } catch (e) {
      console.error('[moves]', e);
    }
    if (token !== this.token) return false; // called off: cancel() has already put everything back
    this.on = null;
    if (m.beat) this.engine.cancelBridge();
    f.setRate(1);
    f.setLevel(1);
    if (h.ok()) setTimeout(() => this.engine.hush(h.bus), 2500);
    else this.engine.hush(h.bus); // stopped half-way (the page was hidden, or the song changed)
    this.nextAt = performance.now() + this.rules().gap * 1000 * between(0.7, 1.3);
    return true;
  }
  refuse(by, why) {
    if (!by) this.emit('log', why);
    return false;
  }
  // tell the screen what the move is, once its length is known (in beats)
  show(h, m, beats, extra = '') {
    m.t0 = h.p0;
    m.t1 = h.p0 + beats * h.beat * 1000;
    if (extra) m.text = extra;
    this.emit('move', { kind: m.kind, text: m.text, by: m.by, song: this.fam.cur });
  }

  // The DJ's clock for one move. A beat is the DJ type's own beat (counted at half speed when that is very fast).
  //   t0, at(b): the sound engine's time of beat b.    p0, page(b): the moment the listener hears beat b, in page time.
  hands(token, style, bpm = 0) {
    const e = this.engine;
    const ac = e.ctx;
    const f = this.fam;
    const range = (STYLES[style] || STYLES.house).bpm;
    let beat = 60 / (bpm || (range[0] + range[1]) / 2);
    while (beat < 0.42) beat *= 2;
    const lag = ac.outputLatency || ac.baseLatency || 0;
    const t0 = ac.currentTime + 0.12;
    const p0 = performance.now() + (0.12 + lag) * 1000;
    const bus = e.bus();
    const ok = () => token === this.token && f.alive();
    const until = async (b) => {
      await sleep(p0 + b * beat * 1000 - performance.now());
      return ok();
    };
    return {
      style,
      beat,
      sd: beat / 4,
      t0,
      p0,
      bus,
      ok,
      until,
      at: (b) => t0 + b * beat,
      page: (b) => p0 + b * beat * 1000,
      drum: (MUSIC[style] || MUSIC.house).fill || 'snare',
      // a pad sound on beat b
      shot: (name, b) => e.shot(name, style, t0 + b * beat, beat / 4, bus),
      // the song's volume moves evenly from `from` to `to` between two beats
      ramp: async (from, to, b0, b1) => {
        if (!(await until(b0))) return false;
        const a = p0 + b0 * beat * 1000;
        const len = Math.max(1, (b1 - b0) * beat * 1000);
        let sent = -1;
        for (;;) {
          if (!ok()) return false;
          const x = (performance.now() - a) / len;
          if (x >= 1) break;
          const v = Math.round((from + (to - from) * x) * 50) / 50;
          if (v !== sent) f.setLevel((sent = v));
          await sleep(40);
        }
        if (!ok()) return false;
        f.setLevel(to);
        return true;
      },
    };
  }

  // 1. Fader chops. The volume fader is cut in and out for a bar, and the song slams back in on the one with a boom.
  async chop(h, m) {
    const f = this.fam;
    const pat = pick(CHOPS);
    this.show(h, m, 4);
    h.shot('boom', 4);
    if (h.style === 'hiphop' || h.style === 'dnb') h.shot('scratch', 2);
    let was = '';
    for (let i = 0; i < pat.length; i++) {
      if (pat[i] === was) continue;
      if (!(await h.until(i / 4))) return;
      f.setLevel((was = pat[i]) === 'x' ? 1 : 0);
    }
    if (!(await h.until(4))) return;
    f.setLevel(1);
  }

  // 2. Build-up and drop. A riser and a drum roll come in over the song while the song is eased down; a breath of
  // silence; and the song lands back at full volume with a boom. Early in a long song, the DJ may use the silence to
  // jump ahead, so that the drop lands on a later part of the song.
  async build(h, m, R) {
    const f = this.fam;
    const v = f.view();
    const beats = (R.bars || 2) * 4;
    const jump = !m.by || !this.song || this.song.jumped || v.time > 40 || v.duration < 170 ? 0 : Math.random() < 0.45 ? Math.max(v.time + 30, v.duration * between(0.27, 0.33)) : 0;
    const gap = jump ? 1 : 0.5;
    const tail = R.echoTail ? 2 : 0; // beats of echo before the breath (Martin Garrix): the song pulses away, quieter each time
    this.show(h, m, beats, jump ? 'a build-up, and the drop lands on a later part of the song' : tail ? 'a build-up with an echo tail, and the drop' : '');
    this.engine.build(h.t0, beats * 4, h.sd, h.drum, gap * 4, h.bus);
    h.shot('boom', beats);
    if (R.drop && R.drop !== 'boom' && this.sample(R.drop)) h.shot(R.drop, beats); // the build-up has its own boom
    if (beats >= 8 && Math.random() < R.voice) SAY.count.forEach((word, i) => this.say(word, h.page(beats - 3 + i), h));
    else if (Math.random() < R.voice * 0.5) this.say(pick(R.shouts), h.page(beats - 2), h); // a shout into the drop
    if (!(await h.ramp(1, 0.55, 0, beats - gap - tail))) return;
    if (tail) {
      const pulses = [0.55, 0, 0.35, 0, 0.2, 0, 0.1, 0];
      for (let i = 0; i < pulses.length; i++) {
        if (!(await h.until(beats - gap - tail + (i * tail) / pulses.length))) return;
        f.setLevel(pulses[i]);
      }
      if (!(await h.until(beats - gap))) return;
    }
    f.setLevel(0);
    if (jump) {
      f.seek(jump);
      this.song.jumped = true;
    }
    if (!(await h.until(beats))) return;
    f.setLevel(1);
  }

  // 3. Cut and drum fill. The song is cut for half a bar while the DJ type's own drum plays a fill, and comes back
  // on the one.
  async cutfill(h, m) {
    const f = this.fam;
    const beats = h.beat < 0.5 ? 4 : 2;
    this.show(h, m, beats);
    this.engine.drums(h.t0, beats * 4, h.sd, h.drum, h.bus);
    h.shot('boom', beats);
    if (!(await h.until(0))) return;
    f.setLevel(0);
    if (!(await h.until(beats))) return;
    f.setLevel(1);
  }

  // 4. Loop roll. One beat of the song is played four times, then half of it four times (when half a beat is long
  // enough for the player), under a riser; the song then runs on from where it was.
  async roll(h, m) {
    const f = this.fam;
    this.note('roll');
    const halves = h.beat / 2 >= 0.28;
    this.show(h, m, 6);
    this.engine.lift(h.t0, 6 * h.beat, h.bus);
    h.shot('boom', 6);
    if (!(await h.until(0))) return;
    const a = f.time();
    const turns = halves ? [1, 2, 3, 4, 4.5, 5, 5.5] : [1, 2, 3, 4, 5];
    for (const b of turns) {
      if (!(await h.until(b))) return;
      f.seek(a);
    }
    await h.until(6);
  }

  // 5. Reload. Early in a song: the sound of the record being pulled back, and the song starts again from the top.
  async reload(h, m, R) {
    const f = this.fam;
    const beats = Math.ceil(1.05 / h.beat);
    this.show(h, m, beats);
    h.shot('rewind', 0);
    h.shot('boom', beats);
    if ((R.drop === 'horn' || R.shots.includes('horn')) && this.sample('horn')) h.shot('horn', beats);
    if (Math.random() < R.voice) this.say(pick(SAY.reload), h.page(0), h);
    m.spin = true;
    if (!(await h.ramp(1, 0, 0, 0.4))) return;
    await sleep(h.page(beats) - 110 - performance.now()); // the jump takes the player about a tenth of a second
    if (!h.ok()) return;
    f.seek(0);
    m.spin = false;
    if (this.song) this.song.reloaded = true;
    this.note('reload');
    if (!(await h.until(beats))) return;
    f.setLevel(1);
  }

  // 6. Beat break. The song is cut, the AI's own beat plays alone in the DJ type's groove, a fill, and the song is back.
  async brk(h, m) {
    const f = this.fam;
    const track = makeBridge(h.style, this.seed++, false, 'solo');
    const plan = await this.engine.bridge(track, 0, h.t0 + 0.05);
    if (!h.ok()) return this.engine.cancelBridge();
    m.beat = true;
    m.t0 = performance.now() + plan.in * 1000;
    m.t1 = m.t0 + plan.end * 1000;
    this.emit('move', { kind: m.kind, text: m.text, by: m.by, song: f.cur });
    await sleep(m.t0 - performance.now());
    if (!h.ok()) return;
    f.setLevel(0);
    await sleep(m.t1 - performance.now());
    m.beat = false;
    if (!h.ok()) return;
    f.setLevel(1);
  }

  // 7. A pad sound the DJ fires itself over the song.
  async shot(h, m, R) {
    const fresh = R.shots.filter((x) => this.fresh(x)); // any one sound at most three times an hour (the boom always)
    const names = fresh.filter((x) => x !== this.lastShot).length ? fresh.filter((x) => x !== this.lastShot) : fresh.length ? fresh : R.shots;
    const name = pick(names);
    this.lastShot = name;
    this.sample(name);
    this.show(h, m, 3, PAD_TEXT[name] || name);
    h.shot(name, 0);
    if (Math.random() < R.voice * (name === 'horn' || name === 'siren' ? 1 : 0.5)) this.say(pick(R.shouts), h.page(name === 'horn' ? 3 : 1), h);
    await h.until(3);
  }

  // ---------- the DJ voice ----------
  say(text, when, h) {
    const S = window.speechSynthesis;
    if (!this.voice || !S || !window.SpeechSynthesisUtterance) return;
    const token = this.token;
    setTimeout(() => {
      if (token !== this.token || (h && !h.ok())) return;
      try {
        const local = S.getVoices().filter((v) => v.localService && /^en\b/i.test(v.lang));
        const voice = VOICES.map((n) => local.find((v) => v.name === n || v.name.startsWith(n + ' '))).find(Boolean) || local.find((v) => !NOVELTY.test(v.name));
        if (!voice) return; // no voice on this computer that speaks without sending the words away
        const u = new SpeechSynthesisUtterance(text);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = 1.2;
        u.pitch = 0.8;
        u.volume = Math.min(1, this.fam.volume / 85);
        S.speak(u);
        this.said = { text, at: performance.now() };
      } catch {}
    }, when - 130 - performance.now());
  }

  // ---------- leaving the song ----------
  // Called by the mix in famous.js. The DJ picks a way out, does what that way does to the song, and starts its own
  // beat. Resolves with { way, plan, out }: plan is the beat's timing ({ t0, cut, end, hold, fade }; t0 in page time,
  // the rest in seconds), out says that the song is already silent. Resolves with null if it had to be called off.
  async exit({ why, from, next, left = 99 }) {
    const f = this.fam;
    const style = this.style();
    if (!(await this.engine.wake())) throw new Error('The sound engine could not start.');
    const rates = f.rates();
    const R = this.rules();
    let way = 'classic';
    let track = null;
    for (let i = 0; i < 6; i++) {
      way =
        this.book === 'off'
          ? 'classic'
          : draw(R.ways, (k) => (k !== this.lastWay || Object.keys(R.ways).length < 2) && (k !== 'brake' || rates.includes(0.5)) && (k !== 'windup' || rates.includes(1.5))) || 'classic';
      if (i === 5) way = left < 5 ? 'cut' : 'classic';
      track = makeBridge(style, this.seed++, false, WAYS[way].kind);
      // how long the way needs before the old song is out; a song that is about to end leaves little time
      let beat = 60 / track.bpm;
      while (beat < 0.42) beat *= 2;
      const lead = WAYS[way].pre ? this.lead(way, beat) * beat : (track.bridge.cut * 240) / track.bpm;
      if (why !== 'end' || lead <= left - 1.5 || i === 5) break;
    }
    this.lastWay = way;
    const W = WAYS[way];
    this.emit('way', { way, why, from, next, track, text: W.text, short: W.short });
    if (!W.pre) {
      const plan = await this.engine.bridge(track);
      return { way, out: false, plan: { ...plan, t0: performance.now() + plan.in * 1000 } };
    }
    // The DJ works on the song itself first, and its own beat starts the moment the song is out.
    const token = ++this.token;
    const h = this.hands(token, style, track.bpm);
    const n = this.lead(way, h.beat);
    const m = (this.on = { kind: way, text: W.text, label: W.short, t0: h.p0, t1: h.page(n), exit: true, beat: false, bus: h.bus, spin: way === 'spinback' });
    const hands = this[way + 'Out'](h, n, R).catch((e) => console.error('[moves]', e));
    await sleep(h.page(n) - 320 - performance.now());
    if (!h.ok()) return this.dropOut(token, h);
    const plan = await this.engine.bridge(track, 64, h.at(n));
    const t0 = performance.now() + plan.in * 1000;
    m.beat = true;
    await hands;
    await sleep(t0 - performance.now());
    if (!h.ok()) return this.dropOut(token, h);
    f.setLevel(0);
    this.on = null;
    this.token++; // this way's hands are done: nothing of them touches the song any more (the mix takes it from here)
    setTimeout(() => this.engine.hush(h.bus), 2500);
    return { way, out: true, plan: { ...plan, t0 } };
  }
  dropOut(token, h) {
    if (token === this.token) this.cancel();
    else this.engine.hush(h.bus);
    return null;
  }
  // beats from the start of a way's work on the song until the song is out
  lead(way, beat) {
    if (way === 'windup') return 8;
    if (way === 'rollout' || way === 'echo') return 4;
    return Math.max(2, Math.ceil(0.95 / beat)); // brake, spin-back: about a second
  }

  // Brake stop: the song slows down in the player's own steps and fades, as when a record is stopped by hand.
  async brakeOut(h, n) {
    const f = this.fam;
    this.engine.powerDown(h.t0, n * h.beat, 4, h.bus); // the same loudness as the pads (measured)
    h.ramp(1, 0, n * 0.1, n * 0.95);
    for (const [b, r] of [[0, 0.75], [n * 0.33, 0.5], [n * 0.66, 0.25]]) {
      if (!(await h.until(b))) return;
      f.setRate(r);
    }
    await h.until(n);
  }
  // Wind-up: two bars of drum roll and riser while the song speeds up in the player's own steps.
  async windupOut(h, n, R) {
    const f = this.fam;
    this.engine.build(h.t0, n * 4, h.sd, h.drum, 0, h.bus);
    h.shot('boom', n);
    if (Math.random() < R.voice) SAY.count.forEach((word, i) => this.say(word, h.page(n - 3 + i), h));
    h.ramp(1, 0.7, 0, n);
    const top = f.rates().includes(2) ? 2 : 1.5;
    for (const [b, r] of [[n * 0.25, 1.25], [n * 0.5, 1.5], [n * 0.75, top]]) {
      if (!(await h.until(b))) return;
      f.setRate(r);
    }
    await h.until(n);
  }
  // Loop roll out: one beat of the song repeats, quieter each time, under a riser.
  async rolloutOut(h, n) {
    const f = this.fam;
    this.engine.lift(h.t0, n * h.beat, h.bus);
    h.shot('boom', n);
    if (!(await h.until(0))) return;
    const a = f.time();
    for (let k = 1; k < n; k++) {
      if (!(await h.until(k))) return;
      f.seek(a);
      f.setLevel(1 - k * 0.22);
    }
    await h.until(n);
  }
  // Echo out: the song pulses away, each pulse quieter, under a falling sweep.
  async echoOut(h, n) {
    const f = this.fam;
    this.engine.fall(h.t0, n * h.beat, h.bus);
    const levels = [1, 0, 0.7, 0, 0.45, 0, 0.25, 0];
    for (let i = 0; i < levels.length; i++) {
      if (!(await h.until((i * n) / levels.length))) return;
      f.setLevel(levels[i]);
    }
    await h.until(n);
  }
  // Spin-back: the sound of the record being pulled back, and the song is gone.
  async spinbackOut(h, n) {
    h.shot('rewind', 0);
    await h.ramp(1, 0, 0, 0.5);
    await h.until(n);
  }

  // Call off whatever is under way, and put the song's volume and speed back.
  cancel() {
    this.token++;
    const m = this.on;
    this.on = null;
    if (!m) return;
    this.engine.hush(m.bus);
    if (m.beat) this.engine.cancelBridge();
    try {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    } catch {}
    this.fam.setRate(1);
    this.fam.setLevel(1);
    this.nextAt = performance.now() + 6000;
  }

  // what the screen shows: null, or { kind, text, exit, spin, p (0 to 1) }
  view() {
    const m = this.on;
    if (!m) return null;
    const now = performance.now();
    return { kind: m.kind, text: m.text, label: m.label, exit: m.exit, spin: !!m.spin, p: m.t1 > m.t0 ? Math.max(0, Math.min(1, (now - m.t0) / (m.t1 - m.t0))) : 0 };
  }
}
