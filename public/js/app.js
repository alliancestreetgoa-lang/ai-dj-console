import { TREND_PADS } from './trending-pads.js';
import { api } from './api.js';
import { STYLES, STYLE_ORDER, ATMOS, ATMOS_ORDER, GOA } from './styles.js';
import { FAMOUS } from './famous-lists.js';
import { Engine, makeTrack, makeAudioTrack, makeBridge, analyze, detectKey, mixRange, MUSIC, TRANS, NOTES, HYBRID, HYBRID_ORDER } from './engine.js';
import { Famous } from './famous.js';
import { Moves, MOVES, BOOKS } from './moves.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// small settings kept in this browser
const store = (k, v) => {
  try {
    if (v === undefined) return localStorage.getItem('dj.' + k);
    localStorage.setItem('dj.' + k, v);
  } catch {}
  return null;
};

// The four kinds of music the DJ can play.
const SOURCES = [
  ['famous', 'Famous songs', 'The hits everyone knows, from YouTube, mixed by the AI DJ.'],
  ['ai', 'AI-generated music', 'Made live on this computer and truly beat-mixed.'],
  ['free', 'Free songs to mix', 'Free-licence songs, downloaded and beat-mixed.'],
  ['mine', 'My own songs', 'Song files you already have, beat-mixed.'],
];
const SOURCE_NAME = Object.fromEntries(SOURCES.map(([id, name]) => [id, name]));
// "DJ pace" for famous songs: seconds each song plays, following how long each DJ type keeps a track
const PACE = { house: 180, techno: 180, afro: 150, festival: 120, dnb: 120, hiphop: 90, bollywood: 90, pop: 90, trance: 210, psytrance: 240, dubstep: 90, hardstyle: 120, lounge: 240, retro: 120, open: 90 };
const paceText = (s) => (s === 210 ? '3½ minutes' : s === 150 ? '2½ minutes' : s % 60 === 0 ? `${s / 60} minutes` : `${s} seconds`);
// How the AI DJ joins two famous songs, for each DJ type: the full words for the log, and a few words for the banner.
const JOIN = {
  house: ['a long fade under hi-hats and a riser, two bars of house beat, and a fill into the next song', 'long fade, house beat, fill'],
  techno: ['hats and a riser over the song, a late fade, two bars of rumbling kick, and a fill into the next song', 'late fade, techno beat, fill'],
  hiphop: ['a scratch over the last beats, a cut, a bar of drums with another scratch, and the next song drops on the one', 'scratch, cut, drums, drop'],
  festival: ['a four-bar build-up of snare roll and riser while the song falls away, and the next song is the drop', 'build-up into the drop'],
  dnb: ['hats and a riser, a cut, two bars of fast breakbeat, and a fill into the next song', 'riser, cut, breakbeat, fill'],
  afro: ['shakers and congas come up as the song fades, then two bars of full percussion and a conga fill into the next song', 'percussion blend, conga fill'],
  bollywood: ['the dhol comes in over the song, a cut, two bars of dhol groove, and a dhol roll into the next song', 'dhol in, cut, dhol roll'],
  pop: ['a riser and hats over the last bar, a cut, two bars of beat, and a snare fill into the next song', 'riser, cut, beat, fill'],
  trance: ['a snare-roll build-up and a riser over the fading song, then two bars of trance beat with the rolling bass into the next song', 'build-up, trance beat'],
  psytrance: ['hats and the rolling psy bass come in under the song, a late fade, two bars of kick and bass, and a fill into the next song', 'rolling bass in, late fade, fill'],
  dubstep: ['a two-bar build-up while the song falls away, two bars of half-time drop with wobble bass, and the next song', 'build-up, wobble drop'],
  hardstyle: ['a build-up while the song falls away, two bars of distorted kicks and reverse bass, and the next song', 'build-up, hard kicks'],
  lounge: ['shakers and soft percussion come in as the song slowly fades, then two bars of gentle groove with electric piano into the next song', 'slow fade, soft groove'],
  retro: ['hats and a riser over the last bar, a cut, two bars of disco beat, and a fill into the next song', 'riser, cut, disco beat, fill'],
  open: ['a scratch over the last beats, a cut, a bar of drums in a new genre with another scratch, and the next song drops on the one', 'scratch, cut, drums, drop'],
};
// While famous songs play, the AI DJ's own sound is turned down to this share, to sit level with YouTube's songs
// (YouTube plays every song at about the same, moderate loudness).
const YT_LEVEL = 0.5;
// the sampler pads: one-shot sounds the listener can fire, and that light up when the AI DJ uses them
// Three rows of six, and the brass. The letter is the key that plays the pad: the three letter rows of the keyboard,
// left to right, and the rest of the bottom row for the brass (as DJ software puts its sampler on the bottom row).
const PAD_ROWS = [
  ['Horns & FX', [['horn', 'Air horn', 'Q'], ['siren', 'Siren', 'W'], ['laser', 'Laser', 'E'], ['whistle', 'Whistle', 'R'], ['scratch', 'Scratch', 'T'], ['rewind', 'Rewind', 'Y']]],
  ['Build & drop', [['riser', 'Riser', 'A'], ['sweep', 'Sweep down', 'S'], ['fill', 'Drum fill', 'D'], ['kickroll', 'Kick roll', 'F'], ['hatroll', 'Hat roll', 'G'], ['boom', 'Boom', 'H']]],
  ['Heavy', [['drop808', '808 drop', 'Z'], ['braam', 'Deep horn', 'X'], ['wobble', 'Wobble bass', 'C'], ['hardkick', 'Hard kicks', 'V'], ['logdrum', 'Log drum', 'B'], ['phonk', 'Phonk bell', 'N']]],
  ['Brass', [['trumpet', 'Trumpet', 'M'], ['fanfare', 'Fanfare', ','], ['baraat', 'Baraat band', '.'], ['tutari', 'Tutari', '/']]],
];
PAD_ROWS.push(['New club sounds', TREND_PADS]);
const PADS = PAD_ROWS.flatMap((row) => row[1]);
// the physical key of a pad's letter (the key, not the character, so it works whatever the keyboard language)
const keyCode = (k) => ({ ',': 'Comma', '.': 'Period', '/': 'Slash', '[': 'BracketLeft', ']': 'BracketRight', '\\': 'Backslash', '-': 'Minus', '=': 'Equal', '`': 'Backquote' })[k] || 'Key' + k;
// pads that sound while held: a tap is a short blast, a hold a long one, quick taps a salute (see horns.js)
const HELD = ['horn', 'trumpet'];
// the four knobs of the mixer: what they show for music the AI mixes itself, and for famous songs
const KNOBS = { 'A-low': ['LOW A', 'VOL A'], 'A-hp': ['FILTER A', 'AI BEAT'], 'B-hp': ['FILTER B', 'AI FX'], 'B-low': ['LOW B', 'VOL B'] };

// famous songs are new: make them the starting choice once
if (store('v') !== '2') {
  store('v', '2');
  store('source', 'famous');
}

const engine = new Engine();
const app = {
  source: SOURCE_NAME[store('source')] ? store('source') : 'famous',
  pace: ['dj', 'full', 'quick'].includes(store('pace')) ? store('pace') : 'dj',
  style: null,
  atmos: 'club',
  queue: [],
  history: [],
  ai: false,
  useAi: store('useAi') !== '0',
  planning: false,
  seed: (Date.now() % 100000) + 1,
  planFor: '',
  musicFolder: '~/ai-dj-console/music',
  famFails: 0,
};
document.body.dataset.source = app.source;
const fam = new Famous({ mount: 'yt-player', emit: onFamous, bridge: famBridge, drop: () => engine.dropBridge() });
// the horn's echo follows the famous song's volume: a short slap while it plays at full volume, long repeats when the
// AI DJ has turned it down or cut it (see hornSpace in horns.js)
engine.songLevel = () => (app.source === 'famous' && fam.active && fam.cur ? fam.level : null);
// The AI DJ's hands on a famous song while it plays, and its ways from one song to the next (moves.js)
const moves = new Moves({ fam, engine, emit: onMoves, style: () => app.style || 'house', typePace: () => PACE[app.style || 'house'] || 150 });
fam.moves = moves;
moves.set(store('book') || 'auto');
moves.voice = store('voice') !== '0';
window.__dj = { engine, app, fam, moves }; // for testing

const playing = () => engine.playing || fam.active;
const isSongs = () => app.source === 'free' || app.source === 'mine';
const other = (n) => (n === 'A' ? 'B' : 'A');
const tempo = (t) => (t.loose ? 'free tempo' : t.bpm + ' BPM');
const paceSeconds = () => (app.pace === 'full' ? 0 : app.pace === 'quick' ? 75 : PACE[app.style] || 150);

// ---------- AI planner ----------
async function checkAi() {
  try {
    const s = await (await api('api/status')).json();
    app.ai = s.ai;
    if (s.web && !app.web) {
      app.web = true; // the copy on a website: no helper server, so no Claude planner and no music folder
      if (app.source === 'mine') renderOpts();
    }
    app.model = s.model;
    if (s.musicFolder && s.musicFolder !== app.musicFolder) {
      app.musicFolder = s.musicFolder;
      if (app.source === 'mine') renderOpts();
    }
  } catch {
    app.ai = false;
  }
  const pill = $('#pill-ai');
  if (app.ai) {
    $('#ai-toggle-wrap').hidden = false;
    $('#ai-toggle').checked = app.useAi;
    pill.textContent = app.useAi ? `Planner: Claude (${app.model})` : 'Planner: built-in';
    pill.classList.toggle('on', app.useAi);
  } else pill.textContent = app.web ? 'Planner: built-in' : 'Planner: built-in (no API key)';
}
$('#ai-toggle').addEventListener('change', (e) => {
  app.useAi = e.target.checked;
  store('useAi', app.useAi ? '1' : '0');
  checkAi();
});

async function planSet() {
  if (!app.ai || !app.useAi || app.planning || app.source !== 'ai') return;
  const tag = app.style + '/' + app.atmos;
  app.planning = true;
  log('Asking Claude to plan the next tracks…', true);
  try {
    const r = await api('api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ style: app.style, atmos: app.atmos, count: 8 }) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Planner error');
    if (tag !== app.style + '/' + app.atmos || !data.plan) return; // the listener changed type while we waited
    const p = data.plan;
    app.queue = p.tracks.map((t) => ({ title: String(t.title).slice(0, 40), bpm: t.bpm, key: NOTES.indexOf(t.key), scale: t.scale, energy: t.energy, note: String(t.note).slice(0, 200) }));
    app.planFor = tag;
    $('#set-name').textContent = '· ' + p.setName;
    log(p.intro, true);
  } catch (e) {
    log(e.message + ' Using the built-in planner.');
  } finally {
    app.planning = false;
  }
}

// ---------- real songs to beat-mix: free songs from the internet, or the listener's own files ----------
const songs = { tag: '', list: [], page: 0, ready: [], loading: 0, runs: 0, fails: 0, rejected: 0, empties: 0, last: '', told: false }; // loading: the number of the load under way, or 0
const mine = { picked: [], n: 0 }; // song files added on this page; they are kept until the page is closed
let decodeCtx;
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const songName = (fileName) => {
  const name = fileName.replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ').replace(/^\d{1,3}[\s.)-]+/, '').trim() || fileName;
  const parts = name.split(' - ');
  return parts.length === 2 ? { title: parts[1].slice(0, 70), creator: parts[0].slice(0, 60) } : { title: name.slice(0, 70), creator: 'Your file' };
};

async function folderSongs(style) {
  try {
    const r = await api('api/mine?style=' + style);
    if (r.ok) return (await r.json()).songs;
  } catch {}
  return [];
}
async function mySongList(style) {
  const list = shuffle([...mine.picked, ...(await folderSongs(style))]);
  // the song that was lined up last goes to the end of the new round, so no song plays twice in a row
  const at = list.findIndex((x) => x.id === songs.last);
  if (list.length > 1 && at >= 0) list.push(...list.splice(at, 1));
  return list;
}

function addFiles(files) {
  let added = 0;
  let left = 0;
  for (const f of files) {
    const song = /^audio\//.test(f.type) || /\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(f.name);
    const big = f.size > (/\.(wav|flac)$/i.test(f.name) ? 150e6 : 40e6);
    if (!song || big || f.size < 50000) {
      left++;
      continue;
    }
    mine.picked.push({ id: 'pick-' + ++mine.n, ...songName(f.name), file: f });
    added++;
  }
  log(`Added ${added} ${added === 1 ? 'song' : 'songs'} of yours.` + (left ? ` ${left} ${left === 1 ? 'file was' : 'files were'} left out (not a song file, or too large).` : ''));
  songs.told = false;
  renderOpts();
  if (app.source === 'mine' && engine.playing) {
    songs.list = [];
    fillSongs();
  }
}

async function fillSongs() {
  if (!isSongs() || !app.style || !engine.playing) return;
  const src = app.source;
  const style = app.style;
  const tag = src + '/' + style;
  const S = STYLES[style];
  // A new DJ type or kind of music: forget what was lined up for the old one. A song still being
  // fetched for the old one is dropped when it arrives, and does not hold up the new choice.
  if (songs.tag !== tag) Object.assign(songs, { tag, list: [], page: 0, ready: [], loading: 0, fails: 0, rejected: 0, empties: 0, told: false });
  if (songs.loading || songs.ready.length >= 1) return;
  const run = (songs.loading = ++songs.runs);
  const chosen = () => app.source === src && app.style === style && engine.playing;
  const same = () => songs.loading === run && chosen(); // still the load that counts, for the choice still on screen
  let again = false;
  try {
    if (!songs.list.length) {
      if (src === 'mine') {
        const list = await mySongList(style);
        if (!same()) return;
        songs.list = list;
        if (!songs.list.length) {
          if (!songs.told) log(`You have no songs for ${S.name} yet. Add some under "Choose the music". AI-generated tracks play until then.`);
          songs.told = true;
          return;
        }
      } else {
        log(`Searching the free music library for ${S.name} songs…`);
        const r = await api(`api/free?style=${style}&page=${songs.page}`);
        const d = await r.json();
        if (!same()) return;
        if (!r.ok) throw new Error(d.error || 'The free music search failed.');
        songs.page = d.page + 1;
        songs.list = d.tracks.sort((x, y) => y.known - x.known); // songs already known to suit this DJ type come first
        if (!songs.list.length) {
          again = ++songs.empties < 4;
          if (!again) log(`No more free ${S.name} songs were found for now. AI-generated tracks fill in.`);
          return;
        }
        songs.empties = 0;
      }
    }
    const m = songs.list.shift();
    let data;
    if (m.file) {
      log(`Reading your song "${m.title}"…`);
      data = await m.file.arrayBuffer();
    } else {
      log(src === 'mine' ? `Reading your song "${m.title}"…` : `Downloading "${m.title}" by ${m.creator}…`);
      const r = await api((src === 'mine' ? 'api/mine/audio?id=' : 'api/audio?id=') + encodeURIComponent(m.id));
      if (!r.ok) throw new Error(`Could not ${src === 'mine' ? 'read' : 'download'} "${m.title}".`);
      data = await r.arrayBuffer();
    }
    if (!same()) return;
    decodeCtx ||= new OfflineAudioContext(2, 2, 44100);
    let buffer;
    try {
      buffer = await decodeCtx.decodeAudioData(data);
    } catch {
      throw new Error(`"${m.title}" is not a sound file this browser can play.`);
    }
    if (buffer.duration < 45) throw new Error(`"${m.title}" is too short to mix (under 45 seconds).`);
    const an = analyze(buffer, mixRange(style));
    if (src === 'free' && an.raw) api(`api/free/note?id=${encodeURIComponent(m.id)}&raw=${an.raw}&steady=${an.steady ? 1 : 0}`).catch(() => {});
    if (!same()) return;
    if (src === 'free' && (!an.inRange || !an.steady)) {
      // the fix for songs that do not match the DJ type: measure first, and leave out what does not fit
      log(`Left out "${m.title}": ${an.steady ? `its tempo (${an.bpm} BPM) does not suit ${S.name}` : 'it has no steady beat to mix'}.`);
      again = ++songs.rejected < 10;
      if (!again) {
        songs.rejected = 0;
        log('Still looking for a song that fits. AI-generated tracks fill in until one is found.');
      }
      return;
    }
    songs.rejected = 0;
    songs.fails = 0;
    songs.last = m.id;
    const track = makeAudioTrack(style, app.atmos, { ...m, kind: src }, buffer, an);
    // the song's key, found in the background; the live instruments and the pitched pads use it once it is known
    detectKey(buffer)
      .then((k) => {
        if (!k) return;
        Object.assign(track, { root: k.root, scale: k.scale, prog: [0], keyFound: true, keyName: `${NOTES[k.root]} ${k.scale}` });
        log(`Key found in "${m.title}": ${track.keyName}.`);
      })
      .catch(() => {});
    const how = an.steady ? `Tempo found: ${an.bpm} BPM.` : 'No steady beat was found, so it will be switched in without beat-matching.';
    log(src === 'mine' ? `Ready: your song "${m.title}". ${how}` : `Ready: "${m.title}" by ${m.creator}. ${how} Licence ${m.license}.`);
    const lined = engine.tr ? engine.pending : engine.next; // the track lined up to follow, once any mix under way has finished
    if (lined && !lined.audio) {
      // a generated track was holding the place; use the real song instead
      const live = engine.tr ? engine.tr.to.track : engine.cur.track; // what will be playing by then
      if (live.audio && live.style === track.style) engine.setNext(track);
      else engine.switchTo(track);
    } else songs.ready.push(track);
  } catch (e) {
    if (!same()) return; // a load that no longer counts fails quietly
    again = ++songs.fails < 4;
    log(e.message + (again ? ' Trying another song.' : ' Playing AI-generated tracks for now.'));
    if (!again) songs.fails = 0;
  } finally {
    if (songs.loading === run) {
      songs.loading = 0;
      if (again && chosen()) fillSongs();
    }
  }
}

function nextTrack(prev) {
  if (isSongs()) {
    const t = songs.tag === app.source + '/' + app.style ? songs.ready.shift() : null;
    setTimeout(fillSongs, 50);
    if (t) {
      // a generated track is only a stand-in when real songs are wanted: leave it for the real song at the next bar
      if (prev && !prev.audio) setTimeout(() => engine.playing && engine.next === t && !engine.tr && engine.skip(false), 0);
      return t;
    }
  }
  if (prev && prev.audio) prev = null;
  const tag = app.style + '/' + app.atmos;
  const hint = app.planFor === tag && app.queue.length ? app.queue.shift() : {};
  if (app.planFor === tag && app.queue.length < 2) planSet();
  return makeTrack(app.style, app.atmos, app.seed++, hint, prev);
}

// ---------- famous songs (YouTube) ----------
const lists = {}; // DJ type -> its playlists
async function famousLists(style) {
  if (!lists[style]) {
    let r;
    try {
      r = await api('api/famous?style=' + style);
    } catch {
      throw new Error('The playlists could not be loaded.');
    }
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'The playlists could not be loaded.');
    lists[style] = d.lists;
  }
  return lists[style];
}
function ownList() {
  try {
    const o = JSON.parse(store('own') || 'null');
    return o && /^[A-Za-z0-9_-]{12,64}$/.test(o.id) ? { id: o.id, name: 'My playlist: ' + String(o.title || '').slice(0, 40), title: String(o.title || 'My playlist'), by: String(o.by || ''), kind: 'own' } : null;
  } catch {
    return null;
  }
}
const withOwn = (all) => (ownList() ? [...all, ownList()] : all);
const chosenList = (style, all) => withOwn(all).find((l) => l.id === store('list.' + style)) || all[0];

const ytBox = $('#yt-box');
let ytPlace = '';
// Keep the player exactly over its place in the console; when that place is not fully on screen, dock it in the corner.
function placeYt() {
  if (ytBox.hidden) return;
  const r = $('#yt-slot').getBoundingClientRect();
  const top = $('.top').getBoundingClientRect().bottom;
  const fits = r.width >= 240 && r.height >= 200 && r.top >= top + 6 && r.bottom <= innerHeight - 6 && r.left >= 0 && r.right <= innerWidth;
  const place = fits ? [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round).join(',') : 'dock';
  if (place === ytPlace) return;
  ytPlace = place;
  ytBox.classList.toggle('dock', !fits);
  const [x, y, w, h] = place.split(',');
  ytBox.style.cssText = fits ? `left:${x}px;top:${y}px;width:${w}px;height:${h}px` : dockAt();
}
// The docked video can be dragged anywhere by its grip (so it never has to cover the controller); the place is remembered.
function dockAt() {
  const p = store('ytDock');
  if (!p) return '';
  const [x, y] = String(p).split(',').map(Number);
  const w = ytBox.offsetWidth || 356, h = ytBox.offsetHeight || 200;
  return `left:${Math.max(0, Math.min(innerWidth - w, x))}px;top:${Math.max(24, Math.min(innerHeight - h, y))}px;right:auto;bottom:auto`;
}
{
  const grip = $('#yt-grip');
  let drag = null;
  grip.addEventListener('pointerdown', (e) => {
    if (!ytBox.classList.contains('dock')) return;
    const r = ytBox.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    try {
      grip.setPointerCapture(e.pointerId);
    } catch {}
    e.preventDefault();
  });
  grip.addEventListener('pointermove', (e) => {
    if (!drag) return;
    store('ytDock', `${Math.round(e.clientX - drag.dx)},${Math.round(e.clientY - drag.dy)}`);
    ytBox.style.cssText = dockAt();
  });
  const end = () => (drag = null);
  grip.addEventListener('pointerup', end);
  grip.addEventListener('pointercancel', end);
  addEventListener('resize', () => ytBox.classList.contains('dock') && (ytBox.style.cssText = dockAt()));
}
function ytShow(on) {
  ytBox.hidden = !on;
  ytPlace = '';
  if (on) placeYt();
}

// The AI DJ's own beat between two famous songs, in the style of the DJ type. Called by the mix in famous.js.
async function famBridge({ why, from, next, left }) {
  const style = app.style;
  if (why === 'open') {
    // the start of a set: the AI DJ's own beat plays while YouTube loads, and the first song comes in when it ends
    const intro = makeBridge(style, app.seed++, true);
    const plan = await engine.bridge(intro);
    log(`The AI DJ opens the set with its own beat (${intro.variant}, ${intro.bpm} BPM). The first song comes in when the beat ends.`);
    return plan;
  }
  // the AI DJ chooses one of its ways out of the song; onMoves('way') writes it in the log
  return moves.exit({ why, from, next, left });
}

// What the AI DJ does to a famous song while it plays, and how it leaves it (moves.js).
function onMoves(type, d) {
  if (type === 'log') log(d);
  if (type === 'move') {
    const title = d.song && d.song.title && !d.song.title.startsWith('Loading') ? ` on "${d.song.title}"` : '';
    log(d.by ? `AI DJ move${title}: ${d.text}.` : `Your move: ${d.text}.`);
  }
  if (type === 'way') {
    app.way = d;
    const style = app.style || 'house';
    const lead = d.why === 'pace' ? 'Time to move on. ' : d.why === 'end' ? 'This song is ending. ' : '';
    const how = d.way === 'classic' ? JOIN[style][0] : d.text;
    const jam = d.track.sections.find((x) => x.n === 'jam');
    log(`${lead}Mixing out of "${d.from.title}"${d.next && d.next.title ? ` into "${d.next.title}"` : ''}: ${how}. AI beat: ${d.track.variant}, ${d.track.bpm} BPM${jam ? `, with a ${jam.bars}-bar jam of the live instruments` : ''}.`);
  }
}
// How long a song plays at DJ pace: the chosen style's own time, or the DJ type's pace (each song a little different).
function djPaceText(style) {
  const B = moves.book !== 'auto' && moves.book !== 'off' && BOOKS[moves.book];
  const mmss = (x) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;
  if (!B || !B.secs) return `about ${paceText(PACE[style])} a song`;
  const all = [B.secs, ...(B.mix || []).map((m) => m.slice(1))];
  return `${mmss(Math.min(...all.map((x) => x[0])))} to ${mmss(Math.max(...all.map((x) => x[1])))} min a song, like ${B.like}`;
}
// A DJ move asked for by the listener (a button, or the keys 1 to 6).
function djMove(id) {
  if (app.source !== 'famous') {
    // other music cannot be cut up the same way: the move plays as the nearest DJ sound over it instead
    const pad = { chop: 'scratch', build: 'riser', cutfill: 'fill', roll: 'kickroll', reload: 'rewind', brk: 'sweep' }[id];
    if (!pad || !engine.playing) return log('Start the music first: the DJ moves work on the song that is playing.');
    padDown(pad);
    setTimeout(() => padUp(pad), 80);
    return log(`Your move on this music: ${pad === 'kickroll' ? 'a kick roll' : pad === 'fill' ? 'a drum fill' : 'a ' + pad} (the full DJ moves need famous songs).`);
  }
  if (!fam.active || fam.waiting || !fam.cur) return log('Choose a DJ type first: the DJ moves work on the song that is playing.');
  moves.do(id, false);
}

let famToken = 0;
async function playFamous(restart) {
  const token = ++famToken;
  const style = app.style;
  engine.wake(); // the click that led here lets the sound engine start, so the AI DJ's beat is ready for the first mix
  engine.setTrim(YT_LEVEL);
  if (engine.playing) {
    engine.stopRecord();
    engine.stop(true);
  }
  if (!fam.active) setText('#banner-t', 'Finding the playlist on YouTube…');
  try {
    const list = chosenList(style, await famousLists(style));
    if (token !== famToken || app.source !== 'famous') return;
    if (!list) throw new Error(`No playlist for ${STYLES[style].name} is available right now.`);
    if (fam.active && !restart && fam.listId === list.id) return;
    app.history = [];
    renderSet();
    $('#nextup').textContent = '';
    $('#set-name').textContent = '· ' + list.name;
    log(`${STYLES[style].name}: playing "${list.name}" from YouTube, shuffled. The AI DJ mixes from song to song.`);
    engine.cancelBridge();
    ytShow(true);
    await fam.start(list.id, { limit: paceSeconds() });
  } catch (e) {
    if (token !== famToken) return;
    famousFailed(e.message, true);
  } finally {
    setButtons();
  }
}

// A playlist could not be played: try another one for this DJ type, then fall back to AI-generated music.
function famousFailed(message, noRetry) {
  const all = lists[app.style] || [];
  const other = all[(all.findIndex((l) => l.id === fam.listId) + 1) % (all.length || 1)];
  fam.stop();
  if (!noRetry && ++app.famFails <= 2 && other && other.id !== fam.listId) {
    log(`${message} Trying another playlist: "${other.name}".`);
    store('list.' + app.style, other.id);
    renderOpts();
    return playFamous(true);
  }
  log(`${message} Playing AI-generated music instead.`);
  app.famFails = 0;
  setSource('ai', true);
  startEngine();
}

function onFamous(type, d) {
  if (type === 'log') log(d);
  if (type === 'song') {
    app.famFails = 0;
    app.way = null;
    app.history.push({ yt: true, title: d.title, by: d.by, url: d.url });
    renderSet();
    $('#nextup').textContent = '';
    log(`Now playing on deck ${d.deck}: "${d.title}"${d.by ? ' · ' + d.by : ''}.`);
    const said = moves.announce(d, app.history[app.history.length - 2]);
    if (said) log(`DJ voice: "${said}"`);
  }
  if (type === 'next' && d.title) $('#nextup').innerHTML = `Next up: <b>${esc(d.title)}</b>${d.by ? ' · ' + esc(d.by) : ''}`;
  if (type === 'fail') {
    engine.cancelBridge();
    famousFailed(d);
  }
}

// ---------- choosing a DJ type / atmosphere / kind of music ----------
function theme(S) {
  document.documentElement.style.setProperty('--c1', S.color);
  document.documentElement.style.setProperty('--c2', S.color2);
}

async function startEngine() {
  app.history = [];
  app.queue = [];
  app.planFor = '';
  $('#set-name').textContent = '';
  await engine.start(makeTrack(app.style, app.atmos, app.seed++), nextTrack);
  if (isSongs()) log(`Playing a generated warm-up track while ${app.source === 'mine' ? 'your first song is read' : 'the first free song downloads'}.`);
  planSet();
  setButtons();
}

async function choose(styleId, atmosId) {
  const newStyle = styleId !== app.style;
  const changed = newStyle || atmosId !== app.atmos;
  app.style = styleId;
  app.atmos = atmosId;
  const S = STYLES[styleId];
  theme(S);
  document.querySelectorAll('.card').forEach((c) => c.classList.toggle('sel', c.dataset.id === styleId));
  document.querySelectorAll('#quick .chip').forEach((c) => c.classList.toggle('sel', c.dataset.id === styleId));
  document.querySelectorAll('#atmos .chip').forEach((c) => c.classList.toggle('sel', c.dataset.id === atmosId));
  renderProfile(S);
  if (newStyle) renderOpts();
  if (app.source === 'famous') return playFamous(newStyle);
  if (!engine.playing) await startEngine();
  else if (changed) {
    app.queue = [];
    app.planFor = '';
    $('#set-name').textContent = '';
    log(`Switching to ${S.name} · ${ATMOS[atmosId].name}.`);
    engine.switchTo(makeTrack(styleId, atmosId, app.seed++));
    fillSongs();
    planSet();
  }
}

// The four knobs and the two decks show different things for famous songs and for music the AI mixes itself.
function knobNames() {
  const yt = app.source === 'famous';
  for (const k in KNOBS) {
    const kn = document.querySelector(`[data-k="${k}"]`);
    kn.querySelector('small').textContent = KNOBS[k][yt ? 1 : 0];
    kn.querySelector('i').style.setProperty('--v', 0);
  }
}
function emptyDecks() {
  for (const n of ['A', 'B']) {
    $('#deck-' + n).classList.remove('on', 'live');
    $('#dt-' + n).textContent = 'Empty';
    $('#dm-' + n).innerHTML = '';
    $('#pg-' + n).innerHTML = '';
    $('#pg-' + n).dataset.k = '';
    $('#lv-' + n).style.width = '0%';
    lastSecKey[n] = '';
  }
  $('#xf').style.left = '50%';
  setBeat(-1);
}
// the four beat lights, and the step that is lit on the beat grids
let litStep = -1;
function setBeat(step) {
  if (step === litStep) return;
  litStep = step;
  const beat = step < 0 ? -1 : Math.floor(step / 4);
  $('#beats').querySelectorAll('i').forEach((x, i) => x.classList.toggle('on', i === beat));
  document.querySelectorAll('#pf-grid .grid16 i, .card.sel .grid16 i').forEach((x) => x.classList.toggle('ph', +x.dataset.s === step));
}
// Bring the console on screen. The page above it can change height while the playlists load, so look again shortly after.
// Brings the console on screen. If the window is too short to show it from its heading down to the last row of pads,
// the decks go to the top instead, so that the decks and all the pads are seen together (a laptop screen).
// On a phone neither fits, and the console's heading stays at the top as before.
function showConsole() {
  if (document.body.classList.contains('c3d')) {
    const go3 = () => $('#stage3d').scrollIntoView({ behavior: 'smooth', block: innerHeight > 760 ? 'center' : 'end' });
    go3();
    setTimeout(go3, 900);
    return;
  }
  const target = () => {
    const c = $('#console').getBoundingClientRect();
    const d = $('#console .decks').getBoundingClientRect();
    const p = $('#pads').getBoundingClientRect();
    const room = innerHeight - 64 - 8;
    return p.bottom - c.top <= room || p.bottom - d.top > room ? $('#console') : $('#console .decks');
  };
  const go = () => target().scrollIntoView({ behavior: 'smooth', block: 'start' });
  go();
  setTimeout(() => {
    const top = target().getBoundingClientRect().top;
    if (top > 90 && top < innerHeight) go();
  }, 900);
}

function setSource(id, quiet) {
  if (id === app.source || !SOURCE_NAME[id]) return;
  const was = app.source;
  const on = playing();
  app.source = id;
  store('source', id);
  document.body.dataset.source = id;
  document.querySelectorAll('#source .chip').forEach((c) => c.classList.toggle('sel', c.dataset.id === id));
  $('#atmos-note').textContent = id === 'famous' ? '· not used for famous songs' : '';
  if (id === 'famous' || was === 'famous') {
    knobNames();
    emptyDecks();
  }
  engine.setTrim(id === 'famous' ? YT_LEVEL : 1);
  renderOpts();
  if (!quiet) log(`Kind of music: ${SOURCE_NAME[id]}.`);
  if (was === 'famous') {
    famToken++;
    fam.stop();
    ytShow(false);
  }
  Object.assign(songs, { tag: '', list: [], ready: [], loading: 0 });
  if (on && app.style) {
    if (id === 'famous') playFamous(true);
    else if (!engine.playing) startEngine();
    else {
      // a song from the kind of music just left may still be waiting as the next track
      if (engine.next && engine.next.audio) engine.setNext(makeTrack(app.style, app.atmos, app.seed++));
      fillSongs();
    }
  }
  setButtons();
}

function setButtons() {
  const on = playing();
  const yt = app.source === 'famous';
  $('#btn-play').textContent = on ? '■ Stop' : '▶ Play';
  $('#btn-hero').textContent = on ? '■ Stop the music' : '▶ Start the music';
  $('#btn-skip').disabled = !on;
  $('#btn-rec').disabled = !engine.playing;
  $('#btn-rec').title = yt ? 'Recording is not available for songs played by YouTube.' : '';
}
$('#btn-play').addEventListener('click', () => {
  if (playing()) {
    famToken++;
    engine.stopRecord();
    fam.stop();
    ytShow(false);
    engine.stop();
  } else choose(app.style || 'house', app.atmos);
});
$('#btn-hero').addEventListener('click', () => {
  const starting = !playing();
  $('#btn-play').click();
  if (starting) showConsole();
});
$('#btn-skip').addEventListener('click', () => {
  if (app.source === 'famous') {
    if (fam.busy) return log('A mix is already under way.');
    if (fam.active && !fam.waiting) {
      log('You asked for the next song. Mixing now.');
      fam.handover('ask');
    }
    return;
  }
  if (engine.tr) return log('A mix is already under way.');
  engine.skip(false);
  log('You asked for the next track. Mixing at the next bar.');
});
$('#btn-rec').addEventListener('click', (e) => {
  if (engine.rec) {
    engine.stopRecord();
    e.target.textContent = '● Record';
    e.target.classList.remove('rec');
    log('Recording saved to your Downloads folder.');
  } else {
    engine.record();
    e.target.textContent = '■ Save recording';
    e.target.classList.add('rec');
    log('Recording the set.');
  }
});
$('#vol').addEventListener('input', (e) => {
  engine.setVolume(+e.target.value);
  fam.setVolume(+e.target.value);
});

// ---------- log, set list ----------
function log(msg, ai) {
  const li = el('li', ai ? 'ai' : '', `<time>${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time><span>${esc(msg)}</span>`);
  const ul = $('#log');
  ul.prepend(li);
  while (ul.children.length > 40) ul.lastChild.remove();
}

function renderSet() {
  const ol = $('#setlist');
  ol.innerHTML = app.history
    .map((t) => {
      if (t.yt) return `<li>${esc(t.title)} <span class="mono">· ${esc(t.by || 'YouTube')} · <a href="${esc(t.url)}" target="_blank" rel="noopener">YouTube</a></span></li>`;
      if (t.audio && t.meta.kind === 'mine') return `<li>${esc(t.title)} <span class="mono">· ${tempo(t)} · your song</span></li>`;
      if (t.audio) return `<li>${esc(t.title)} by ${esc(t.artist)} <span class="mono">· ${tempo(t)} · <a href="${esc(t.meta.page)}" target="_blank" rel="noopener">${esc(t.meta.license)}</a></span></li>`;
      return `<li>${esc(t.title)} <span class="mono">· ${t.bpm} BPM · ${t.camelot} · energy ${t.energy}</span></li>`;
    })
    .join('');
  ol.scrollTop = ol.scrollHeight;
  const S = STYLES[app.style || 'house'];
  const curve = S.energyCurve;
  const pts = (arr, n) => arr.map((v, i) => `${(i / Math.max(1, n - 1)) * 400},${104 - v * 9.6}`).join(' ');
  const played = app.history.filter((t) => !t.yt).slice(-12).map((t) => t.energy);
  $('#energy').innerHTML = `<defs><linearGradient id="eg" x1="0" x2="1"><stop offset="0" stop-color="${S.color}"/><stop offset="1" stop-color="${S.color2}"/></linearGradient></defs>
    ${[2, 4, 6, 8, 10].map((v) => `<line x1="0" x2="400" y1="${104 - v * 9.6}" y2="${104 - v * 9.6}" stroke="rgba(255,255,255,.06)"/>`).join('')}
    <polyline points="${pts(curve, curve.length)}" fill="none" stroke="rgba(255,255,255,.25)" stroke-dasharray="4 5" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
    <polyline points="${pts(played, 12)}" fill="none" stroke="url(#eg)" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    ${played.map((v, i) => `<circle cx="${(i / 11) * 400}" cy="${104 - v * 9.6}" r="3" fill="#fff"/>`).join('')}`;
}

// ---------- the pads ----------
// A pad sounds the moment it is pressed down, not when it is let go. With a beat running it waits for the next beat
// (unless pressed just after one) and flashes until then.
const padDown = (id) => {
  const b = $('#pad-' + id);
  b.classList.add('hit');
  setTimeout(() => b.classList.remove('hit'), 130);
  engine.pad(id, app.style || 'house').then((wait) => {
    if (!(wait > 0.04)) return;
    b.classList.add('wait');
    clearTimeout(b.waitTimer);
    b.waitTimer = setTimeout(() => b.classList.remove('wait'), wait * 1000);
  });
};
const padUp = (id) => engine.padUp(id);
// Shift and a pad (click or key): its sound stops, echo and all.
const padStop = (id) => {
  engine.padStop(id);
  const b = $('#pad-' + id);
  b.classList.remove('wait');
};
// The pads can be played from the keyboard. The physical key is used, so it works whatever the keyboard language.
const PAD_KEYS = Object.fromEntries(PADS.map(([id, , key]) => [keyCode(key), id]));
const MOVE_KEYS = Object.fromEntries(MOVES.map(([id, , key]) => ['Digit' + key, id]));
const HY_KEYS = { Digit7: 'drums', Digit8: 'bass', Digit9: 'lead', Digit0: 'perc' };
const NOTE_KEYS = ['KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'KeyU', 'KeyI', 'KeyO', 'KeyP'];
const NOTE_LABELS = ['J', 'K', 'L', ';', 'U', 'I', 'O', 'P'];
addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const at = e.target;
  // not while something is being typed (the playlist link box)
  if (at && (at.isContentEditable || at.tagName === 'TEXTAREA' || at.tagName === 'SELECT' || (at.tagName === 'INPUT' && !/^(range|checkbox|radio|button)$/.test(at.type)))) return;
  const move = MOVE_KEYS[e.code];
  const id = PAD_KEYS[e.code];
  const part = HY_KEYS[e.code];
  const note = NOTE_KEYS.indexOf(e.code);
  if (part || note >= 0) {
    if (!engine.hy.on) return;
    if (part) hyPart(part);
    else hyNote(note);
    const b = $(part ? '#hy-' + part : '#hn-' + note);
    b.classList.add('hit');
    setTimeout(() => b.classList.remove('hit'), 130);
    e.preventDefault();
    return;
  }
  if (!move && !id) return;
  e.preventDefault(); // the slash key would open the browser's quick find
  if (id) return e.shiftKey ? padStop(id) : padDown(id);
  djMove(move);
  const b = $('#mv-' + move);
  b.classList.add('hit');
  setTimeout(() => b.classList.remove('hit'), 130);
});
// The speakers take a moment to start the first time the page makes a sound (the sound engine's clock stood still for
// about 0.7 s in tests). The sound engine starts on the first click or key anywhere, so it is ready when a pad is hit.
addEventListener('pointerdown', () => engine.wake(), { once: true, capture: true });
addEventListener('keydown', () => engine.wake(), { once: true, capture: true });
// letting go of a key ends a held pad (horn, trumpet); so does leaving the page with a key still down
addEventListener('keyup', (e) => {
  const id = PAD_KEYS[e.code];
  if (id) padUp(id);
});
addEventListener('blur', () => HELD.forEach(padUp));

const fxOn = []; // effects that are sounding, or about to: { name, t0, t1 } in page time
engine.on((type, d) => {
  if (type === 'log') log(d);
  if (type === 'hybrid') {
    if (d.text) log(d.text);
    renderHybrid();
  }
  if (type === 'fx') {
    const t0 = performance.now() + d.in * 1000;
    fxOn.push({ name: d.name, t0, t1: t0 + Math.max(0.2, d.dur) * 1000 });
  }
  if (type === 'fxcut') {
    const at = performance.now() + d.in * 1000;
    for (const f of fxOn) if (f.name === d.name && f.t1 > at) f.t1 = Math.max(f.t0 + 120, at);
  }
  if (type === 'track') {
    app.history.push(d.track);
    renderSet();
    if (d.track.note) log(d.track.note, true);
    if (isSongs()) setTimeout(fillSongs, 50); // get the song after this one ready in good time
  }
  if (type === 'next') $('#nextup').innerHTML = `Next up: <b>${esc(d.title)}</b> · ${tempo(d)} · ${esc(d.camelot)} · ${STYLES[d.style].name}`;
  if (type === 'stop') {
    setButtons();
    for (const n of ['A', 'B']) $('#deck-' + n).classList.remove('live');
    setBeat(-1);
    $('#banner').classList.remove('live');
    $('#banner-t').textContent = 'Stopped. Choose a DJ type to start again.';
    $('#banner-p').style.width = '0%';
  }
});

// ---------- building the page ----------
function grid(pattern, cls) {
  return `<div class="grid16">${Array.from({ length: 16 }, (_, i) => `<i class="${cls} ${pattern.includes(i) ? 'on' : ''}" data-s="${i}"></i>`).join('')}</div>`;
}
function radar(S, size = 220) {
  const keys = Object.keys(S.traits);
  const c = size / 2;
  const R = c - 58;
  const pt = (i, v) => {
    const a = (Math.PI * 2 * i) / keys.length - Math.PI / 2;
    return [c + Math.cos(a) * R * v, c + Math.sin(a) * R * v];
  };
  const ring = (v) => keys.map((_, i) => pt(i, v).join(',')).join(' ');
  const shape = keys.map((k, i) => pt(i, S.traits[k] / 10).join(',')).join(' ');
  return `<svg viewBox="0 0 ${size} ${size}">
    ${[0.25, 0.5, 0.75, 1].map((v) => `<polygon points="${ring(v)}" fill="none" stroke="rgba(255,255,255,.1)"/>`).join('')}
    ${keys.map((_, i) => `<line x1="${c}" y1="${c}" x2="${pt(i, 1)[0]}" y2="${pt(i, 1)[1]}" stroke="rgba(255,255,255,.08)"/>`).join('')}
    <polygon class="grow" points="${shape}" fill="${S.color}33" stroke="${S.color}" stroke-width="2" stroke-linejoin="round"/>
    ${keys.map((k, i) => { const [x, y] = pt(i, 1.22); return `<text x="${x}" y="${y}" fill="#8b93b0" font-size="9" text-anchor="middle" dominant-baseline="middle">${k} ${S.traits[k]}</text>`; }).join('')}
  </svg>`;
}

function transCurves(type) {
  const A = [];
  const B = [];
  for (let i = 0; i <= 40; i++) {
    const p = i / 40;
    let a = 1;
    let b = 0;
    if (type === 'blend') { b = Math.min(1, p * 2.4); a = p < 0.5 ? 1 : 1 - (p - 0.5) * 1.8; }
    if (type === 'layer') { b = Math.min(1, p * 3); a = p < 0.85 ? 1 : 1 - (p - 0.85) * 6; }
    if (type === 'cut') { a = p < 0.97 ? 1 : 0; b = p < 0.97 ? 0 : 1; }
    if (type === 'drop') { a = p < 0.97 ? 1 - p * 0.45 : 0; b = 0.25 + p * 0.75; }
    if (type === 'double') { a = p < 0.97 ? 1 : 0; b = p < 0.66 ? 0.55 : 1; }
    if (type === 'roll') { a = p < 0.97 ? 1 - p * 0.3 : 0; b = p < 0.97 ? 0 : 1; }
    A.push(`${20 + p * 360},${100 - a * 80}`);
    B.push(`${20 + p * 360},${100 - b * 80}`);
  }
  return [A.join(' '), B.join(' ')];
}

// ---------- Hybrid DJ: live instruments ----------
function hySwitch(on) {
  engine.hybrid(on);
  store('hybrid', on ? '1' : '0');
  if (on) {
    const where = app.source === 'famous' ? ' With famous songs they jam with the AI DJ between songs (YouTube songs cannot be measured for tempo or key).' : isSongs() ? ' On real songs the bass and the lead wait until the song\'s key is found.' : '';
    log(`Hybrid DJ on: a drum machine, a bass synth, a lead synth and percussion play live over the music, on the beat and in key. ${engine.hy.ai ? 'The AI DJ brings them in and out.' : 'You play them (keys 7 to 0, notes J K L ; U I O P).'}${where}`);
  } else log('Hybrid DJ off.');
  renderHybrid();
}
// One click on an instrument: next pattern, and after the third, off. The listener takes over from the AI.
function hyPart(id) {
  const H = engine.hy;
  if (!H.on) return;
  if (H.ai) {
    H.ai = false;
    store('hyAi', '0');
    log('You took over the live instruments. Press "AI plays them" to give them back.');
  }
  const p = H.parts[id];
  if (!p.on) engine.hybridPart(id, true, 0);
  else if (p.pat < 2) engine.hybridPart(id, true, p.pat + 1);
  else engine.hybridPart(id, false);
  const q = H.parts[id];
  log(q.on ? `${HYBRID[id].name}: ${HYBRID[id].pats[q.pat].toLowerCase()}.` : `${HYBRID[id].name} out.`);
}
function hyNote(n) {
  if (!engine.hy.on) return;
  engine.wake().then((ok) => ok && engine.hybridNote(n));
}
function renderHybrid() {
  const H = engine.hy;
  const sw = $('#hy-on');
  if (!sw) return;
  document.body.classList.toggle('hybrid', H.on);
  sw.innerHTML = `<i></i>${H.on ? 'Live: ON' : 'Live: OFF'}<small>live instruments</small>`;
  sw.classList.toggle('sel', H.on);
  $('#hy-mode').innerHTML = `<i></i>${H.ai ? 'AI plays them' : 'You play them'}<small>${H.ai ? 'click to play them yourself' : 'click to give them to the AI'}</small>`;
  for (const id of HYBRID_ORDER) {
    const p = H.parts[id];
    const b = $('#hy-' + id);
    b.innerHTML = `<i></i>${HYBRID[id].name}<small>${H.on && p.on ? esc(HYBRID[id].pats[p.pat]) : 'off'}</small><kbd>${[7, 8, 9, 0][HYBRID_ORDER.indexOf(id)]}</kbd>`;
    b.classList.toggle('sel', H.on && p.on);
    b.disabled = !H.on;
  }
  const k = engine.ctx ? engine.padKey() : null;
  NOTE_KEYS.forEach((_, n) => {
    const b = $('#hn-' + n);
    b.disabled = !H.on;
    b.querySelector('.hy-n').textContent = k ? NOTES[((k(n) % 12) + 12) % 12] : String(n + 1);
  });
}

// ---------- Goa parties: one tap picks the DJ type, the atmosphere and the playlist ----------
function markParty(id) {
  app.party = id;
  document.querySelectorAll('#goa .chip').forEach((c) => c.classList.toggle('sel', c.dataset.id === id));
}
function pickParty(P) {
  markParty(P.id);
  const found = (FAMOUS[P.style] || []).find(([, name]) => P.find && P.find.test(name));
  if (found) store('list.' + P.style, found[0]);
  // the wedding brings its own DJ on the mic; the next party puts the AI DJ back to its own habits (unless the listener
  // has chosen a style since)
  const book = P.book || (app.partyBook && moves.book === app.partyBook ? 'auto' : moves.book);
  app.partyBook = P.book || '';
  if (book !== moves.book) {
    moves.set(book);
    store('book', book);
  }
  log(`Goa party: ${P.name}. ${STYLES[P.style].name} DJ, ${ATMOS[P.atmos].name} atmosphere${found && app.source === 'famous' ? `, playlist "${found[1]}"` : ''}${P.book ? `, played like ${BOOKS[P.book].like}` : ''}.`);
  const same = P.style === app.style;
  choose(P.style, P.atmos);
  if (same) renderOpts(); // the playlist and the style chips show the party's choice
  showConsole();
}
function renderParties() {
  const box = $('#goa');
  GOA.forEach((P, index) => {
    const chip = el('button', 'chip party-card', `<span class="party-artwork" aria-hidden="true"></span><span class="party-copy"><b>${esc(P.name)}</b><small>${esc(P.desc)} · ${esc(STYLES[P.style].name)}, ${esc(ATMOS[P.atmos].name)}</small></span>`);
    chip.style.setProperty('--party-x', `${(index % 3) * 50}%`);
    chip.style.setProperty('--party-y', `${Math.floor(index / 3) * 50}%`);
    chip.type = 'button';
    chip.dataset.id = P.id;
    chip.style.setProperty('--c1', STYLES[P.style].color);
    chip.addEventListener('click', () => pickParty(P));
    box.append(chip);
  });
}

function renderCards() {
  const wrap = $('#cards');
  STYLE_ORDER.forEach((id) => {
    const S = STYLES[id];
    const v = MUSIC[id].variants[0];
    const lo = ((S.bpm[0] - 70) / 120) * 100;
    const w = Math.max(4, ((S.bpm[1] - S.bpm[0]) / 120) * 100);
    const card = el('button', 'card');
    card.dataset.id = id;
    card.style.setProperty('--a', S.color);
    card.style.setProperty('--b', S.color2);
    const artworkIndex = STYLE_ORDER.indexOf(id);
    card.style.setProperty('--art-x', `${(artworkIndex % 3) * 50}%`);
    card.style.setProperty('--art-y', `${Math.floor(artworkIndex / 3) * 25}%`);
    card.innerHTML = `<span class="card-artwork" aria-hidden="true"></span><span class="role">${esc(S.title)}</span><h3>${esc(S.name)}</h3><p>${esc(S.tagline)}</p>
      <div class="bpmtxt"><span>TEMPO</span><b>${S.bpm[0]}–${S.bpm[1]} BPM</b></div><div class="bpmbar"><i style="left:${lo}%;width:${w}%"></i></div>
      ${grid(v.kick, 'k')}${grid(v.snare, 's')}${grid(v.hat.map((x, i) => (x > 0.15 || v.ohat.includes(i) ? i : -1)), 'h')}
      <div class="legends">In the style of ${S.famous.slice(0, 3).map((f) => esc(f.name)).join(', ')}</div>
      <div class="go">Play this DJ <span>▶</span></div>`;
    card.addEventListener('click', () => {
      markParty('');
      choose(id, app.atmos);
      showConsole();
    });
    wrap.append(card);
    // the same choice as a small button inside the console, to change DJ type without leaving it
    const q = el('button', 'chip', esc(S.name));
    q.type = 'button';
    q.dataset.id = id;
    q.addEventListener('click', () => choose(id, app.atmos));
    $('#quick').append(q);
  });
  PAD_ROWS.forEach(([group, pads], r) => {
    const row = el('div', 'pad-row g' + (r === 3 ? 5 : r === 4 ? 6 : r));
    row.append(el('span', '', group));
    pads.forEach(([id, name, key, description]) => {
      const b = el('button', 'pad', `<i></i><span>${name}${description ? `<small>${esc(description)}</small>` : ''}</span><kbd>${esc(key)}</kbd>`);
      b.type = 'button';
      b.id = 'pad-' + id;
      b.title = `${name}${description ? ' · ' + description : ''} · key ${key}${HELD.includes(id) ? ' · sounds while held: tap for a short blast, hold for a long one' : ''} · Shift and the pad stops it`;
      b.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault(); // the sound starts now, on the press, not when the button is let go
        try {
          b.setPointerCapture(e.pointerId); // the let-go is heard even if the pointer slides off the pad
        } catch {}
        if (e.shiftKey) padStop(id);
        else padDown(id);
      });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => padUp(id));
      b.addEventListener('contextmenu', (e) => e.preventDefault()); // a long press on a phone holds the horn, not a menu
      // a pad reached with the keyboard (Tab, then Enter or Space) still plays
      b.addEventListener('click', (e) => {
        if (e.detail !== 0) return;
        padDown(id);
        setTimeout(() => padUp(id), 180);
      });
      row.append(b);
    });
    if (r === 3) {
      // how loud the horn and the brass are: set by measurement to sit level with the music; this is the listener's say
      const lv = el('label', 'pad-level', `<span>Horn &amp; brass level</span><input type="range" min="0" max="150" step="5" id="brass-level" aria-label="Horn and brass level"><b id="brass-level-v"></b>`);
      row.append(lv);
      const input = lv.querySelector('input');
      const show = () => {
        engine.brassLevel = +input.value / 100;
        lv.querySelector('b').textContent = input.value + '%';
      };
      input.value = String(Math.max(0, Math.min(150, Number(store('brassLevel') || 100))));
      show();
      input.addEventListener('input', () => {
        show();
        store('brassLevel', input.value);
      });
    }
    $(r === 4 ? '#trend-pads' : '#pads').append(row);
  });
  // the DJ moves: what the AI DJ does to a famous song while it plays, also by hand (keys 1 to 6)
  const mrow = el('div', 'pad-row g3 moves-row');
  mrow.append(el('span', '', 'DJ moves'));
  MOVES.forEach(([id, name, key]) => {
    const b = el('button', 'pad', `<i></i>${name}<kbd>${key}</kbd>`);
    b.type = 'button';
    b.id = 'mv-' + id;
    b.title = `${name} · key ${key} · done to the famous song that is playing`;
    b.addEventListener('click', () => djMove(id));
    mrow.append(b);
  });
  $('#pads').append(mrow);
  // Hybrid DJ: live instruments over the decks (a switch, who plays them, the four instruments, and notes to play)
  const hrow = el('div', 'pad-row g4 hy-row');
  hrow.append(el('span', '', 'Hybrid DJ'));
  const sw = el('button', 'pad hy-switch', '');
  sw.type = 'button';
  sw.id = 'hy-on';
  sw.title = 'Live instruments over the music: a drum machine, a bass synth, a lead synth and percussion';
  sw.addEventListener('click', () => hySwitch(!engine.hy.on));
  const mode = el('button', 'pad hy-mode', '');
  mode.type = 'button';
  mode.id = 'hy-mode';
  mode.title = 'Who plays the instruments: the AI DJ, or you';
  mode.addEventListener('click', () => {
    if (!engine.hy.on) return hySwitch(true);
    engine.hy.ai = !engine.hy.ai;
    engine.hy.planned = false;
    store('hyAi', engine.hy.ai ? '1' : '0');
    log(engine.hy.ai ? 'The AI DJ plays the live instruments again.' : 'You play the live instruments: click one (or keys 7 to 0) to bring it in and change its pattern.');
    renderHybrid();
  });
  hrow.append(sw, mode);
  HYBRID_ORDER.forEach((id, i) => {
    const b = el('button', 'pad hy-part', '');
    b.type = 'button';
    b.id = 'hy-' + id;
    b.title = `${HYBRID[id].name} · key ${[7, 8, 9, 0][i]} · each click: next pattern, then off`;
    b.addEventListener('click', () => hyPart(id));
    hrow.append(b);
  });
  $('#pads').append(hrow);
  const nrow = el('div', 'pad-row g4 hy-notes');
  nrow.id = 'hy-notes';
  nrow.append(el('span', '', 'Notes'));
  NOTE_LABELS.forEach((key, n) => {
    const b = el('button', 'pad', `<i></i><b class="hy-n"></b><kbd>${esc(key)}</kbd>`);
    b.type = 'button';
    b.id = 'hn-' + n;
    b.title = `Play a note in the key of the music · key ${key}`;
    b.addEventListener('click', () => hyNote(n));
    nrow.append(b);
  });
  $('#pads').append(nrow);
  if (store('hyAi') === '0') engine.hy.ai = false;
  if (store('hybrid') === '1') engine.hy.on = true;
  renderHybrid();
  const at = $('#atmos');
  ATMOS_ORDER.forEach((id) => {
    const A = ATMOS[id];
    const chip = el('button', 'chip' + (id === app.atmos ? ' sel' : ''), `${esc(A.name)}<small>${esc(A.desc)}</small>`);
    chip.dataset.id = id;
    chip.addEventListener('click', () => {
      if (app.style) choose(app.style, id);
      else {
        app.atmos = id;
        at.querySelectorAll('.chip').forEach((c) => c.classList.toggle('sel', c.dataset.id === id));
      }
    });
    at.append(chip);
  });
  $('#atmos-note').textContent = app.source === 'famous' ? '· not used for famous songs' : '';
  const srcWrap = $('#source');
  SOURCES.forEach(([id, name, desc]) => {
    const chip = el('button', 'chip' + (id === app.source ? ' sel' : ''), `${name}<small>${desc}</small>`);
    chip.dataset.id = id;
    chip.addEventListener('click', () => setSource(id));
    srcWrap.append(chip);
  });
  ['A', 'B'].forEach((n) => {
    $('#deck-' + n).innerHTML = `<div class="platter" id="pl-${n}"><b></b></div><div class="dinfo"><div class="dname">DECK ${n} <u>LIVE</u></div><div class="dtitle" id="dt-${n}">Empty</div><div class="dmeta" id="dm-${n}"></div><div class="prog" id="pg-${n}"></div><div class="lvl"><i id="lv-${n}"></i></div></div>`;
  });
}

// The options that belong to the chosen kind of music.
let optsToken = 0;
async function renderOpts() {
  const token = ++optsToken;
  const box = $('#opts');
  const style = app.style || 'house';
  const S = STYLES[style];
  if (app.source === 'ai') {
    box.innerHTML = `<p class="hint">Every sound is made live on this computer, so the AI can truly blend and beat-match the tracks. It starts at once and needs no internet. The tracks are instrumental.</p>`;
  } else if (app.source === 'free') {
    const few = style === 'afro' || style === 'bollywood' ? ` Very few free songs exist for ${esc(S.name)}, so generated tracks fill the gaps; famous songs offer far more for this DJ type.` : '';
    box.innerHTML = `<p class="hint">Real songs by independent artists who gave them away under a free licence (Creative Commons), from the Internet Archive. They are not famous songs. The AI measures every song first and leaves out the ones whose tempo or beat does not suit the DJ type.${few}</p>`;
  } else if (app.source === 'mine') {
    box.innerHTML = `<div class="opt"><h4>Your songs</h4><div class="row"><button class="btn" id="pick" type="button">+ Add songs from this ${app.web ? 'computer' : 'Mac'}</button><input type="file" id="pick-files" accept="audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac" multiple hidden><span id="mine-count">Counting your songs…</span></div></div>
      <p class="hint">Songs added with the button are used until this page is closed.${app.web ? '' : ` To keep songs for every visit, put the files in the folder <code>${esc(app.musicFolder)}</code>; a file inside <code>music/${esc(style)}</code> is used for ${esc(S.name)} only.`} The AI finds each song's tempo and beat-mixes it the way this DJ type mixes. A song with a very different tempo uses a short clean fade instead. Your songs stay on this computer: nothing is uploaded.</p>`;
    $('#pick').addEventListener('click', () => $('#pick-files').click());
    $('#pick-files').addEventListener('change', (e) => {
      addFiles([...e.target.files]);
      e.target.value = '';
    });
    const inFolder = (await folderSongs(style)).length;
    if (token !== optsToken) return;
    $('#mine-count').innerHTML = app.web ? `<b>${mine.picked.length}</b> added` : `<b>${mine.picked.length}</b> added here · <b>${inFolder}</b> in the music folder for ${esc(S.name)}`;
  } else {
    box.innerHTML = `<div class="opt"><h4>Famous songs for ${esc(S.name)}${app.style ? '' : ' · choose a DJ type above for the others'}</h4><div class="chips sm" id="lists"><span class="hint">Loading the playlists…</span></div></div>
      <div class="opt"><h4>Set pacing · clean automatic transitions</h4><p class="hint">Automatic mixing lets songs breathe: no surprise pads, rolls, rewinds or drum breaks. These presets control song duration; performance moves remain manual. YouTube uses a clean fade between songs, not a beat-matched overlap.</p><div class="chips sm" id="books"></div></div>
      <div class="opt"><h4>Or play like a DJ at work</h4><div class="chips sm" id="jobs"></div></div>
      <div class="opt"><h4>DJ voice: short shouts and countdowns</h4><div class="chips sm" id="voice"></div></div>
      <div class="opt"><h4>How long each song plays</h4><div class="chips sm" id="pace"></div></div>
      <div class="opt"><h4>Or play your own YouTube playlist</h4><form class="own" id="own"><input id="own-url" placeholder="Paste a YouTube playlist link" autocomplete="off" spellcheck="false"><button class="btn ghost">Use this playlist</button></form></div>`;
    const bookBox = $('#books');
    const jobBox = $('#jobs');
    [['off', 'Off', 'no moves: the AI DJ only mixes from song to song'], ...Object.entries(BOOKS).map(([id, b]) => [id, b.name, b.secs ? `${b.secs[0]}–${b.secs[1]} seconds per song · clean transitions` : `${S.name} pacing · clean transitions`])].forEach(([id, name, desc]) => {
      const chip = el('button', 'chip book' + (id === moves.book ? ' sel' : ''), `${esc(name)}<small>${esc(desc)}</small>`);
      chip.type = 'button';
      chip.dataset.book = id;
      chip.addEventListener('click', () => {
        moves.set(id);
        store('book', id);
        app.partyBook = '';
        document.querySelectorAll('.chip.book').forEach((c) => c.classList.toggle('sel', c === chip));
        const dj = $('#pace .chip small');
        if (dj) dj.textContent = djPaceText(app.style || 'house');
        log(id === 'off' ? 'DJ moves off: the AI DJ only mixes from song to song.' : id === 'auto' ? `DJ moves: the ${STYLES[app.style || 'house'].name} DJ decides.` : BOOKS[id].group === 'job' ? `The AI DJ now plays like ${BOOKS[id].like}: ${BOOKS[id].desc}.` : `The AI DJ now plays in the style of ${BOOKS[id].like}: ${BOOKS[id].desc}.`);
      });
      (BOOKS[id] && BOOKS[id].group === 'job' ? jobBox : bookBox).append(chip);
    });
    const voiceBox = $('#voice');
    [[true, 'On', "now and then, in this computer's own voice"], [false, 'Off', 'no voice']].forEach(([on, name, desc]) => {
      const chip = el('button', 'chip' + (on === moves.voice ? ' sel' : ''), `${name}<small>${desc}</small>`);
      chip.type = 'button';
      chip.addEventListener('click', () => {
        moves.voice = on;
        store('voice', on ? '1' : '0');
        voiceBox.querySelectorAll('.chip').forEach((c) => c.classList.toggle('sel', c === chip));
        log(on ? 'DJ voice on.' : 'DJ voice off.');
      });
      voiceBox.append(chip);
    });
    const paceBox = $('#pace');
    [
      ['dj', 'DJ pace', djPaceText(style)],
      ['full', 'Whole songs', 'from start to finish'],
      ['quick', 'Quick hits', 'about 75 seconds a song'],
    ].forEach(([id, name, desc]) => {
      const chip = el('button', 'chip' + (id === app.pace ? ' sel' : ''), `${name}<small>${desc}</small>`);
      chip.type = 'button';
      chip.addEventListener('click', () => {
        app.pace = id;
        store('pace', id);
        fam.limit = paceSeconds();
        paceBox.querySelectorAll('.chip').forEach((c) => c.classList.toggle('sel', c === chip));
        log(`Famous songs: ${name.toLowerCase()}, ${desc}.`);
      });
      paceBox.append(chip);
    });
    $('#own').addEventListener('submit', async (e) => {
      e.preventDefault();
      const link = $('#own-url').value.trim();
      if (!link) return;
      try {
        const r = await api('api/famous/check?url=' + encodeURIComponent(link));
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'That link could not be checked.');
        store('own', JSON.stringify({ id: d.id, title: d.title, by: d.by }));
        store('list.' + style, d.id);
        log(d.found ? `Your playlist "${d.title}" is added.` : 'YouTube does not show that playlist publicly. Trying it anyway.');
        await renderOpts();
        if (app.style) playFamous(true);
        else choose(style, app.atmos);
      } catch (err) {
        log(err.message);
      }
    });
    let all;
    try {
      all = await famousLists(style);
    } catch (e) {
      all = e;
    }
    if (token !== optsToken) return;
    const wrap = $('#lists');
    if (!Array.isArray(all) || !all.length) {
      wrap.innerHTML = `<span class="hint">${esc(Array.isArray(all) ? 'No playlists are available right now.' : all.message)}</span>`;
      return;
    }
    const picked = chosenList(style, all);
    wrap.innerHTML = '';
    withOwn(all).forEach((l) => {
      const tag = l.kind === 'trending' ? '<span class="tag">trending</span>' : l.kind === 'own' ? '<span class="tag">yours</span>' : '';
      const chip = el('button', 'chip' + (l.id === picked.id ? ' sel' : ''), `${esc(l.name)}${tag}<small>${l.by ? 'playlist by ' + esc(l.by) : 'YouTube playlist'}</small>`);
      chip.type = 'button';
      chip.addEventListener('click', () => {
        store('list.' + style, l.id);
        wrap.querySelectorAll('.chip').forEach((c) => c.classList.toggle('sel', c === chip));
        if (app.style) playFamous(true);
        else choose(style, app.atmos);
      });
      wrap.append(chip);
    });
  }
}

function renderProfile(S) {
  const [ca, cb] = transCurves(S.transition.type);
  const curve = S.energyCurve.map((v, i) => `${20 + (i / (S.energyCurve.length - 1)) * 360},${100 - v * 8}`).join(' ');
  const v = MUSIC[S.id].variants[0];
  const hatSteps = v.hat.map((x, i) => (x > 0 || v.ohat.includes(i) ? i : -1));
  $('#profile').innerHTML = `
    <div class="pf-head"><div><p class="eyebrow">DJ profile · ${esc(S.title)}</p><h2><span class="grad">${esc(S.name)}</span></h2><p>${esc(S.tagline)}</p></div></div>
    <div class="tiles">
      <div class="tile glass"><small>Tempo</small><b class="mono">${S.bpm[0]}–${S.bpm[1]} BPM</b></div>
      <div class="tile glass"><small>Signature transition</small><b>${esc(S.transition.label)}</b></div>
      <div class="tile glass"><small>Transition length</small><b class="mono">${TRANS[S.transition.type].bars} bars</b></div>
      <div class="tile glass"><small>Typical set</small><b>${esc(S.setLength)}</b></div>
    </div>
    <div class="box glass span4"><h3>Style fingerprint</h3>${radar(S, 260)}</div>
    <div class="box glass span4"><h3>Energy across a set</h3><svg viewBox="0 0 400 120"><defs><linearGradient id="pg1" x1="0" x2="1"><stop offset="0" stop-color="${S.color}"/><stop offset="1" stop-color="${S.color2}"/></linearGradient></defs>
      ${[20, 60, 100].map((y) => `<line x1="20" x2="380" y1="${y}" y2="${y}" stroke="rgba(255,255,255,.07)"/>`).join('')}
      <polyline class="draw" points="${curve}" fill="none" stroke="url(#pg1)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="20" y="116" fill="#8b93b0" font-size="9">start</text><text x="380" y="116" fill="#8b93b0" font-size="9" text-anchor="end">end of set</text></svg>
      <h3 style="margin-top:14px">The mix: ${esc(S.transition.label)}</h3><svg viewBox="0 0 400 120">
      <polyline class="draw" points="${ca}" fill="none" stroke="${S.color}" stroke-width="3"/><polyline class="draw" points="${cb}" fill="none" stroke="${S.color2}" stroke-width="3" style="animation-delay:.5s"/>
      <text x="20" y="116" fill="${S.color}" font-size="9">■ playing track</text><text x="120" y="116" fill="${S.color2}" font-size="9">■ new track</text><text x="380" y="116" fill="#8b93b0" font-size="9" text-anchor="end">${TRANS[S.transition.type].bars} bars</text></svg></div>
    <div class="box glass span4"><h3>The beat (one bar, 16 steps)</h3><div class="rows" id="pf-grid">
      <div>KICK ${grid(v.kick, 'k')}</div><div>SNARE ${grid(v.snare, 's')}</div><div>HATS ${grid(hatSteps, 'k')}</div><div>BASS ${grid(v.bass.map((b) => b.s), 's')}</div></div>
      <h3 style="margin-top:18px">Specialties</h3><ul class="list">${S.specialties.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    <div class="box glass span6"><h3>The legends, and how they play</h3><div class="legend">${S.famous.map((f, i) => `<div class="dj" style="animation-delay:${i * 0.08}s"><i>${esc(f.name.split(' ').map((w) => w[0]).slice(0, 2).join(''))}</i><div><b>${esc(f.name)}</b><span>${esc(f.known)}</span></div></div>`).join('')}</div></div>
    <div class="box glass span6"><h3>How the AI imitates this DJ</h3><ul class="list">${S.technique.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <h3 style="margin-top:18px">Pace</h3><ul class="list"><li>${esc(S.trackTime)}</li><li>Typical set: ${esc(S.setLength)}</li></ul></div>`;
}

// ---------- animation ----------
const bg = $('#bg');
const bctx = bg.getContext('2d');
const scope = $('#scope');
const sctx = scope.getContext('2d');
let freq = new Uint8Array(1024);
let wave = new Uint8Array(2048);
const angle = { A: 0, B: 0 };
let last = performance.now();
let lastSecKey = { A: '', B: '' };
const shown = {};
// write text to the page only when it changes
const setText = (sel, text) => {
  if (shown[sel] !== text) $(sel).textContent = shown[sel] = text;
};
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const MIX_TEXT = { blend: 'long blend with bass swap', layer: 'layering and filter sweep', cut: 'echo out, scratch and cut', drop: 'build-up into the drop', double: 'double drop', roll: 'filter up, drum fill and drop' };
function resize() {
  bg.width = innerWidth * devicePixelRatio;
  bg.height = innerHeight * devicePixelRatio;
}
addEventListener('resize', resize);
resize();

// The console while famous songs play. The two decks take turns: one holds the song on air, the other the song
// that is cued. Everything shown is real: the song's time, the volume the AI DJ has set, and the AI DJ's own beat.
function drawFamous(fv, bs, dt, fxLevel, mv) {
  const liveN = fv.deck;
  const S = STYLES[app.style || 'house'];
  for (const n of ['A', 'B']) {
    const live = n === liveN;
    const deckEl = $('#deck-' + n);
    const has = live ? !fv.waiting : !!fv.next;
    const onAir = live && !fv.waiting && fv.level > 0.02;
    deckEl.classList.toggle('on', has);
    deckEl.classList.toggle('live', onAir);
    const title = live ? (fv.waiting ? 'Loading…' : fv.title) : fv.next ? fv.next.title || 'The next song' : fv.waiting ? 'Empty' : 'Choosing the next song…';
    const by = live ? fv.by : fv.next ? fv.next.by : '';
    const state = live ? (fv.waiting ? 'loading' : mv ? mv.label : fv.mixing ? (fv.level > 0.02 ? 'mixing out' : 'out') : fv.paused ? 'paused' : 'on air') : fv.next ? (fv.mixing || (mv && mv.exit) ? 'coming in' : 'cued') : '';
    const time = live && fv.duration ? `${clock(fv.time)} / ${clock(fv.duration)}` : '';
    const key = ['yt', title, by, state, time].join('|');
    if (key !== lastSecKey[n]) {
      lastSecKey[n] = key;
      $('#dt-' + n).textContent = title;
      $('#dm-' + n).innerHTML = [state && `<span class="sect">${state}</span>`, has && '<span>YouTube</span>', by && `<span class="by">${esc(by)}</span>`, time && `<span>${time}</span>`].filter(Boolean).join('');
    }
    // the song's length: the part the DJ plays, the part it mixes out before, and where the song is now
    const pg = $('#pg-' + n);
    const pk = live && fv.duration ? `yt${Math.round(fv.mixAt)}/${Math.round(fv.duration)}` : 'yt';
    if (pg.dataset.k !== pk) {
      pg.dataset.k = pk;
      const part = fv.duration ? Math.min(1, fv.mixAt / fv.duration) * 100 : 0;
      pg.innerHTML = pk === 'yt' ? '' : `<s style="width:${part}%;background:var(--c1);opacity:.5" title="The DJ plays this part"></s><s style="width:${100 - part}%;background:var(--c2);opacity:.16" title="The DJ mixes into the next song before this part"></s><em></em>`;
    }
    const em = pg.querySelector('em');
    if (em) em.style.left = (fv.duration ? Math.min(1, fv.time / fv.duration) * 100 : 0) + '%';
    $('#lv-' + n).style.width = (live && !fv.waiting ? fv.level * 100 : 0) + '%';
    if (onAir && fv.playing) angle[n] += dt * 200 * (fv.rate || 1); // 33⅓ turns a minute, at the speed the DJ has set
    if (live && mv && mv.spin) angle[n] -= dt * 1500; // the record is pulled back
    $('#pl-' + n).style.transform = `rotate(${angle[n]}deg)`;
  }
  // crossfader: on the side of the song on air, and in the middle while only the AI DJ's beat plays
  const v = fv.waiting ? 1 : fv.level;
  $('#xf').style.left = (liveN === 'A' ? 0.5 * (1 - v) : 1 - 0.5 * (1 - v)) * 100 + '%';
  const knob = (k, x) => document.querySelector(`[data-k="${k}"] i`).style.setProperty('--v', Math.max(0, Math.min(1, x)));
  knob('A-low', liveN === 'A' && !fv.waiting ? fv.level : 0);
  knob('B-low', liveN === 'B' && !fv.waiting ? fv.level : 0);
  knob('A-hp', bs ? bs.out : 0);
  knob('B-hp', fxLevel);
  setBeat(bs ? bs.step : -1);
  setText('#pill-bpm', bs ? `AI beat · ${bs.bpm} BPM` : 'YouTube');
  const ban = $('#banner');
  const mixing = fv.mixing || !!bs || !!mv;
  ban.classList.toggle('live', mixing);
  const text = fv.opening
    ? 'The AI DJ opens the set with its own beat · the first song comes in when it ends'
    : mv
      ? `AI DJ: ${mv.text}`
      : mixing
      ? `AI is mixing: ${(app.way && app.way.short) || JOIN[S.id][1]} · Deck ${liveN} → Deck ${other(liveN)}`
      : fv.waiting
      ? 'Loading the songs from YouTube…'
      : fv.paused
        ? `Paused: "${fv.title}". Press play on the YouTube player.`
        : `${fv.title.startsWith('Loading') ? 'Playing' : `Playing "${fv.title}"`}${fv.duration ? ` · the AI mixes into the next song in about ${clock(fv.left)}` : ''}`;
  setText('#banner-t', text);
  $('#banner-p').style.width = (mv ? mv.p : mixing ? fv.mixP : fv.waiting ? 0 : fv.progress) * 100 + '%';
}

function frame(now) {
  const dt = (now - last) / 1000;
  last = now;
  const st = engine.state();
  const fv = app.source === 'famous' && fam.active ? fam.view() : null;
  placeYt();
  const cs = getComputedStyle(document.documentElement);
  const c1 = cs.getPropertyValue('--c1').trim();
  const c2 = cs.getPropertyValue('--c2').trim();
  if (engine.analyser) {
    engine.analyser.getByteFrequencyData(freq);
    engine.analyser.getByteTimeDomainData(wave);
  }
  // A famous song plays in YouTube's player, whose sound this page cannot see: the ring in the background then moves
  // gently as decoration. The meter in the console only ever shows sound the AI DJ makes itself.
  const deco = fv && fv.playing && fv.level > 0.02 ? fv.level : 0;
  // background: radial spectrum
  const W = bg.width;
  const H = bg.height;
  bctx.clearRect(0, 0, W, H);
  const cx = W * 0.5;
  const cy = H * 0.42;
  const bass = Math.max((freq[2] + freq[3] + freq[4] + freq[5]) / 4, deco * 70) / 255;
  const R = Math.min(W, H) * (0.2 + bass * 0.05);
  const N = 120;
  for (let i = 0; i < N; i++) {
    const k = Math.floor(Math.pow(i / N, 1.6) * 420) + 2;
    const v = Math.max(freq[k], deco * (70 + 60 * Math.sin(now / 700 + k * 0.09) * Math.sin(now / 1900 + k * 0.021))) / 255;
    const a = (i / N) * Math.PI * 2 + now / 14000;
    const r2 = R + 6 + v * Math.min(W, H) * 0.2;
    bctx.strokeStyle = i % 2 ? c1 : c2;
    bctx.globalAlpha = 0.1 + v * 0.35;
    bctx.lineWidth = 3 * devicePixelRatio;
    bctx.beginPath();
    bctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    bctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    bctx.stroke();
  }
  bctx.globalAlpha = 1;
  // scope
  const sw = scope.width;
  const sh = scope.height;
  sctx.clearRect(0, 0, sw, sh);
  for (let i = 0; i < 48; i++) {
    const v = freq[Math.floor(Math.pow(i / 48, 1.7) * 500) + 1] / 255;
    const g = sctx.createLinearGradient(0, sh, 0, 0);
    g.addColorStop(0, c2);
    g.addColorStop(1, c1);
    sctx.fillStyle = g;
    sctx.globalAlpha = 0.85;
    sctx.fillRect(i * (sw / 48) + 1, sh - v * sh, sw / 48 - 2, v * sh);
  }
  sctx.globalAlpha = 1;
  sctx.strokeStyle = '#fff';
  sctx.lineWidth = 1.2;
  sctx.beginPath();
  for (let i = 0; i < 180; i++) {
    const y = (wave[i * 8] / 255) * sh;
    i ? sctx.lineTo((i / 179) * sw, y) : sctx.moveTo(0, y);
  }
  sctx.stroke();

  // pads light up while their sound plays, whether the listener or the AI DJ fired it
  let fxLevel = 0;
  for (let i = fxOn.length - 1; i >= 0; i--) {
    const f = fxOn[i];
    if (now >= f.t1) fxOn.splice(i, 1);
    else if (now >= f.t0) fxLevel = Math.max(fxLevel, f.name === 'riser' ? 0.25 + (0.75 * (now - f.t0)) / (f.t1 - f.t0) : 1);
  }
  for (const [id] of PADS) $('#pad-' + id).classList.toggle('lit', fxOn.some((f) => f.name === id && now >= f.t0));

  const mv = fv ? moves.view() : null;
  for (const [id] of MOVES) $('#mv-' + id).classList.toggle('lit', !!mv && mv.kind === id);
  if (engine.hy.on) for (const id of HYBRID_ORDER) $('#hy-' + id).classList.toggle('lit', engine.hyLit(id));
  if (engine.hy.on) $('#hy-notes').classList.toggle('lit', engine.hyLit('keys'));
  if (fv) drawFamous(fv, engine.bridgeState(), dt, fxLevel, mv);
  if (st) {
    setText('#pill-bpm', st.bpm.toFixed(1) + ' BPM');
    for (const n of ['A', 'B']) {
      const d = st[n];
      const deckEl = $('#deck-' + n);
      deckEl.classList.toggle('on', !!d.active);
      deckEl.classList.toggle('live', !!d.live);
      if (!d.track) continue;
      if (d.active && d.bar >= 0) angle[n] += dt * (st.bpm / 60) * 90;
      $('#pl-' + n).style.transform = `rotate(${angle[n]}deg)`;
      const key = d.track.id + d.section;
      if (key !== lastSecKey[n]) {
        lastSecKey[n] = key;
        $('#dt-' + n).textContent = d.track.title;
        $('#dm-' + n).innerHTML = `<span class="sect">${esc(d.section)}</span>` + [tempo(d.track), d.track.key, d.track.camelot, d.track.variant].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('');
        const S = STYLES[d.track.style];
        $('#pg-' + n).innerHTML = d.track.sections.map((s) => `<s style="width:${(s.bars / d.track.bars) * 100}%;background:${s.L.includes('k') ? S.color : S.color2};opacity:${0.2 + s.L.length * 0.09}" title="${s.n}"></s>`).join('') + '<em></em>';
        $('#pg-' + n).dataset.k = '';
      }
      const em = $('#pg-' + n).querySelector('em');
      if (em) em.style.left = d.progress * 100 + '%';
      $('#lv-' + n).style.width = (d.active ? d.ui.out * 100 : 0) + '%';
      const low = document.querySelector(`[data-k="${n}-low"] i`);
      const hp = document.querySelector(`[data-k="${n}-hp"] i`);
      low.style.setProperty('--v', 1 + d.ui.low / 26);
      hp.style.setProperty('--v', Math.min(1, Math.log(d.ui.hp / 20) / Math.log(150) + (1 - Math.log(d.ui.lp / 600) / Math.log(33.3))));
    }
    const a = st.A.active ? st.A.ui.out : 0;
    const b = st.B.active ? st.B.ui.out : 0;
    $('#xf').style.left = (a + b ? (b / (a + b)) * 100 : 50) + '%';
    const live = st[st.cur];
    setBeat(live.step);
    const ban = $('#banner');
    if (st.tr) {
      ban.classList.add('live');
      setText('#banner-t', `AI is mixing: ${MIX_TEXT[st.tr.type]} · Deck ${st.tr.from} → Deck ${st.tr.to}`);
      $('#banner-p').style.width = st.tr.p * 100 + '%';
    } else {
      ban.classList.remove('live');
      const left = Math.max(0, live.track.bars - live.bar - TRANS[st.nextTrans].bars);
      setText('#banner-t', `Playing "${live.track.title}" · ${live.section} · next mix in about ${left} bars`);
      $('#banner-p').style.width = '0%';
    }
  }
  requestAnimationFrame(frame);
}

// ---------- the 3D console ----------
// The 3D booth is drawn over the same controls: they stay on the page (hidden) and keep doing all the work.
// for the 3D console's extra buttons: the DJ voice, the AI DJ's own moves, stopping every pad
let lastBook = 'auto';
const uiExtra = {
  voice: () => !!moves.voice,
  toggleVoice() {
    const chips = document.querySelectorAll('#voice .chip');
    if (chips.length === 2) chips[moves.voice ? 1 : 0].click();
    else moves.voice = !moves.voice;
  },
  movesOn: () => moves.book !== 'off',
  toggleMoves() {
    const want = moves.book === 'off' ? lastBook : 'off';
    if (moves.book !== 'off') lastBook = moves.book;
    const chip = document.querySelector(`.chip.book[data-book="${want}"]`);
    if (chip) chip.click();
    else moves.set(want);
  },
  stopPads() {
    PAD_ROWS.forEach((r) => r[1].forEach((p) => padStop(p[0])));
  },
};
window.__dj.ui = { padDown, padUp, padStop, djMove, hyPart, hyNote, ...uiExtra };
let c3d = null;
const homeSlot = () => $('.mixer').insertBefore($('#yt-slot'), $('#scope'));
async function setView(v, quiet) {
  const on = v === '3d';
  store('view', on ? '3d' : '2d');
  $('#btn-view').textContent = on ? 'Classic view' : '3D console';
  if (!on) {
    document.body.classList.remove('c3d');
    if (c3d) c3d.stop();
    homeSlot();
    ytPlace = '';
    return;
  }
  try {
    if (!c3d) {
      $('#stage3d').classList.add('loading');
      const m = await import('./console-flx10.js');
      c3d = await m.create({ mount: $('#stage3d'), slot: $('#yt-slot'), onSlot: () => (ytPlace = ''), engine, app, ui: window.__dj.ui, PAD_ROWS, MOVES, HYBRID, HYBRID_ORDER, STYLES });
      window.__dj.c3d = c3d;
    }
    $('#stage3d').append($('#yt-slot'));
    document.body.classList.add('c3d');
    c3d.start();
  } catch (e) {
    console.error(e);
    if (!quiet) log(`The 3D console could not start in this browser (${e.message}). The classic console is shown instead.`);
    setView('2d');
  } finally {
    $('#stage3d').classList.remove('loading');
  }
}
$('#btn-view').addEventListener('click', () => setView(document.body.classList.contains('c3d') ? '2d' : '3d'));
// the 3D booth is the starting view on a computer; on a phone the classic console fits the screen better
setView(store('view') ? store('view') : innerWidth >= 760 ? '3d' : '2d', true);

renderParties();
renderCards();
knobNames();
$('#go-console').addEventListener('click', showConsole);
renderOpts();
renderProfile(STYLES.house);
theme(STYLES.techno);
setButtons();
checkAi();
requestAnimationFrame(frame);

