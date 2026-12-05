// Where the page gets what it cannot make itself: the playlists and song names (YouTube), the free songs (Internet
// Archive), the Claude planner and the music folder.
// On the Mac, the small helper server answers (npm start). On a site with no helper server, such as the copy on
// GitHub Pages, the page asks YouTube and the Internet Archive itself: both answer a browser directly. Two things
// need the Mac: the Claude planner (its key must stay secret, so it never goes into a page) and the music folder.
import { FAMOUS } from './famous-lists.js';
import { mixRange, tempoFits } from './engine.js';

let helper = null;
// Is the helper server here? Asked once.
export function onMac() {
  if (/\.github\.io$/.test(location.hostname)) helper ||= Promise.resolve(false); // GitHub Pages: never a helper server
  helper ||= fetch('api/status', { cache: 'no-store' })
    .then((r) => r.ok && /json/.test(r.headers.get('content-type') || ''))
    .catch(() => false);
  return helper;
}

// The same answers as the helper server, so the rest of the page does not care which one gave them.
export async function api(url, init) {
  if (await onMac()) return fetch(url, init);
  const u = new URL(url, location.href);
  const arg = (k) => u.searchParams.get(k) || '';
  const route = u.pathname.slice(u.pathname.lastIndexOf('api/') + 4);
  try {
    if (route === 'status') return answer({ ai: false, web: true });
    if (route === 'plan') return answer({ error: 'The Claude planner runs only in the version on the Mac.' }, 404);
    if (route === 'mine') return answer({ songs: [] }); // no music folder on a website: songs are added with the button
    if (route === 'famous') return answer({ lists: await famousLists(arg('style')) });
    if (route === 'famous/check') return answer(await checkPlaylist(arg('url')));
    if (route === 'famous/title') return answer(await songTitle(arg('v')));
    if (route === 'free') return answer(await freeSongs(arg('style'), Number(arg('page')) || 0));
    if (route === 'free/note') return answer({ saved: (saveNote(arg('id'), Number(arg('raw')), arg('steady') === '1'), true) });
    if (route === 'audio') return await freeAudio(arg('id'));
    return answer({ error: 'Not found' }, 404);
  } catch (e) {
    return answer({ error: e.message || 'Something went wrong.' }, e.status || 500);
  }
}
const answer = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const fail = (message, status) => Object.assign(new Error(message), { status });

// ---- Famous songs: YouTube's public "oEmbed" name service gives the name of a playlist or a song. No key. ----
const lookups = new Map(); // address -> { ok, title, by }
async function lookUp(address) {
  if (lookups.has(address)) return lookups.get(address);
  let data;
  try {
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(address), { signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      const j = await r.json();
      data = { ok: true, title: String(j.title || '').slice(0, 140), by: String(j.author_name || '').slice(0, 80) };
    } else data = { ok: false };
  } catch {
    return { ok: null }; // YouTube could not be reached: not known either way, so it is not remembered
  }
  lookups.set(address, data);
  return data;
}
async function famousLists(style) {
  const lists = FAMOUS[style];
  if (!lists) throw fail('Unknown DJ type', 400);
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
    if (!/(^|\.)youtube\.com$|^youtu\.be$/.test(u.hostname)) throw fail('That is not a YouTube link.', 400);
    id = u.searchParams.get('list') || '';
  } catch (e) {
    if (e.status) throw e;
  }
  if (!/^[A-Za-z0-9_-]{12,64}$/.test(id)) throw fail('No playlist was found in that link. Open the playlist on YouTube and copy its link.', 400);
  const o = await lookUp('https://www.youtube.com/playlist?list=' + id);
  return { id, title: o.title || 'My playlist', by: o.by || '', found: o.ok === true };
}
async function songTitle(v) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(v)) throw fail('Unknown song', 400);
  return lookUp('https://www.youtube.com/watch?v=' + v);
}

// ---- Free songs: Creative Commons releases from the Internet Archive's netlabels collection ----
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
const freeIndex = new Map(); // id -> track (only songs offered here can be fetched)
const freePages = new Map(); // DJ type -> how many pages of results the library has
const licenseName = (u = '') => {
  const m = u.match(/licenses\/([a-z-]+)\/([\d.]+)?/);
  if (m) return 'CC ' + m[1].toUpperCase() + (m[2] ? ' ' + m[2] : '');
  return /publicdomain/.test(u) ? 'Public domain' : 'Creative Commons';
};
const idOf = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 120);

// What the page measured for each free song (tempo, steady beat), kept in this browser, so a song that does not suit
// a DJ type is not downloaded again.
const NOTES_KEY = 'dj.freeNotes';
let notes = {};
try {
  notes = JSON.parse(localStorage.getItem(NOTES_KEY) || '{}') || {};
} catch {}
const unfit = (style, id) => {
  const n = notes[id];
  return Boolean(n) && (!n.steady || !tempoFits(mixRange(style), n.raw));
};
function saveNote(id, raw, steady) {
  if (!freeIndex.has(id) || !(raw >= 40 && raw <= 240)) throw fail('Unknown song', 404);
  notes[id] = { raw: Math.round(raw * 100) / 100, steady: Boolean(steady) };
  const keys = Object.keys(notes);
  if (keys.length > 3000) for (const k of keys.slice(0, keys.length - 3000)) delete notes[k];
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  } catch {}
}

async function freeSongs(style, page) {
  const subject = SUBJECTS[style];
  if (!subject) throw fail('Unknown DJ type', 400);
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
  let res;
  try {
    res = await fetch(u, { signal: AbortSignal.timeout(20000) });
  } catch {
    throw fail('The free music library did not answer.', 502);
  }
  if (!res.ok) throw fail('The free music library did not answer.', 502);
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
        const m = await (await fetch('https://archive.org/metadata/' + encodeURIComponent(doc.identifier), { signal: AbortSignal.timeout(20000) })).json();
        const files = (m.files || []).filter((f) => /\.mp3$/i.test(f.name) && /MP3/i.test(f.format || '') && +f.length >= 150 && +f.length <= 480 && +f.size < 30e6);
        let taken = 0;
        for (const f of files.sort(() => Math.random() - 0.5)) {
          if (taken >= 3) break;
          const id = idOf(doc.identifier + '/' + f.name);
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
// The song file itself, straight from the Internet Archive (it allows a browser to read it).
async function freeAudio(id) {
  const t = freeIndex.get(id);
  if (!t) return answer({ error: 'Unknown song' }, 404);
  try {
    return await fetch(t.url, { signal: AbortSignal.timeout(90000) });
  } catch {
    return answer({ error: 'The song could not be downloaded.' }, 502);
  }
}
