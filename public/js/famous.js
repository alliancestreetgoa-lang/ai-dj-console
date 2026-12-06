// Famous songs, played through YouTube's own embedded player, one song at a time.
// Rules this file keeps to:
//   - one player only, always on screen, never covered by anything;
//   - only the player functions YouTube documents (play, pause, next, volume, jump to a time, playback speed,
//     shuffle, loop, state, time); the AI DJ's moves on a song (moves.js) use volume, jumps and speed;
//   - nothing is downloaded, recorded or analysed, and adverts and the player's own controls are left alone.
// What the AI DJ does here: picks the playlist for the DJ type, shuffles it, decides when to move on, and mixes
// from song to song. A mix fades the playing song out under the DJ's own build-up, lets the DJ's own beat carry
// the gap, and brings the next song in as that beat ends. Two YouTube songs never play at the same time.
import { api as ask } from './api.js'; // the helper server, or the page itself on a website

const PLAYING = 1;
const PAUSED = 2;
const BUFFERING = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WHY = {
  2: 'has a broken link',
  5: 'cannot be played by this browser',
  100: 'was removed or made private',
  101: 'is not allowed to play outside YouTube',
  150: 'is not allowed to play outside YouTube',
  153: 'could not be loaded by the player',
};

let api;
function loadApi() {
  api ||= new Promise((resolve, reject) => {
    if (window.YT && window.YT.Player) return resolve(window.YT);
    const fail = (msg) => {
      clearTimeout(timer);
      api = null;
      reject(new Error(msg));
    };
    const timer = setTimeout(() => fail('YouTube did not answer.'), 15000);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      resolve(window.YT);
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => fail('YouTube could not be reached. Check the internet connection.');
    document.head.append(s);
  });
  return api;
}

const videoId = (url) => {
  try {
    return new URL(url).searchParams.get('v') || '';
  } catch {
    return '';
  }
};

export class Famous {
  // mount: id of the element the player is built in. emit(type, data): 'log' | 'song' | 'next' | 'fail'.
  // bridge({ why, from, next }): starts the DJ's own beat and resolves with its timing in seconds:
  //   { in, cut, end, hold, fade(p) } (see Engine.bridge).   drop(): ends that beat, because the next song has started.
  constructor({ mount, emit, bridge, drop }) {
    this.mount = mount;
    this.emit = emit;
    this.bridge = bridge;
    this.drop = drop;
    this.player = null;
    this.active = false;
    this.listId = '';
    this.limit = 0; // seconds of each song before the DJ moves on; 0 plays every song to its end
    this.volume = 85;
    this.busy = false;
    this.waiting = false;
    this.errors = 0;
    this.run = 0;
    this.cur = null;
    this.next = null;
    this.deck = ''; // 'A' or 'B': the deck the playing song is shown on. Songs take turns.
    this.level = 1; // the playing song's volume as the DJ has set it, 0 to 1
    this.mix = null; // the mix under way: { t0, cut, end } in milliseconds of page time
    this.startLag = 900; // how long YouTube takes to start a song once it is asked for, in milliseconds (measured as the set goes on)
    this.openLag = 1500; // the same for the first song of a set, which takes longer (a new player)
    this.cutSec = 4; // how long the last mix took to bring the old song down, in seconds
    this.asked = 0;
    this.onStart = null;
    this.titles = new Map(); // song id -> { ok, title, by }
    this.snap = { state: -1, time: 0, duration: 0 };
    this.moves = null; // the AI DJ's hands on the song (moves.js), set by the app
    this.rate = 1; // the playing speed the DJ has set
    this.seekAt = 0; // when the DJ last jumped to a moment of the song, in page time
  }

  // ---------- what the AI DJ's moves use (moves.js) ----------
  // seconds of a song the DJ plays before it moves on: the DJ pace, made a little longer or shorter for each song
  lim() {
    if (this.cur && this.cur.mixOver) return this.cur.mixOver; // the mix point moved on the controller (seconds of the song played)
    return this.limit ? Math.round(this.limit * ((this.cur && this.cur.mul) || 1)) : 0;
  }
  // A song has been playing steadily for a few seconds: its time moves on, its length is known and stays the same,
  // and the page is on screen. An advert does not pass: the song's own time stands still while it plays.
  steady() {
    const c = this.cur;
    const s = this.snap;
    const now = performance.now();
    return !!(this.active && !this.waiting && !this.busy && this.player && c && !document.hidden && s.state === PLAYING && c.played >= 4 && s.duration > 60 && c.dur === s.duration && now - c.durAt > 3000 && now - c.adv < 1300);
  }
  // A move under way may go on (the same set, the page on screen, the song's time moving on).
  alive() {
    const c = this.cur;
    return !!(this.active && this.player && c && !document.hidden && this.snap.state !== 0 && (this.busy || performance.now() - c.adv < 2200));
  }
  // the song's volume as the DJ sets it, 0 to 1, times the listener's own volume
  setLevel(x) {
    this.level = Math.max(0, Math.min(1, x));
    try {
      if (this.player && this.player.setVolume) this.player.setVolume(Math.round(this.vol() * this.level));
    } catch {}
  }
  setRate(r) {
    if (r === this.rate) return;
    this.rate = r;
    try {
      if (this.player && this.player.setPlaybackRate) this.player.setPlaybackRate(r);
    } catch {}
  }
  seek(seconds) {
    this.seekAt = performance.now();
    try {
      this.player.seekTo(Math.max(0, seconds), true);
    } catch {}
  }
  time() {
    try {
      return this.player.getCurrentTime() || 0;
    } catch {
      return 0;
    }
  }
  rates() {
    try {
      return (this.player && this.player.getAvailablePlaybackRates && this.player.getAvailablePlaybackRates()) || [1];
    } catch {
      return [1];
    }
  }
  // a move that is working on the song (not a mix out of it) is called off
  calm() {
    if (this.moves && this.moves.on && !this.moves.on.exit) this.moves.cancel();
  }

  async start(listId, { limit = 0 } = {}) {
    if (this.moves) this.moves.cancel();
    const run = ++this.run;
    clearInterval(this.timer);
    Object.assign(this, { active: true, listId, limit, errors: 0, cur: null, next: null, busy: false, waiting: true, deck: '', level: 1, mix: null, asked: 0, onStart: null, opening: false, rate: 1 });
    this.snap = { state: -1, time: 0, duration: 0 };
    // The DJ opens the set: its own beat starts at once, and the first song comes in when the beat ends.
    let open = null;
    try {
      open = await this.bridge({ why: 'open' });
    } catch {}
    if (run !== this.run) return;
    if (open) {
      open.t0 = performance.now() + open.in * 1000;
      this.mix = { t0: open.t0, cut: 0, end: open.end * 1000, open: true };
    }
    const YT = await loadApi();
    if (run !== this.run) return;
    // A new player for every playlist. A player that is handed a second playlist goes on
    // listing the songs of the one before it, so the old player is removed first.
    try {
      await this.create(YT, listId);
    } catch (e) {
      if (run !== this.run) return;
      throw e;
    }
    if (run !== this.run) return;
    const p = this.player;
    let n = 0;
    for (let i = 0; i < 60 && !n; i++) {
      n = ((p.getPlaylist && p.getPlaylist()) || []).length;
      if (!n) await sleep(150);
      if (run !== this.run) return;
    }
    if (!n) return this.fail('This playlist is empty, or it cannot be played outside YouTube.');
    if (open) {
      // the first song is asked for a little before the beat ends, so that it starts as the beat ends
      const end = open.end * 1000;
      await sleep(open.t0 + end - Math.min(this.openLag, end) - performance.now());
      if (run !== this.run) return;
    }
    // shuffle it, play it in a loop, and start on a random song
    p.unMute();
    p.setVolume(this.vol());
    p.setShuffle(true);
    p.setLoop(true);
    let started = null;
    if (open) {
      this.opening = true;
      this.asked = performance.now();
      started = new Promise((r) => (this.onStart = r));
    }
    p.playVideoAt(Math.floor(Math.random() * n));
    this.waiting = false;
    this.timer = setInterval(() => this.poll(), 500);
    if (open) {
      // the beat ends the moment the first song is heard; if YouTube is slow, the beat carries on for a while and then ends
      await Promise.race([started, sleep(open.t0 + open.end * 1000 + open.hold * 1000 + 60 - performance.now())]);
      if (run !== this.run) return;
      this.onStart = null;
      this.mix = null;
      this.drop();
    }
  }

  // Take away the old player, if there is one, and leave an empty place for the new one.
  clear() {
    let el = document.getElementById(this.mount);
    this.holder ||= el && el.parentNode;
    try {
      if (this.player) this.player.destroy();
    } catch {}
    this.player = null;
    el = document.getElementById(this.mount);
    if (el) el.remove();
    el = document.createElement('div');
    el.id = this.mount;
    this.holder.append(el);
  }

  create(YT, listId) {
    return new Promise((resolve, reject) => {
      this.clear();
      const timer = setTimeout(() => reject(new Error('The YouTube player did not start.')), 15000);
      const mine = (fn) => (e) => {
        if (e.target === this.player) fn(e.data);
      };
      this.player = new YT.Player(this.mount, {
        width: '100%',
        height: '100%',
        playerVars: { listType: 'playlist', list: listId, playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: mine(() => {
            clearTimeout(timer);
            resolve();
          }),
          onStateChange: mine((state) => this.onState(state)),
          onError: mine((code) => this.onError(code)),
          onAutoplayBlocked: mine(() => this.emit('log', 'The browser stopped the automatic start. Press the play button on the YouTube player.')),
        },
      });
    });
  }

  onState(state) {
    if (!this.active || state !== PLAYING) return;
    this.errors = 0;
    if (this.asked) {
      // a song the DJ asked for has started: remember how long YouTube took, and tell the mix that is waiting for it
      const lag = performance.now() - this.asked;
      this.asked = 0;
      if (this.skipped) {
        // a song had to be skipped on the way: this start says nothing about how fast YouTube is
      } else if (this.opening) {
        if (lag < 8000) this.openLag = Math.max(500, Math.min(4000, this.openLag * 0.5 + lag * 0.5));
      } else if (lag < 5000) this.startLag = Math.max(300, Math.min(2500, this.startLag * 0.5 + lag * 0.5));
      this.opening = false;
      this.skipped = false;
      this.level = 1;
      this.setRate(1);
      if (this.onStart) this.onStart();
    }
    this.poll(); // show the new song at once
  }

  // twice a second, and whenever a song starts: see what the player is doing
  poll() {
    const p = this.player;
    if (!this.active || !p || !p.getPlayerState) return;
    const state = p.getPlayerState();
    const time = p.getCurrentTime() || 0;
    const duration = p.getDuration() || 0;
    this.snap = { state, time, duration };
    if (this.waiting) return;
    const id = videoId(p.getVideoUrl());
    if (id && (!this.cur || this.cur.id !== id) && (state === PLAYING || state === BUFFERING)) this.newSong(id);
    const c = this.cur;
    if (!c || c.id !== id || this.busy || state !== PLAYING) return;
    if (time > c.at) c.played += Math.min(0.5, time - c.at);
    // the song's time is moving on (a jump the DJ made just now counts as moving on)
    if (time > c.at || performance.now() - this.seekAt < 1500) c.adv = performance.now();
    if (c.dur !== duration) {
      c.dur = duration; // the song's length has changed (it was not known yet, or an advert is playing): wait before any move
      c.durAt = performance.now();
    }
    c.at = time;
    const left = duration - time;
    const lim = this.lim();
    // The DJ only starts a mix while this page is on screen: a mix starts the next song by itself, and YouTube
    // asks that a player is visible when that happens. Off screen, the playlist simply rolls on.
    if (!document.hidden && lim && duration >= lim + 25 && c.played >= lim && time >= Math.min(lim, duration - 30) - 5) {
      this.handover('pace'); // DJ pace: this song has had its time
    } else if (!document.hidden && duration > 45 && left > 2.5 && left <= this.cutSec + 3.5) {
      this.handover('end'); // the song is about to end: mix out of it instead of letting it stop
    } else if (duration > 30 && left < 1.2 && this.next && this.next.jump) {
      // the song that follows in the playlist cannot be played here: step over it as this one ends
      this.goNext();
    } else if (this.moves && !document.hidden) this.moves.tick(); // the DJ's own moves on the song
  }

  async info(id) {
    if (this.titles.has(id)) return this.titles.get(id);
    let d = { ok: null };
    try {
      const r = await ask('api/famous/title?v=' + encodeURIComponent(id));
      if (r.ok) d = await r.json();
    } catch {}
    if (d.ok !== null) this.titles.set(id, d);
    return d;
  }

  async newSong(id) {
    const known = this.titles.get(id); // the next song's name is usually known already
    this.calm(); // a new song has started under a move (it ended, or the YouTube player was used)
    const mul = this.moves ? this.moves.pace() : 1; // a DJ does not give every song the same time
    const c = (this.cur = { id, played: 0, at: 0, adv: 0, dur: 0, durAt: 0, mul, title: (known && known.title) || 'Loading the title…', by: (known && known.by) || '', url: 'https://www.youtube.com/watch?v=' + id });
    this.next = null;
    this.deck = this.deck === 'A' ? 'B' : 'A';
    this.level = this.asked ? 0 : 1; // a song the DJ asked for is shown as on air from the moment it is heard
    const d = await this.info(id);
    if (this.cur !== c) return;
    c.title = d.title || 'A song from this playlist';
    c.by = d.by || '';
    this.emit('song', { ...c, deck: this.deck });
    this.lookAhead(c);
  }

  // find the next song that can be played here, so its name can be shown and unplayable songs are stepped over
  async lookAhead(c) {
    const p = this.player;
    const list = p.getPlaylist() || [];
    const n = list.length;
    const at = p.getPlaylistIndex();
    if (n < 2 || at < 0) return;
    for (let k = 1; k <= Math.min(6, n - 1); k++) {
      const j = (at + k) % n;
      const d = await this.info(list[j]);
      if (this.cur !== c || !this.active) return;
      if (d.ok === false) continue;
      this.next = { index: j, jump: k > 1, title: d.title || '', by: d.by || '' };
      if (d.title) this.emit('next', this.next);
      return;
    }
  }

  goNext() {
    const p = this.player;
    const n = this.next;
    this.next = null;
    if (n) p.playVideoAt(n.index);
    else p.nextVideo();
  }

  // Mix into the next song the way a DJ would. why: 'ask' (the listener asked), 'pace' or 'end'.
  // The AI DJ chooses the way out (moves.js): bridge() resolves with { way, out, plan }, where plan is the timing of
  // its beat ({ t0 in page time; cut, end, hold in seconds; fade(p) }) and out says the song is already silent.
  async handover(why = 'ask') {
    const p = this.player;
    if (!p || this.busy || !this.active || this.waiting || !this.cur) return false;
    const run = this.run;
    const gone = () => run !== this.run;
    this.calm();
    this.busy = true;
    let done = false;
    const began = performance.now();
    try {
      let r = null;
      try {
        r = await this.bridge({ why, from: this.cur, next: this.next, left: this.snap.duration - this.snap.time });
      } catch {}
      if (gone()) return false;
      if (r?.clean) {
        // A single embedded player cannot overlap tracks or establish beat phase.
        // Use a restrained fade, without invented drums masking the loading gap.
        const startLevel = this.level;
        const duration = Math.max(150, Math.min(3000, (this.snap.duration - this.snap.time) * 1000 - 150));
        const start = performance.now();
        for (;;) {
          const x = Math.min(1, (performance.now() - start) / duration);
          this.setLevel(startLevel * (1 - x * x * (3 - 2 * x)));
          if (x >= 1) break;
          await sleep(40);
          if (gone()) return false;
        }
        p.pauseVideo();
        this.setRate(1);
        // Restore normal volume before loading: adverts/player controls stay intact.
        this.level = 1;
        p.setVolume(this.vol());
        this.goNext();
        return (done = true);
      }
      const plan = r && r.plan;
      if (!plan) {
        // the DJ's own beat could not start: a plain fade, then the next song
        for (let i = 1; i <= 8; i++) {
          this.level = 1 - i / 8;
          p.setVolume(Math.round(this.vol() * this.level));
          await sleep(140);
          if (gone()) return false;
        }
        p.pauseVideo();
        p.setVolume(this.vol());
        this.goNext();
        return (done = true);
      }
      const t0 = plan.t0 || performance.now() + plan.in * 1000; // the moment the DJ's beat is first heard
      const cut = r.out ? 0 : plan.cut * 1000;
      const end = plan.end * 1000;
      this.mix = { t0, cut, end, way: r.way };
      // 1. the playing song goes down under the DJ's build-up
      let set = -1;
      for (;;) {
        const x = performance.now() - t0;
        if (x >= cut) break;
        this.level = Math.max(0, Math.min(1, plan.fade(Math.max(0, x / cut))));
        const v = Math.round(this.vol() * this.level);
        if (v !== set) p.setVolume((set = v));
        await sleep(40);
        if (gone()) return false;
      }
      this.level = 0;
      p.setVolume(0);
      p.pauseVideo();
      this.setRate(1); // a brake or a wind-up may have changed the speed: the next song plays at its own
      this.cutSec = Math.max(3, Math.min(8, (performance.now() - began) / 1000)); // how long this way took to take the song out
      // 2. the DJ's beat plays alone. YouTube needs a moment to start a song, so the next one is asked for a little early.
      await sleep(t0 + end - Math.min(this.startLag, end - cut - 200) - performance.now());
      if (gone()) return false;
      p.setVolume(this.vol()); // the player is paused, so nothing is heard; whatever it plays next, an advert included, plays at the listener's own volume
      const started = new Promise((r) => (this.onStart = r));
      this.asked = performance.now();
      this.goNext();
      // 3. the beat ends the moment the next song starts (it holds a roll for a short while if the song is late)
      await Promise.race([started, sleep(t0 + end + plan.hold * 1000 + 60 - performance.now())]);
      this.onStart = null;
      if (gone()) return false;
      this.drop();
      return (done = true);
    } finally {
      this.mix = null;
      if (!gone()) {
        if (!done) {
          // something went wrong half-way: never leave the song silent, or at another speed
          this.level = 1;
          this.setRate(1);
          try {
            p.setVolume(this.vol());
            if (p.getPlayerState() === PAUSED) p.playVideo();
          } catch {}
        }
        setTimeout(() => {
          if (!gone()) this.busy = false;
        }, 1200);
      }
    }
  }

  onError(code) {
    if (!this.active) return;
    this.calm();
    const p = this.player;
    this.errors++;
    this.skipped = !!this.asked;
    const list = p.getPlaylist() || [];
    const at = p.getPlaylistIndex();
    const id = list[at];
    const known = id && this.titles.get(id);
    if (id) this.titles.set(id, { ...(known || {}), ok: false });
    this.emit('log', `${known && known.title ? `"${known.title}"` : 'A song'} ${WHY[code] || 'cannot be played'}. Skipping it.`);
    if (this.errors >= 6) return this.fail('Too many songs in this playlist cannot be played outside YouTube.');
    const run = this.run;
    setTimeout(() => {
      if (run !== this.run || !this.active) return;
      // step to the next song that is not already known to be unplayable
      const n = list.length;
      for (let k = 1; k < n; k++) {
        const j = (at + k) % n;
        const d = this.titles.get(list[j]);
        if (!d || d.ok !== false) return p.playVideoAt(j);
      }
      p.nextVideo();
    }, 700);
  }

  fail(message) {
    this.stop();
    this.emit('fail', message);
  }

  stop() {
    if (this.moves) this.moves.cancel(); // puts the song's volume and speed back
    this.run++;
    this.active = false;
    this.waiting = false;
    this.busy = false;
    this.cur = null;
    this.next = null;
    this.mix = null;
    this.level = 1;
    this.asked = 0;
    this.onStart = null;
    this.opening = false;
    clearInterval(this.timer);
    try {
      if (this.player && this.player.stopVideo) {
        this.player.stopVideo();
        this.player.setVolume(this.vol()); // a mix may have been turning the song down when the music was stopped
        this.player.setPlaybackRate(1);
      }
    } catch {}
  }

  // the listener's volume, times the level set on the 3D console's mixer (channel fader, crossfader, on / off)
  vol() {
    return this.volume * (this.user == null ? 1 : this.user);
  }
  setUser(x) {
    x = Math.max(0, Math.min(1, x));
    if (Math.abs(x - (this.user == null ? 1 : this.user)) < 0.005) return;
    this.user = x;
    try {
      if (this.player && this.player.setVolume && this.snap && this.snap.state === 1) this.player.setVolume(Math.round(this.vol() * this.level));
    } catch {}
  }
  setVolume(v) {
    this.volume = Math.round(Math.max(0, Math.min(1, v)) * 100);
    if (this.player && this.player.setVolume) this.player.setVolume(Math.round(this.vol() * this.level));
  }

  // what the screen shows
  view() {
    const { state, time, duration } = this.snap;
    const c = this.cur;
    const m = this.mix;
    // where in the song the DJ starts the next mix
    const lim = this.lim();
    const endAt = duration > 45 ? duration - this.cutSec - 3.5 : duration;
    const mixAt = lim && duration >= lim + 25 ? Math.min(endAt, time + Math.max(0, lim - (c ? c.played : 0))) : endAt;
    return {
      active: this.active,
      waiting: this.waiting || !c,
      opening: !!(m && m.open),
      busy: this.busy,
      playing: state === PLAYING,
      paused: state === PAUSED,
      title: c ? c.title : '',
      by: c ? c.by : '',
      url: c ? c.url : '',
      time,
      duration,
      mixAt,
      left: Math.max(0, mixAt - time),
      progress: mixAt ? Math.min(1, time / mixAt) : 0,
      next: this.next,
      deck: this.deck || 'A',
      level: this.level,
      rate: this.rate,
      mixing: !!m,
      mixP: m ? Math.max(0, Math.min(1, (performance.now() - m.t0) / m.end)) : 0,
    };
  }
}
