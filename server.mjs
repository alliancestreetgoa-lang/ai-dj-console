// Small local server: serves the app and keeps the Anthropic key on this machine (never sent to the browser).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { STYLES, ATMOS } from './public/js/styles.js';
import { MUSIC, mixRange, tempoFits } from './public/js/engine.js';
import { FAMOUS } from './public/js/famous-lists.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, 'public');

// read .env.local (KEY=value lines)
const envFile = path.join(here, '.env.local');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && m[2] && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const PORT = Number(process.env.PORT || 5350);
const MODEL = process.env.DJ_MODEL || 'claude-opus-5-5';
const aiReady = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
let client = null;

const PLAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['setName', 'intro', 'tracks'],
  properties: {
    setName: { type: 'string' },
    intro: { type: 'string' },
    tracks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'bpm', 'key', 'scale', 'energy', 'note'],
        properties: {
          title: { type: 'string' },
          bpm: { type: 'integer' },
          key: { type: 'string', enum: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] },
          scale: { type: 'string', enum: ['minor', 'dorian', 'phrygian', 'major', 'desi'] },
          energy: { type: 'integer' },
          note: { type: 'string' },
        },
      },
    },
  },
};

async function planSet({ style, atmos, count = 8 }) {
  const S = STYLES[style];
  const A = ATMOS[atmos] || ATMOS.club;
  if (!S) throw Object.assign(new Error('Unknown DJ type'), { status: 400 });
  client ||= new Anthropic();
  const n = Math.max(4, Math.min(12, count));
  const prompt = `You are the set planner inside an AI DJ console. The app generates every track itself with synthesisers, so you are planning original tracks, not choosing existing songs.

DJ type: ${S.name} ("${S.title}")
How this type plays: ${S.technique.join('; ')}.
Specialties: ${S.specialties.join('; ')}.
Tempo range: ${S.bpm[0]} to ${S.bpm[1]} BPM. Transition used: ${S.transition.label}.
Typical energy curve (1 to 10 across a set): ${S.energyCurve.join(', ')}.
Atmosphere chosen by the listener: ${A.name} (${A.desc}).

Plan a set of exactly ${n} tracks, in play order. For each track give:
- title: an original 2 to 3 word track title that fits the type and atmosphere. Do not use the names of real songs or real artists.
- bpm: inside the tempo range, moving the way a real DJ of this type would move tempo across a set.
- key and scale: use harmonic mixing, so each track is in the same key as the one before it or a fifth above or below. Scales this DJ type uses: ${MUSIC[style].scales.join(', ')}.
- energy: 1 to 10, following the shape of the energy curve for this type.
- note: one short sentence, in plain English, said by the DJ about why this track comes now and how it will be mixed in.
Also give setName (a short name for the set) and intro (one or two plain sentences on the plan for this set).`;

  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: PLAN_SCHEMA } },
    messages: [{ role: 'user', content: prompt }],
  });
  if (res.stop_reason === 'refusal') throw Object.assign(new Error('The AI planner declined this request.'), { status: 502 });
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const plan = JSON.parse(text);
  return { ...plan, model: res.model, usage: { input: res.usage.input_tokens, output: res.usage.output_tokens } };
}

// ---- Free songs: Creative Commons releases from the Internet Archive netlabels collection (no key needed) ----
const SUBJECTS = {
  house: 'house OR "deep house" OR "tech house"',
  techno: 'techno OR "minimal techno"',
  hiphop: '"hip hop" OR hiphop OR "instrumental hip hop" OR beats',
  festival: 'edm OR "electro house" OR "progressive house" OR "big room" OR dance',
  dnb: '"drum and bass" OR dnb OR "drum & bass" OR jungle OR "liquid funk"',
  afro: 'afro OR afrobeat OR afrobeats OR "afro house" OR amapiano OR african',
  bollywood: 'bollywood OR hindi OR bhangra OR desi OR punjabi OR india OR indian',
  pop: 'pop OR "synth pop" OR synthpop OR disco OR "nu disco" OR "dance pop" OR "electro pop"',
  trance: 'trance OR "progressive trance" OR "uplifting trance" OR "vocal trance"',
  psytrance: 'psytrance OR "psy trance" OR "goa trance" OR "full on" OR "dark psy" OR psychedelic',
  dubstep: 'dubstep OR "bass music" OR brostep OR riddim',
  hardstyle: 'hardstyle OR "hard dance" OR hardcore OR gabber',
  lounge: 'lounge OR chillout OR "chill out" OR downtempo OR "trip hop" OR "chill house" OR ambient',
  retro: 'disco OR "italo disco" OR funk OR "synth pop" OR eurodance OR "nu disco" OR 80s',
  open: '"dance pop" OR reggaeton OR moombahton OR dancehall OR "hip hop" OR pop OR dance',
};
const CACHE = path.join(here, 'cache');
const CACHE_LIMIT = 400e6; // downloaded free songs are kept up to this size; the oldest are removed first
const freeIndex = new Map(); // id -> track info (only songs this server offered can be fetched)
const freePages = new Map(); // DJ type -> how many pages of results the library has
const UA = { 'User-Agent': 'ai-dj-console/0.2 (local personal app)' };
const licenseName = (u = '') => {
  const m = u.match(/licenses\/([a-z-]+)\/([\d.]+)?/);
  if (m) return 'CC ' + m[1].toUpperCase() + (m[2] ? ' ' + m[2] : '');
  return /publicdomain/.test(u) ? 'Public domain' : 'Creative Commons';
};

// What the app measured for each free song (tempo, steady beat), so a song that does not suit a DJ type is not downloaded again.
const NOTES_FILE = path.join(CACHE, 'analysis.json');
let notes = {};
try {
  notes = JSON.parse(fs.readFileSync(NOTES_FILE, 'utf8'));
} catch {}
const unfit = (style, id) => {
  const n = notes[id];
  return Boolean(n) && (!n.steady || !tempoFits(mixRange(style), n.raw));
};
function saveNote(id, raw, steady) {
  if (!freeIndex.has(id) || !(raw >= 40 && raw <= 240)) throw Object.assign(new Error('Unknown song'), { status: 404 });
  notes[id] = { raw: Math.round(raw * 100) / 100, steady: Boolean(steady) };
  const keys = Object.keys(notes);
  if (keys.length > 5000) for (const k of keys.slice(0, keys.length - 5000)) delete notes[k];
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(NOTES_FILE, JSON.stringify(notes));
}

async function freeSongs(style, page) {
  const subject = SUBJECTS[style];
  if (!subject) throw Object.assign(new Error('Unknown DJ type'), { status: 400 });
  const rows = 12;
  const pages = freePages.get(style) || 6;
  // page 0 means "start anywhere": a random page among the most-downloaded releases
  const p = page >= 1 ? ((Math.floor(page) - 1) % pages) + 1 : 1 + Math.floor(Math.random() * Math.min(pages, 10));
  // most-downloaded releases first; "no derivatives" licences are left out because mixing changes the song
  const q = `collection:netlabels AND mediatype:audio AND subject:(${subject}) AND licenseurl:*creativecommons* AND NOT licenseurl:*nd*`;
  const u = new URL('https://archive.org/advancedsearch.php');
  u.searchParams.set('q', q);
  for (const f of ['identifier', 'title', 'creator', 'licenseurl']) u.searchParams.append('fl[]', f);
  u.searchParams.append('sort[]', 'downloads desc');
  u.searchParams.set('rows', String(rows));
  u.searchParams.set('page', String(p));
  u.searchParams.set('output', 'json');
  const res = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw Object.assign(new Error('The free music library did not answer.'), { status: 502 });
  const found = (await res.json()).response;
  const total = Math.max(1, Math.min(40, Math.ceil((found.numFound || 0) / rows)));
  freePages.set(style, total);
  if (!found.docs.length && p > 1) return freeSongs(style, 1);
  const docs = found.docs.sort(() => Math.random() - 0.5).slice(0, 5);
  const tracks = [];
  let skipped = 0;
  await Promise.all(
    docs.map(async (doc) => {
      try {
        const m = await (await fetch('https://archive.org/metadata/' + encodeURIComponent(doc.identifier), { headers: UA, signal: AbortSignal.timeout(20000) })).json();
        const files = (m.files || []).filter((f) => /\.mp3$/i.test(f.name) && /MP3/i.test(f.format || '') && +f.length >= 150 && +f.length <= 480 && +f.size < 30e6);
        let taken = 0;
        for (const f of files.sort(() => Math.random() - 0.5)) {
          if (taken >= 3) break;
          const id = Buffer.from(doc.identifier + '/' + f.name).toString('base64url').slice(0, 120);
          if (unfit(style, id)) {
            skipped++;
            continue;
          }
          taken++;
          const t = {
            id,
            title: String(f.title || f.name.replace(/\.mp3$/i, '').replace(/_/g, ' ')).slice(0, 60),
            creator: String(f.artist || f.creator || [].concat(doc.creator || 'Unknown artist')[0]).slice(0, 60),
            license: licenseName(doc.licenseurl),
            licenseUrl: doc.licenseurl,
            page: 'https://archive.org/details/' + doc.identifier,
            seconds: Math.round(+f.length),
            known: Boolean(notes[id]), // measured before and found to suit this DJ type
            url: 'https://archive.org/download/' + encodeURIComponent(doc.identifier) + '/' + f.name.split('/').map(encodeURIComponent).join('/'),
          };
          freeIndex.set(id, t);
          tracks.push(t);
        }
      } catch {}
    }),
  );
  return { tracks: tracks.sort(() => Math.random() - 0.5).map(({ url, ...pub }) => pub), page: p, pages: total, skipped };
}

function trimCache() {
  try {
    const files = fs
      .readdirSync(CACHE)
      .filter((f) => f.endsWith('.mp3'))
      .map((f) => {
        const st = fs.statSync(path.join(CACHE, f));
        return { f, size: st.size, at: st.mtimeMs };
      })
      .sort((x, y) => x.at - y.at);
    let total = files.reduce((n, x) => n + x.size, 0);
    while (total > CACHE_LIMIT && files.length > 2) {
      const x = files.shift();
      fs.unlinkSync(path.join(CACHE, x.f));
      total -= x.size;
    }
  } catch {}
}

async function freeAudio(id, res) {
  const t = freeIndex.get(id);
  if (!t) throw Object.assign(new Error('Unknown song'), { status: 404 });
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, id.replace(/[^A-Za-z0-9_-]/g, '') + '.mp3');
  if (!fs.existsSync(file)) {
    const r = await fetch(t.url, { headers: UA, signal: AbortSignal.timeout(90000) });
    if (!r.ok) throw Object.assign(new Error('Could not download this song.'), { status: 502 });
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 40e6 || buf.length < 50000) throw Object.assign(new Error('Song file has an unexpected size.'), { status: 502 });
    fs.writeFileSync(file, buf);
    trimCache();
  } else {
    const now = new Date();
    fs.utimesSync(file, now, now); // used again: keep it in the cache longer
  }
  res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': fs.statSync(file).size });
  fs.createReadStream(file).pipe(res);
}

// ---- The listener's own songs: files they put in the music folder ----
const MUSIC_DIR = path.join(here, 'music');
const AUDIO_TYPES = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.flac': 'audio/flac' };
const BIG_OK = { '.wav': 1, '.flac': 1 }; // these are large for a normal song
const mineIndex = new Map(); // id -> file (only files found by the scan below can be fetched)
const MUSIC_NOTE = `Put your own song files in this folder and choose "My own songs" in the app.

- A file placed directly in this folder is used for every DJ type.
- A file placed in one of the folders (house, techno, trance, psytrance, festival, hiphop, bollywood, pop, afro, dnb, dubstep, hardstyle, lounge, retro, open) is used for that DJ type only.
- File types: mp3, m4a, aac, ogg, opus, wav, flac.

The songs stay on this computer. The app reads them here and does not upload them anywhere.
`;
function setUpMusicFolder() {
  try {
    for (const s of Object.keys(STYLES)) fs.mkdirSync(path.join(MUSIC_DIR, s), { recursive: true });
    const note = path.join(MUSIC_DIR, 'READ ME.txt');
    if (!fs.existsSync(note)) fs.writeFileSync(note, MUSIC_NOTE);
  } catch (e) {
    console.error('[server] could not prepare the music folder:', e.message);
  }
}
function mySongs(style) {
  if (!STYLES[style]) throw Object.assign(new Error('Unknown DJ type'), { status: 400 });
  mineIndex.clear();
  const songs = [];
  const scan = (dir, forStyle) => {
    let items = [];
    try {
      items = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const it of items) {
      const ext = path.extname(it.name).toLowerCase();
      if (!it.isFile() || it.name.startsWith('.') || !AUDIO_TYPES[ext]) continue;
      const file = path.join(dir, it.name);
      const size = fs.statSync(file).size;
      if (size < 50000 || size > (BIG_OK[ext] ? 150e6 : 40e6)) continue;
      const id = Buffer.from(path.relative(MUSIC_DIR, file)).toString('base64url');
      mineIndex.set(id, file);
      const name = it.name.slice(0, -ext.length).replace(/_/g, ' ').replace(/^\d{1,3}[\s.)-]+/, '').trim() || it.name;
      const parts = name.split(' - ');
      songs.push({ id, title: (parts.length === 2 ? parts[1] : name).slice(0, 70), creator: parts.length === 2 ? parts[0].slice(0, 60) : 'Your file', style: forStyle });
    }
  };
  scan(MUSIC_DIR, null);
  for (const s of Object.keys(STYLES)) scan(path.join(MUSIC_DIR, s), s);
  return { songs: songs.filter((x) => !x.style || x.style === style), total: songs.length };
}
function myAudio(id, res) {
  const file = mineIndex.get(id);
  if (!file || !fs.existsSync(file)) throw Object.assign(new Error('Unknown song'), { status: 404 });
  res.writeHead(200, { 'Content-Type': AUDIO_TYPES[path.extname(file).toLowerCase()], 'Content-Length': fs.statSync(file).size });
  fs.createReadStream(file).pipe(res);
}

// ---- Famous songs: public YouTube playlists, played in the browser by YouTube's own player ----
// The server only asks YouTube's public "oEmbed" address for the name of a playlist or a song. No key, nothing downloaded.
const lookups = new Map(); // address -> { at, data }
async function lookUp(address) {
  const hit = lookups.get(address);
  if (hit && Date.now() - hit.at < 12 * 3600e3) return hit.data;
  let data;
  try {
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(address), { headers: UA, signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      const j = await r.json();
      data = { ok: true, title: String(j.title || '').slice(0, 140), by: String(j.author_name || '').slice(0, 80) };
    } else data = { ok: false };
  } catch {
    return { ok: null }; // YouTube could not be reached: not known either way, so it is not remembered
  }
  lookups.set(address, { at: Date.now(), data });
  if (lookups.size > 4000) lookups.delete(lookups.keys().next().value);
  return data;
}
async function famousLists(style) {
  const lists = FAMOUS[style];
  if (!lists) throw Object.assign(new Error('Unknown DJ type'), { status: 400 });
  const out = await Promise.all(
    lists.map(async ([id, name, kind, note]) => {
      // 'unlisted': a playlist made by YouTube Music itself. YouTube's name service does not know these, although they play.
      const o = note === 'unlisted' ? { ok: null } : await lookUp('https://www.youtube.com/playlist?list=' + id);
      return o.ok === false ? null : { id, name, kind, title: o.title || name, by: o.by || (note === 'unlisted' ? 'YouTube Music' : '') };
    }),
  );
  return out.filter(Boolean);
}
// A playlist link the listener pasted. Only the playlist id is taken from it.
async function checkPlaylist(input) {
  const text = String(input || '').trim().slice(0, 500);
  let id = text;
  try {
    const u = new URL(text);
    if (!/(^|\.)youtube\.com$|^youtu\.be$/.test(u.hostname)) throw Object.assign(new Error('That is not a YouTube link.'), { status: 400 });
    id = u.searchParams.get('list') || '';
  } catch (e) {
    if (e.status) throw e;
  }
  if (!/^[A-Za-z0-9_-]{12,64}$/.test(id)) throw Object.assign(new Error('No playlist was found in that link. Open the playlist on YouTube and copy its link.'), { status: 400 });
  const o = await lookUp('https://www.youtube.com/playlist?list=' + id);
  return { id, title: o.title || 'My playlist', by: o.by || '', found: o.ok === true };
}
async function songTitle(v) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(v)) throw Object.assign(new Error('Unknown song'), { status: 400 });
  return lookUp('https://www.youtube.com/watch?v=' + v);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const json = (code, body) => {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  try {
    if (url.pathname === '/api/status') return json(200, { ai: aiReady(), model: MODEL, musicFolder: MUSIC_DIR.replace(process.env.HOME || '\u0000', '~') });
    if (url.pathname === '/api/plan' && req.method === 'POST') {
      if (!aiReady()) return json(200, { ai: false });
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 10000) return json(413, { error: 'Request too large' });
      }
      const plan = await planSet(JSON.parse(body || '{}'));
      return json(200, { ai: true, plan });
    }
    const arg = (k) => url.searchParams.get(k) || '';
    if (url.pathname === '/api/free') return json(200, await freeSongs(arg('style'), Number(arg('page')) || 0));
    if (url.pathname === '/api/free/note') return json(200, { saved: (saveNote(arg('id'), Number(arg('raw')), arg('steady') === '1'), true) });
    if (url.pathname === '/api/audio') return await freeAudio(arg('id'), res);
    if (url.pathname === '/api/mine') return json(200, mySongs(arg('style')));
    if (url.pathname === '/api/mine/audio') return myAudio(arg('id'), res);
    if (url.pathname === '/api/famous') return json(200, { lists: await famousLists(arg('style')) });
    if (url.pathname === '/api/famous/check') return json(200, await checkPlaylist(arg('url')));
    if (url.pathname === '/api/famous/title') return json(200, await songTitle(arg('v')));
    if (req.method !== 'GET') return json(405, { error: 'Method not allowed' });
    const rel = path.normalize(decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    const file = path.join(PUBLIC, rel);
    if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    let message = 'Something went wrong on the server.';
    let status = err.status && err.status >= 400 ? err.status : 500;
    if (err instanceof Anthropic.AuthenticationError) message = 'The Anthropic key was not accepted. Check ANTHROPIC_API_KEY in .env.local.';
    else if (err instanceof Anthropic.RateLimitError) message = 'The AI planner is rate limited right now. The built-in planner is used instead.';
    else if (err instanceof Anthropic.APIError) message = `AI planner error (${err.status}).`;
    else if ([400, 404, 502].includes(err.status)) message = err.message;
    console.error('[server]', err.message);
    json(status, { error: message });
  }
});

setUpMusicFolder();
server.listen(PORT, '127.0.0.1', () => {
  console.log(`AI DJ Console running at http://localhost:${PORT}`);
  console.log(aiReady() ? `AI set planner: ON (${MODEL})` : 'AI set planner: OFF (no ANTHROPIC_API_KEY in .env.local). The built-in planner is used.');
});
