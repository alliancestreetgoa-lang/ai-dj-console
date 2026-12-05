# AI DJ Console

A fully automatic DJ. Pick one of eight DJ types and the music starts at once.

Live on the web: https://alliancestreetgoa-lang.github.io/ai-dj-console/ (GitHub Pages; see "The website version").

## Run
```
export PATH="$HOME/.local/node/bin:$PATH"
cd ~/ai-dj-console && npm start        # http://localhost:5350
```
Chrome blocks sound until something on the page is clicked, so the music starts on the first click (a DJ card or "Start the music").

## The website version (GitHub Pages)
Every push to `main` publishes the `public` folder to GitHub Pages (`.github/workflows/pages.yml`, about a minute).
The website has no helper server, so the page does that work itself (`public/js/api.js`): it asks YouTube's public name service for playlist and song names, and searches and downloads free songs straight from the Internet Archive (both allow a browser to do this). What it measures about free songs is kept in the browser. Everything works the same as on the Mac, with two exceptions:
- the Claude planner runs only on the Mac (its key must stay secret, so it can never go into a public page); the website uses the built-in planner;
- there is no music folder on a website: "My own songs" uses the songs added with the button, read on the listener's own computer and never uploaded.

On the Mac (`npm start`) the page finds its helper server and uses it, as before. The page decides once, when it opens: on a `github.io` address it never looks for the server.

Kept out of the repository (`.gitignore`): `.env.local` (the key), `cache/` (downloaded songs), `music/` (own songs), and the research notes, reports and handoff notes (`research_notes/`, `reports/`, `docs/`), which stay on the Mac.

## The eight DJ types and their mix
| Type | Mix |
|---|---|
| House | 16-bar blend with bass swap |
| Techno | 16-bar layering + high-pass sweep |
| Hip-Hop | echo out, scratch, cut on the one |
| EDM Festival | 8-bar build-up into the drop |
| Drum & Bass | 24-bar double drop |
| Afro (Afro house, Afrobeats, Amapiano) | 16-bar percussion blend |
| Hindi Bollywood (Hindi film + Punjabi) | dhol fill, drop on the one |
| English Pop | filter, drum fill, drop on the one |

Internal ids (also the `music/` folder names): `house techno hiphop festival dnb afro bollywood pop`.

## The four kinds of music ("Choose the music")
1. **Famous songs** (the starting choice). Played by YouTube's own embedded player, which is the screen in the middle of the console. Nothing is downloaded, recorded or analysed, and adverts are left alone. The AI DJ picks the playlist, shuffles it, **works each song while it plays** and **mixes from song to song** (see "The DJ moves" and "How the AI DJ mixes famous songs" below).
   - Playlists per DJ type are in `public/js/famous-lists.js` (48 lists, each opened in a real player on 5 Dec 2026; the first of a type is its default; `'trending'` marks a chart list; `'unlisted'` marks a YouTube Music auto-list that the title check cannot see).
   - "Use your own playlist" accepts any public YouTube or YouTube Music playlist link.
   - "How long each song plays": DJ pace (House and Techno 3 minutes, Afro 2½, EDM Festival and Drum & Bass 2, Hip-Hop, Bollywood and Pop 1½), every song in full, or quick (75 seconds).
   - A song that is not allowed to play outside YouTube is skipped by itself.
2. **AI-generated music.** Every sound is made live in the browser (Web Audio) and truly beat-mixed. Atmospheres (Sunset, Club Night, Peak Time, Dark Warehouse) apply here.
3. **Free songs to mix.** Creative Commons releases from the Internet Archive netlabels collection (no key, no cost; "no derivatives" licences left out). The server downloads the MP3 into `cache/` (kept under 400 MB, oldest removed first), the browser measures tempo and first beat, and songs whose tempo does not suit the DJ type, or that have no steady beat, are left out. What was measured is remembered in `cache/analysis.json`. Artist and licence show in the set list.
4. **My own songs.** Song files the owner already has: added with the button on the page (kept until the page is closed) or put in `music/` (used for every DJ type) or `music/<type>/` (that type only). mp3, m4a, aac, ogg, opus, wav, flac. They never leave this computer. A song with no steady beat is switched in with a drum fill instead of a blend.

Real songs (3 and 4) are matched by tempo only, not by musical key.

## The DJ moves (famous songs)
Added 5 Dec 2026 after the owner said the famous-song mode felt like "just changing the songs". Built from research on the world's top five DJs (DJ Mag Top 100 DJs 2026: David Guetta, Martin Garrix, Anyma, Alok, Dimitri Vegas & Like Mike) and on DJ technique in general: `reports/Top five DJs mixing techniques.md`, notes in `research_notes/Top five DJs mixing techniques/`. Code: `public/js/moves.js`.

The app may not change or analyse YouTube's sound, so the AI DJ works a famous song with what one deck allows: the volume fader, jumping to a moment of the song, the playing speed (YouTube's own steps, 0.25 to 2), and sounds of its own on top. Only YouTube's documented player functions are used (`setVolume`, `seekTo`, `setPlaybackRate`).

**Moves while a song plays** (the AI DJ chooses them; also buttons in the console, keys 1 to 6):
| Move | What happens |
|---|---|
| Chop (1) | the fader is cut in and out on the beat for one bar; the song slams back in on the one with a boom. The DJ uses it sparingly: it runs on the DJ type's beat, not the song's own, which the app cannot hear |
| Build & drop (2) | riser and a drum roll in the DJ type's own drum (snare, dhol, conga) over the song while it is eased down; half a beat of silence; the song back at full volume with a boom (and the type's drop sound: laser, 808, horn...). Early in a long song the DJ may use the silence to jump ahead, so the drop lands on a later part of the song |
| Cut & fill (3) | the song is cut for a bar (half a bar at slow tempos) under a drum fill, back on the one |
| Loop roll (4) | one beat of the song is played again and again (also half beats at slow tempos) under a riser, then the song runs on. The DJ does it at most twice an hour |
| Reload (5) | 10 to 40 s into a song: rewind sound, the song starts again from the top. The DJ reloads by itself only in drum & bass (where the custom comes from), at most once an hour; the button works everywhere |
| Beat break (6) | the song is cut, the AI's own beat plays alone in the DJ type's groove, a fill, the song is back |
| DJ effect | a pad sound fired by the DJ itself: each DJ type has its own (hip-hop horn, scratch, siren, 808; Afro whistle; festival lasers...). Any one sound at most three times an hour (also the drop sound of build-ups); the boom and the riser are not counted. These effects are the app's own colour: no source shows the top five DJs using them |

**Ways out of a song** (one is chosen at each mix, never the same twice in a row): the DJ type's own beat break (as before), a long blend (twice as long), a build-up whose drop is the next song, a quick cut (one bar of drums), a brake stop (speed 0.75, 0.5, 0.25 with a falling tone), a wind-up (speed 1.25, 1.5, 2 under a drum roll), a loop roll out, an echo out (the song pulses away), a spin-back. When the song is about to end, only ways that fit in the time left are chosen.

**How the AI DJ plays** (options panel, stored): Off, Auto (the DJ type's own habits, the default), or one of five styles built from the research:

| Style | Like | Time a song | What it does most |
|---|---|---|---|
| Hit after hit | David Guetta | 2:40 to 3:20 | smooth blends and build-ups into big drops, a few words on the mic |
| Big drops | Martin Garrix | 2:00 to 3:00, and about one song in four cut after 1:00 to 1:30 | four-bar build-ups with an echo tail before the drop (the song pulses away in quarter beats), echo exits, drop swaps |
| Long journey | Anyma | 2:30 to 3:10 | one song after another, almost nothing on top, slow build-ups, no voice |
| Bass party | Alok | short bursts of 1:00 to 2:00, most songs 2:10 to 3:00, and about one in five a long sing-along of 4:00 to 5:30 | a countdown into the drop, heavy drops (808), beat breaks, "phones up" |
| Party MC | Dimitri Vegas & Like Mike | 1:55 to 2:35, and about one in five cut after about a minute | crowd commands before the drops ("Who is ready to jump?", "One, two, three, jump!"), a move about every 16 s, horns and sirens, quick cuts and wind-ups |

The times per song come from the DJs' measured festival sets (1001Tracklists cue times, Tomorrowland 2025 and 2026), and the limits on reloads, loop rolls and effect sounds from DJ technique sources (reload once a set, loop roll twice, any one sample three times); the moves are the documented habits of each DJ where sources exist, and general DJ technique where they do not (the report says which). Each style (`BOOKS` in `moves.js`; the DJ types' own habits are `TYPE`) sets how often the DJ moves (`gap`), how long a song plays (`secs`, a range: every song gets a different time; kept as a share of the DJ type's pace, so "Quick hits" still shortens it and "Whole songs" still plays songs in full), the length of build-ups, which moves and ways out it prefers, its effects, its shouts, and how much the DJ voice is used.

**DJ voice** (options panel, on by default): short shouts and countdowns ("Three, two, one", "Hands up!", each style its own shouts) in the Mac's own built-in voice (speech synthesis, local voices only, never a network voice). Party MC uses it most, Long journey never.

**Safety rules for moves:** a move starts only while the page is on screen, the song has played steadily for 4 s, its time moves on, its length is known, over a minute and unchanged for 3 s (so an advert, whose song time stands still, is never touched), and there are at least 14 s before the next mix. A move is called off at once, with the volume and speed put back, on Stop, a DJ-type change, a hidden page, a new song, an error, or "Mix now". The deck shows the move's name instead of "on air", its button lights, and every move is written in the log.

## How the AI DJ mixes famous songs
YouTube's rules allow only one of its players to play at a time on a page, and an app may not reshape a video's sound. So two famous songs are never heard over each other. The AI DJ joins them with a beat of its own instead (the DJ type's own recipe below; since 5 Dec it also has other ways out, see "The DJ moves"):
1. **Opening.** The moment a DJ type is chosen, the AI DJ's own beat starts (about four seconds) while YouTube loads, and the first song comes in when the beat ends.
2. **Mix** (at DJ pace, a few seconds before a song would end, or on "Mix now"). The AI's build-up comes in over the song while the song's volume follows a fade curve; at the cut the song is silent and paused; the AI's beat plays alone in the DJ type's groove; a fill; and the next song is asked for a little early so that it starts as the beat ends. If YouTube is slow, the beat carries on for up to four bars.
3. Each DJ type has its own recipe (`BRIDGE` and `FADE` in `engine.js`): House a long fade under hats and a riser, then two bars of house beat; Techno a late fade; Hip-Hop a scratch, a hard cut and a bar of drums; EDM Festival a four-bar snare-roll build-up with the next song as the drop; Drum & Bass a cut into a fast break; Afro a percussion blend; Bollywood dhol in, cut, dhol roll; Pop riser, cut, beat, fill.
4. While famous songs play, everything the engine makes is turned down by half (`YT_LEVEL` in `app.js`) so the AI's beat sits level with YouTube's songs.

Mixes only start while the page is on screen (YouTube asks that a player is visible when a video starts by itself). In a background tab the playlist simply rolls on.

## The console
Deck A and Deck B take turns: one shows the song on air, the other the next song, cued. In famous mode the middle knobs show VOL A, AI BEAT, AI FX and VOL B, and the crossfader follows the real volume. Everything shown is real: the song's time, the volume the app has set, and the AI's own sound. Under the decks are eighteen **DJ pads** in three rows (see "The DJ pads" below). The DJ-type buttons inside the console change the DJ type without scrolling, a click on a DJ card scrolls to the console, and the top bar has a "DJ console" button. When the window is too short to show the console from its heading down to the last row of pads, the page scrolls so that the decks sit at the top and the decks and all the pads are seen together (`showConsole` in `app.js`).

## The DJ pads
Eighteen pads the owner plays by hand over whatever is on. They work with every kind of music, light up while their sound plays (also when the AI DJ uses that sound itself), and can be played from the keyboard: the three letter rows, left to right. A key does nothing while a text box is being typed in, or while the YouTube video itself has been clicked (click the console once to get the keys back).

| Row | Pads (key) |
|---|---|
| Horns & FX | Air horn (Q), Siren (W), Laser (E), Whistle (R), Scratch (T), Rewind (Y) |
| Build & drop | Riser (A), Sweep down (S), Drum fill (D), Kick roll (F), Hat roll (G), Boom (H) |
| Heavy | 808 drop (Z), Deep horn (X), Wobble bass (C), Hard kicks (V), Log drum (B), Phonk bell (N) |

- **Siren** a dub siren with echo. **Laser** three falling shots. **Whistle** a party whistle, short-short-long. **Sweep down** the opposite of a riser, for the moment after a drop. **Kick roll** one bar of kicks that double in speed. **Hat roll** one bar of trap hi-hat rolls.
- **808 drop** a long distorted sub-bass note that punches and falls. **Deep horn** the huge low brass hit of film trailers and big-room drops. **Wobble bass** one bar of dubstep-style growl. **Hard kicks** one bar of distorted hard-techno kicks with the off-beat rumble. **Log drum** one bar of the amapiano bass drum. **Phonk bell** one bar of the drift-phonk cowbell line.
- Pads that last one bar (the rolls, Wobble bass, Hard kicks, Log drum, Phonk bell, Drum fill) follow the tempo, and every pad starts on the beat grid while an AI beat is running.
- The pitched pads (Deep horn, Wobble bass, Log drum, Phonk bell) play in the key of the AI track or AI beat that is on (`padKey` in `engine.js`). Over a famous song they play in F minor, because the app may not analyse YouTube's sound and so cannot know the song's key: they can sound off-key against some songs.
- Each pad's loudness is one number in `PAD_GAIN` (`engine.js`), set by measurement so that all of them read about the same in the engine's meter (0.12 to 0.15, with the whistle and hat roll a little lower because the ear is sharper up there).
- The heavy pads are built with overtones (a clipper, an octave-up layer) on purpose: a pure sub-bass note is silent on laptop speakers. Measured level of the part of each sound above 140 Hz: 808 drop 0.07, Deep horn 0.09, Wobble 0.11, Log drum 0.07, against 0.02 for the old Boom (whole sounds read 0.12 to 0.15).

## What is not built, on purpose
Downloading commercial songs from YouTube, Spotify or similar sites. Famous songs are only ever played inside YouTube's own player.

## Claude set planner (optional, costs money)
Copy `.env.local.example` to `.env.local` and paste the Anthropic key. With a key, Claude plans 8 AI-generated tracks at a time (titles, tempo, key, energy, a DJ note). Without a key the built-in planner is used and nothing is spent. Default model `claude-opus-5-5`; set `DJ_MODEL=claude-haiku-5-5` for the cheapest. The "Use Claude" switch in the top bar turns it off. Not yet tested with a real key.

## Files
- `public/js/styles.js`  the eight DJ profiles and four atmospheres
- `public/js/engine.js`  music recipes, synth voices, two decks, the six transitions, the famous-song mix (`makeBridge`, `bridge`), the pads, tempo detection for real songs
- `public/js/famous.js`  the YouTube player for famous songs, the opening and the song-to-song mix (`start`, `handover`), and the player controls the moves use (`steady`, `setLevel`, `setRate`, `seek`)
- `public/js/moves.js`   the DJ moves on a famous song, the ways out of a song, the five styles and the DJ voice
- `public/js/app.js`     screen, the four kinds of music, song loading, planner calls
- `public/js/famous-lists.js`  the checked YouTube playlists per DJ type (used by the page and the server)
- `public/js/api.js`     the page's helper: the Mac server when it is there, otherwise the same work done in the page (website)
- `server.mjs`           local server on the Mac: `/api/plan`, `/api/free`, `/api/audio`, `/api/mine`, `/api/famous`
- `.github/workflows/pages.yml`  publishes `public/` to GitHub Pages on every push to `main`
- `music/`               the owner's own songs (on the Mac only, never published)
- `reports/`, `research_notes/`, `docs/`  the research behind the profiles and the handoff notes (on the Mac only)

## Lessons worth keeping
- YouTube player: build a **new player for every playlist**. A player handed a second playlist goes on listing the songs of the one before it.
- The embedded player shows at most 200 songs of a playlist.
- Playlists belong to other people and can change or disappear; re-check `public/js/famous-lists.js` now and then by opening each list in the app.
- A DJ type change must never wait for a song still loading for the old type (see the load number in `fillSongs`).
- One-shot sounds (scratch, riser, fill, horn, rewind) measured 12 to 20 dB quieter than a full beat. The pads and the famous-song mix turn them up with `engine.up()`; AI-generated music uses them at their old level.
- YouTube takes 1 to 2.5 seconds to start a song after it is asked for, and sometimes much longer. The mix measures this (`startLag`, `openLag`) and the beat carries on until the song is really heard.
- Test with numbers, not ears: a test browser window, the engine's signal level, the player's state and volume. Nobody has listened to the mixes yet.
- Pads on top of loud AI music went past full scale (measured peaks of 1.1 to 1.9, and 1.2 for six pads at once even with famous songs), which a speaker plays as crackle. A **safety limiter and a soft ceiling** now end the sound chain (`init` in `engine.js`): nothing leaves above 0.93, and below 0.8 nothing changes (single pads and the AI beat measure the same as before). The limiter's own make-up gain (x 1.1034 for this setting, measured offline) is taken back by the gain after it; change the setting and that number must be measured again.
- When judging a bass sound, measure the part a laptop can play (above about 140 Hz), not only the total level.
- YouTube player, measured 5 Dec: `getVolume()` reports a new volume about 60 ms after `setVolume()` (read it later in tests); a jump with `seekTo` costs about 80 to 100 ms of silence, and the player reports BUFFERING for about 280 ms after it; `setPlaybackRate` takes effect at once (steps 0.25 to 2; not every video offers them, so check `getAvailablePlaybackRates`). A sound the DJ schedules for "beat b" is heard at the engine's time plus its output latency: `hands()` in `moves.js` adds it, so the fader moves line up with the AI's sounds.
- Every move has its own volume in the sound engine (`engine.bus()`), so a move that is called off can silence all of its sounds at once (`engine.hush`). A fade that runs on its own (not awaited) must check that its move is still on before its last step, or it can change the volume after the mix has taken over.

## Not built yet
- AI-generated audio tracks with vocals (ElevenLabs Music, Stable Audio, Lyria): all paid per track.
- Key detection for real songs.
