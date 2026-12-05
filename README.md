# AI DJ Console

A fully automatic DJ. Pick one of fifteen DJ types (or one of nine Goa parties) and the music starts at once.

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

## The fifteen DJ types and their mix
Eight from the start; the last seven (Trance, Psytrance, Dubstep, Hardstyle, Lounge, Retro, Open Format) added on 5 Dec 2026 from the owner's own list of DJ types, with its tempo ranges.

| Type | Tempo (BPM) | Mix |
|---|---|---|
| House | 118 to 128 | 16-bar blend with bass swap |
| Techno | 128 to 140 | 16-bar layering + filter sweep |
| Trance | 130 to 140 | 16-bar blend in key |
| Psytrance (Goa trance, full-on, dark psy) | 138 to 150 | 16-bar bass-swap blend |
| EDM Festival | 126 to 132 | 8-bar build-up into the drop |
| Hip-Hop | 80 to 100 | echo out, scratch, cut on the one |
| Hindi Bollywood (Hindi film + Punjabi) | 92 to 128 | dhol fill, drop on the one |
| English Pop | 98 to 126 | filter, drum fill, drop on the one |
| Afro (Afro house, Afrobeats, Amapiano) | 98 to 124 | 16-bar percussion blend |
| Drum & Bass | 170 to 178 | 24-bar double drop |
| Dubstep | 138 to 142 | 8-bar drop swap |
| Hardstyle | 148 to 156 | 8-bar kick drop switch |
| Lounge (chill-out, downtempo) | 88 to 116 | slow, gentle 16-bar blend |
| Retro (70s to 2000s) | 108 to 132 | 16-bar disco blend |
| Open Format (many kinds of music in one set) | 86 to 128 | quick cut |

Internal ids (also the `music/` folder names): `house techno trance psytrance festival hiphop bollywood pop afro dnb dubstep hardstyle lounge retro open`.

## Goa parties (one tap)
Nine Goa events from the owner's list (`GOA` in `styles.js`). One tap picks the DJ type, the atmosphere and, with famous songs, a playlist that suits the event; the Destination wedding also puts the Wedding DJ on the mic.

| Event | DJ type, atmosphere |
|---|---|
| Luxury beach club | Afro, Sunset |
| Sunset beach party | House, Sunset |
| Underground nightclub | Techno, Dark Warehouse |
| Late-night rave | Psytrance, Dark Warehouse |
| Luxury resort | Lounge, Sunset |
| Destination wedding | Hindi Bollywood, Peak Time, Wedding DJ |
| Pool party | House, Sunset |
| Large music festival | EDM Festival, Peak Time |
| Premium private party | Techno, Club Night |

## The four kinds of music ("Choose the music")
1. **Famous songs** (the starting choice). Played by YouTube's own embedded player, which is the screen in the middle of the console. Nothing is downloaded, recorded or analysed, and adverts are left alone. The AI DJ picks the playlist, shuffles it, **works each song while it plays** and **mixes from song to song** (see "The DJ moves" and "How the AI DJ mixes famous songs" below).
   - Playlists per DJ type are in `public/js/famous-lists.js` (104 lists, each opened in a real player on 5 Dec 2026; the first of a type is its default; `'trending'` marks a chart list; `'unlisted'` marks a YouTube Music auto-list that the title check cannot see).
   - "Use your own playlist" accepts any public YouTube or YouTube Music playlist link.
   - "How long each song plays": DJ pace (House and Techno 3 minutes, Afro 2½, EDM Festival and Drum & Bass 2, Hip-Hop, Bollywood and Pop 1½), every song in full, or quick (75 seconds).
   - A song that is not allowed to play outside YouTube is skipped by itself.
2. **AI-generated music.** Every sound is made live in the browser (Web Audio) and truly beat-mixed. Atmospheres (Sunset, Club Night, Peak Time, Dark Warehouse) apply here.
3. **Free songs to mix.** Creative Commons releases from the Internet Archive netlabels collection (no key, no cost; "no derivatives" licences left out). The server downloads the MP3 into `cache/` (kept under 400 MB, oldest removed first), the browser measures tempo and first beat, and songs whose tempo does not suit the DJ type, or that have no steady beat, are left out. What was measured is remembered in `cache/analysis.json`. Artist and licence show in the set list.
4. **My own songs.** Song files the owner already has: added with the button on the page (kept until the page is closed) or put in `music/` (used for every DJ type) or `music/<type>/` (that type only). mp3, m4a, aac, ogg, opus, wav, flac. They never leave this computer. A song with no steady beat is switched in with a drum fill instead of a blend.

Real songs (3 and 4) are mixed by tempo only, not by musical key (their key is measured only for the Hybrid DJ's bass and lead, see "Hybrid DJ").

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

**DJ jobs** (same options panel, from the owner's list of DJ professions, 5 Dec 2026):

| Job | What it does |
|---|---|
| Club DJ | long smooth blends, songs play longer, few tricks: the floor never stops |
| Wedding DJ | the DJ is also the MC: announcements to the floor ("Everybody on the dance floor for ...!"), crowd favourites, quick changes, the air horn on the drop |
| Radio DJ | says the name of every song as it starts ("That was ... Next up, ..."), plays songs nearly whole, a short jingle between them |
| Turntablist | scratches, fader cuts, spin-backs and brake stops; songs are cut short |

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
Deck A and Deck B take turns: one shows the song on air, the other the next song, cued. In famous mode the middle knobs show VOL A, AI BEAT, AI FX and VOL B, and the crossfader follows the real volume. Everything shown is real: the song's time, the volume the app has set, and the AI's own sound. Under the decks are twenty-two **DJ pads** in four rows (see "The DJ pads" below), the DJ moves row and the Hybrid DJ row. The DJ-type buttons inside the console change the DJ type without scrolling, a click on a DJ card scrolls to the console, and the top bar has a "DJ console" button. When the window is too short to show the console from its heading down to the last row of pads, the page scrolls so that the decks sit at the top and the decks and all the pads are seen together (`showConsole` in `app.js`).

## The page (redesigned 5 Dec: "neon AI control room")
Owner: "Put the console on the hero section with play music and the rest of the things below ... make sure the whole page looks totally AI-generated ... professional, high-voltage." The console itself is unchanged.
- **Top**: a floating glass navigation bar (Console, DJ types, Music, AI brain, Profile; it marks the section on screen) with a LIVE sign that lights while music plays. The hero: a headline that resolves out of random characters, Start the music, five counters (15 DJ types, 9 Goa parties, 4 kinds of music, 22 pads, 6 moves), then the console in a frame with a turning light edge.
- **Below**: 01 DJ types (with the Goa parties), 02 Music, 03 AI brain (four steps of how the AI DJ works, then its live log and the set list), 04 DJ profile, and a footer with a large faded wordmark.
- **Backdrop**: a neural network of glowing points and lines that pulses with the BPM and reaches for the pointer (`public/js/ambient.js`, about 30 frames a second, stops in a hidden tab), a grid, film grain, a glow that follows the pointer, and the existing spectrum ring. Colours follow the DJ type. Sections slide in as you scroll; all motion stops for people who ask their computer for less motion.
- 6 Dec, ideas from 21st.dev's dark hero designs: a NEW badge (it also shows the live status), the console rising out of a glowing planet-edge horizon in the DJ type's colours, and a moving strip under the console of every DJ type with the legends it is modelled on (pauses when the pointer is on it).
- Files: `public/theme.css` (loaded after `style.css`, which still holds the console's own styles) and `public/js/ambient.js` (reads the page only; it never touches the DJ).

## The 3D console (the starting view on a computer)
The console is drawn as a real club booth in 3D (`public/js/console3d.js`, three.js r186 copied into `public/vendor/three`, MIT). "Classic view" in the console's top row switches back to the flat console; the choice is remembered. On a phone (window under 760 px wide) the classic console is the starting view, because the booth is small there.
- **The gear: one all-in-one unit** (6 Dec, owner sent a picture of a club all-in-one player: "make 3d console look like this"; chose "All on one unit"), drawn 1.3 times life size (about 720 x 420 mm real). Like the picture: two decks, each with a raised strip behind it (three knobs, the "AI DJ" / "AIO-15" print), a big jog wheel with a lit round display, a light ring and a coloured light round its edge, IN / OUT and loop buttons along the top, SHIFT, a big orange CUE and a green PLAY / PAUSE, a TEMPO fader, four blue mode buttons and **eight glowing pads** (dark rubber, coloured light round the edge); a raised **centre screen** with both decks' waveforms scrolling past a playhead, two song boxes (name, BPM, ON AIR / CUED, the whole song) and a status line; a **two-channel mixer** (TRIM, HI, MID, LOW and CUE per channel, channel faders, LED meters in the middle, crossfader), SOUND COLOR FX (FILTER, NOISE, ECHO, PITCH) and HEADPHONES on the left, MASTER, the BEAT FX screen, AUTO / TAP, BRASS LEVEL, REC and MIX NOW on the right. Nothing else on the desk except headphones and cables. No brand names or logos.
- **Pad pages**: the four mode buttons over each deck's pads choose what its eight pads do. Left deck: HORNS & FX (air horn, siren, laser, whistle, scratch, rewind, trumpet, fanfare), BUILD & DROP (riser, sweep down, drum fill, kick roll, hat roll, boom, baraat, tutari), HEAVY (808 drop, deep horn, wobble, hard kicks, log drum, phonk bell), DJ MOVES. Right deck: DJ MOVES (first), LIVE PARTS (the four Hybrid instruments, LIVE ON / OFF, AI / YOU; shown by itself when Hybrid is switched on), KEYS (the eight notes), BRASS. A mode button blinks when a pad on a page that is not on show is playing. All 22 pads, 6 moves, 4 instruments and 8 notes are reachable; the keyboard keys play them whatever page is on show.
- **Every control works** (6 Dec, owner: "Make sure all the buttons are functional"). Pads, pages, SHIFT, CUE (mix now), PLAY / PAUSE, MIX NOW, REC, MASTER and BRASS LEVEL as before. New: per deck, the strip knobs ECHO, FILTER (left low-pass, right high-pass) and REVERB; buttons LOOP ROLL, CHOP, RELOAD, BREAK, CUT and BUILD (the DJ moves; on music other than famous songs they play the nearest DJ sound), STOP FX (stops every pad sound), NEXT (mix now), VOICE (DJ voice on / off), QUANTIZE (pads wait for the beat, or sound at once); TEMPO (+/- 8 % for the AI's own music, beats and live instruments); the jog wheel (click = scratch, drag = back or forward in a YouTube song, a second for every 12 px). Mixer: TRIM, HI, MID, LOW per channel (all the way down cuts the band out), the ON buttons (channel on / off), the channel faders, the crossfader (middle = both decks), COLOR with FILTER, NOISE, ECHO and CRUSH, LEVELS (PADS = the pads and the AI DJ's own sounds, LIVE = the Hybrid instruments), BEAT FX (the arrows choose a DJ move, GO plays it, AUTO = the AI DJ's own moves on / off). Drag knobs and faders up or down (the crossfader sideways); double-click one to reset it. The sound shaping works on the engine's own sound (AI music, free songs, your own songs, beats, pads, instruments): YouTube does not let a page change a song's sound, so for famous songs only the live channel's fader, the crossfader and ON turn the song up or down (`fam.setUser`). In the engine: `engine.userSet(key, v)`, `setColour(type)`, `quantize`, `tempoMul`; each deck has a `user` strip after the AI's own mix, and the colour FX sit before the compressor. All neutral until touched. All keyboard keys work as before. Hovering shows each control's name.
- **What moves by itself**: the jog wheels turn with the song, the screens show the song, its state, a scrolling waveform and the whole song with the playhead (the waveform is drawn from the song's name: YouTube's sound cannot be read), the knobs, faders and crossfader follow the mix, the meters and the beat lights follow the beat, pads light when their sound plays.
- **Modelled in Blender** (5 Dec, owner: "Show me only the DJ console. Make it look more real and attractive", "use my 3D skills"): `tools/blender/build_console.py` builds the unit bodies (bevelled, with a plinth and side vents), the desk (walnut slatted front, leather armrest with stitching, logo plate, LED strip, aluminium kick strip) and every part: knurled knobs with a rubber skirt and brushed cap, dished pads, round and square buttons, saddle fader caps, piano keys, chrome jog bezel with a grooved platter. It also builds cables from the back of each unit (lying on the desk and dropping over its back edge) and DJ headphones with a coiled cord behind the sampler. With `--bake`, `tools/blender/bake_details.py` uses Blender's photo-real renderer (Cycles, on the Mac's graphics chip) to bake real detail into textures inside the model: soft shadows where things meet (units on the desk, slats against the panel, the armrest's folds), walnut grain on the slats, leather grain on the armrest, a satin finish on the desk top and a fine speckle on the units' shells. All procedural, nothing downloaded. Since 6 Dec the body is one all-in-one unit (`UNITS["AIO"]`, raised strips and screen housing from `AIO`, `AIO_SCALE` 1.3, which the page uses too). Result: `public/models/console-v003.glb` (about 2.5 MB, WebP textures). Rebuild (about 1-2 minutes): `blender --background --factory-startup --python tools/blender/build_console.py -- --blend tools/blender/console-v003.blend --glb public/models/console-v003.glb --bake --allow-overwrite` (add `--render <folder>` for check pictures). The `.blend` and the PNG textures in `tools/blender/tex/` are not kept in git. The page loads the model with three.js's glTF loader (`public/vendor/three/addons/loaders/`) and swaps each part in by name; if the model cannot load, the same console is drawn from simple shapes. The `.blend` file is not kept in git.
- **No stage**: a dark studio backdrop with a soft glow in the DJ type's colours that breathes with the music, a soft studio light from above with shadows, two coloured rim lights that pulse on the beat, the LED strip under the desk in the DJ type's colour, and studio reflections. YouTube's player is a flat screen centred above the gear (at least 200 px high); the view moves down by itself so the top of the centre screen always sits just under it, and steps back if the front of the unit would leave the view. The DJ type is in **animated 3D letters** on the logo plate at the front of the desk (Bebas Neue, SIL Open Font Licence, converted with `tools/make_font.py` in Blender; the licence is in `public/fonts/`); they bounce in a wave on every beat.
- **Turning the view**: drag the room (a little left/right and up/down), double-click to reset.
- **Finish** (5 Dec, owner: "make it look more fine-finished"): smooth edges (multisampled picture through the glow pass), Retina sharpness (up to 2x), face plates with brushed-metal grain, a printed border, aluminium trim and corner screws, pads in dark recessed wells with names printed on top only, knurled knob grips, metal lips on fader slots, glass on the screens, soft shadows under each unit, an aluminium edge on the table. The plates used to sit 3 mm inside the bodies (the bodies' rounded bevel raises their top): `topOf` now adds `BEVEL`.
- **Smooth on slower computers**: if frames take too long it draws fewer pixels, then drops the glow, then the shadows. It stops drawing while the console is off screen or the tab is hidden.
- Nothing in the 3D view makes sound or decisions: it calls the same functions as the classic console (`window.__dj.ui`) and reads what the classic console shows, which keeps running hidden.

## The DJ pads
Twenty-two pads the owner plays by hand over whatever is on. They work with every kind of music, light up while their sound plays (also when the AI DJ uses that sound itself), and can be played from the keyboard: the three letter rows, left to right, and the rest of the bottom row for the brass. A key does nothing while a text box is being typed in, or while the YouTube video itself has been clicked (click the console once to get the keys back).

| Row | Pads (key) |
|---|---|
| Horns & FX | Air horn (Q), Siren (W), Laser (E), Whistle (R), Scratch (T), Rewind (Y) |
| Build & drop | Riser (A), Sweep down (S), Drum fill (D), Kick roll (F), Hat roll (G), Boom (H) |
| Heavy | 808 drop (Z), Deep horn (X), Wobble bass (C), Hard kicks (V), Log drum (B), Phonk bell (N) |
| Brass | Trumpet (M), Fanfare (,), Baraat band (.), Tutari (/), and the "Horn & brass level" slider (0 to 150 %, remembered) |

**How a pad plays** (since 5 Dec 2026, after the owner said the pads were badly linked to the music; research in `reports/DJ air horn and trumpet use.md`, on how DJ samplers do it):
- A pad sounds the moment it is **pressed down**, not when it is let go.
- With a beat running (AI-generated music, real songs being beat-mixed, the AI DJ's own beat between famous songs) it **waits for the next beat**, and flashes until then; pressed up to 70 ms after a beat it plays at once (`padTime` in `engine.js`). Over a famous song on its own there is no beat the app can know, so the pad plays at once. The wait is worked out in the sound engine's own time: the pad and the music reach the speakers with the same delay, so it lands on the beat on any speakers, Bluetooth included.
- **Air horn and Trumpet sound while held**: a tap is a short blast (0.14 s), a hold a long one, quick taps a salute. Quick taps on the Trumpet walk a little riff (key note, key note, fifth, then the octave ripped up to). A pad that is never let go stops after 4 s.
- A **second press restarts** the pad's sound (the old one fades out within a few milliseconds). **One horn, one hit and one riser at a time**: the Air horn and the four brass pads cut each other off, and a Boom or an 808 drop cuts off a riser.
- **Shift and a pad** (click or key) stops its sound at once, echo and all.
- The first sound a page makes waits while the speakers start up (the engine's clock stood still for about 0.7 s in tests). The sound engine therefore starts on the first click or key anywhere on the page, and a horn held during that wait still gets the length it was held for, only later.
- On a phone a long press holds the horn; the browser's long-press menu is switched off on the pads.

- **Siren** a dub siren with echo. **Laser** three falling shots. **Whistle** a party whistle, short-short-long. **Sweep down** the opposite of a riser, for the moment after a drop. **Kick roll** one bar of kicks that double in speed. **Hat roll** one bar of trap hi-hat rolls.
- **808 drop** a long distorted sub-bass note that punches and falls. **Deep horn** the huge low brass hit of film trailers and big-room drops. **Wobble bass** one bar of dubstep-style growl. **Hard kicks** one bar of distorted hard-techno kicks with the off-beat rumble. **Log drum** one bar of the amapiano bass drum. **Phonk bell** one bar of the drift-phonk cowbell line.
- Pads that last one bar (the rolls, Wobble bass, Hard kicks, Log drum, Phonk bell, Drum fill) follow the tempo, and every pad starts on the beat grid while an AI beat is running.
- The pitched pads (Deep horn, Wobble bass, Log drum, Phonk bell) play in the key of the AI track or AI beat that is on (`padKey` in `engine.js`). Over a famous song they play in F minor, because the app may not analyse YouTube's sound and so cannot know the song's key: they can sound off-key against some songs.
- Each pad's loudness is one number in `PAD_GAIN` (`engine.js`), set by measurement so that all of them read about the same in the engine's meter (0.12 to 0.15, with the whistle and hat roll a little lower because the ear is sharper up there).
- The heavy pads are built with overtones (a clipper, an octave-up layer) on purpose: a pure sub-bass note is silent on laptop speakers. Measured level of the part of each sound above 140 Hz: 808 drop 0.07, Deep horn 0.09, Wobble 0.11, Log drum 0.07, against 0.02 for the old Boom (whole sounds read 0.12 to 0.15).

## The air horn and the brass
Rebuilt on 5 Dec 2026 from deep research (`reports/DJ air horn and trumpet use.md`, notes in `research_notes/DJ air horn and trumpet use/`). Code: `public/js/horns.js` (mixed into the sound engine).

- **Air horn**: the stadium canister horn, not a chord. One bright, steady tone near 415 Hz with 24 overtones measured from free recordings (their phases set so the peaks stay low), three layers a few cents apart, a fast attack (12 to 22 ms), a flat sustain that drifts up a little, and a clean stop. Low cut at 250 Hz, a lift at 2.8 kHz. With AI music in a known key it tunes to the key note or fifth nearest 415 Hz. The old horn (a three-note saw chord) is gone.
- **Its echo** follows the moment: with a beat running, repeats in time with the beat; over a famous song at full volume, a short slap (90 to 140 ms) that cannot stumble against a beat nobody knows; over a quiet or cut song, long repeats (350 to 450 ms). Filters sit inside the echo, so every repeat is darker and thinner.
- **Trumpet**: two saw waves a few cents apart through filters that open with the attack, a start slightly flat that settles, late vibrato, a fall at the end of a long held note, a rip up to the riff's top note.
- **Fanfare**: a trumpet call (three quick notes and a long one) with a band under it.
- **Baraat band**: an original march riff on brass with a dhol, after the band that leads the groom in at Indian weddings.
- **Tutari**: Maharashtra's long horn. No tune: two long, raw blasts that slide up into the note, then silence.
- **Loudness**, measured 5 Dec 2026 against the AI music's usual level (house, -9.3 dB where it was measured): a held air horn about 2 dB under the music, a held trumpet note and the tutari about 3 dB under, fanfare and baraat band level with a held note (`BRASS_GAIN` in `horns.js`). The research's rule: a horn should peak no louder than the record and cut through with its tone. Worst case measured: AI music, baraat band, horn salute, boom and 808 drop at once peaked at 0.90 after the limiter (0.1 dB of limiting).

**The AI DJ and the horn** (famous songs, `moves.js`):
- The horn only on moments the DJ makes itself: the drop of its build-up, a reload, a cut between songs, and straight after its own shout ("Make some noise!", then the horn the moment the voice ends). Never into the middle of a song. With the DJ voice off, no horn after a shout.
- How many horns one song may get: none in House, Techno, Trance, Psytrance and Lounge; two in Hip-Hop, Open Format, Bollywood and Drum & Bass; one in EDM Festival (on the drop only), Afro, Pop, Retro, Dubstep and Hardstyle. One more with the Party MC and the Wedding DJ. Three on dancehall titles; at most one on Punjabi and bhangra titles and on titles that already carry sirens or horns; none on unplugged, lo-fi, slowed, romantic, sad, bhajan, aarti and vidai songs. At least 25 s between two horns, and never the same pattern (one blast, salute, long) twice running.
- **Brass entrances**: at most one song in three comes in with brass over the AI DJ's beat, once the old song is out (in place of the drum fill). Bollywood and wedding sets: the baraat band (45 % of the songs where it is allowed). Songs from Maharashtra (titles such as Zingaat, Morya, Ajay-Atul, Lavani): the tutari (80 %). EDM Festival and the Party MC: the fanfare (35 %). Open Format, Hip-Hop and Retro: the fanfare (20 %). A brass call before a song cannot clash with a key nobody knows.

## Hybrid DJ (live instruments)
From the owner's list ("Hybrid DJ: decks, software and live instruments"), 5 Dec 2026. "Live: ON" in the Hybrid DJ row adds four instruments played live on the music's clock: a drum machine (claps & hats, ride & rim, full kit), a bass synth (off-beat pulse, acid line, rolling), a lead synth (arpeggio in eighths or sixteenths, chord stabs) and percussion (dhol, hand drums or metal, after the DJ type; light, groove, full).
- **Who plays them**: the AI DJ (it brings them in and out every eight bars and at each new part of the track) or you: keys 7 to 0 bring each instrument in and step through its three patterns, then out; notes on J K L ; U I O P in the key of the music. Clicking an instrument takes over from the AI.
- **AI-generated music**: on the beat and in the track's key.
- **Free songs and your own songs**: on the song's beat (its speed is locked to the engine's clock); the bass and the lead wait until the song's key is found (`detectKey`, measured in slices so the music never stutters). No key found: rhythm only.
- **Famous songs**: YouTube's sound cannot be measured, so the instruments never play over a famous song. They jam with the AI DJ's beat between two songs (four bars after the cut). The bass and the lead wait for the cut, because before it the old song is still heard, in a key nobody knows.
- **Loudness**, measured 5 Dec 2026 (`HY_LEVEL` in `engine.js`): all four together about 6 dB under the music, so they add to it without covering it.

## What is not built, on purpose
Downloading commercial songs from YouTube, Spotify or similar sites. Famous songs are only ever played inside YouTube's own player.

## Claude set planner (optional, costs money)
Copy `.env.local.example` to `.env.local` and paste the Anthropic key. With a key, Claude plans 8 AI-generated tracks at a time (titles, tempo, key, energy, a DJ note). Without a key the built-in planner is used and nothing is spent. Default model `claude-opus-5-5`; set `DJ_MODEL=claude-haiku-5-5` for the cheapest. The "Use Claude" switch in the top bar turns it off. Not yet tested with a real key.

## Files
- `public/js/styles.js`  the fifteen DJ profiles, four atmospheres and nine Goa parties
- `public/js/engine.js`  music recipes, synth voices, two decks, the six transitions, the famous-song mix (`makeBridge`, `bridge`), the pads, tempo detection for real songs
- `public/js/famous.js`  the YouTube player for famous songs, the opening and the song-to-song mix (`start`, `handover`), and the player controls the moves use (`steady`, `setLevel`, `setRate`, `seek`)
- `public/js/moves.js`   the DJ moves on a famous song, the ways out of a song, the five styles and four DJ jobs, the DJ voice, and when the AI DJ uses the horn and the brass
- `public/js/horns.js`   the air horn, trumpet, fanfare, baraat band and tutari, their echo, and hold-to-play
- `public/js/console3d.js`  the 3D booth, its controls and the studio lights (see "The 3D console")
- `tools/blender/build_console.py`, `tools/blender/bake_details.py`, `public/models/console-v003.glb`  the Blender model of the gear and desk, its baked detail, and how it is built
- `public/vendor/three/`, `public/fonts/`, `tools/make_font.py`  three.js (MIT), the 3D font (OFL) and how it was made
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
- The first time a page makes a sound, the sound engine's clock stands still while the speakers start up (about 0.7 s measured in the test browser), even though the engine reports "running". Anything scheduled then is heard late. Start the engine on the first click anywhere, and measure how long a pad is held on the page's own clock (`grip` in `Engine.pad`).
- Beat-snap pads in the engine's own time, not in "what is heard now": the pad and the music reach the speakers with the same delay, so a pad scheduled on a beat is heard on it. Measuring lateness from the heard sound put late taps a quarter of a second off the beat on Bluetooth speakers.
- `AudioParam.value` read while a ramp is scheduled returns the value now, not the future one: keep the numbers a ramp starts from yourself (the trumpet's fall).
- YouTube player, measured 5 Dec: `getVolume()` reports a new volume about 60 ms after `setVolume()` (read it later in tests); a jump with `seekTo` costs about 80 to 100 ms of silence, and the player reports BUFFERING for about 280 ms after it; `setPlaybackRate` takes effect at once (steps 0.25 to 2; not every video offers them, so check `getAvailablePlaybackRates`). A sound the DJ schedules for "beat b" is heard at the engine's time plus its output latency: `hands()` in `moves.js` adds it, so the fader moves line up with the AI's sounds.
- Every move has its own volume in the sound engine (`engine.bus()`), so a move that is called off can silence all of its sounds at once (`engine.hush`). A fade that runs on its own (not awaited) must check that its move is still on before its last step, or it can change the volume after the mix has taken over.

- 3D view: a remainder (`%`) of a negative number is negative in JavaScript. The letter wave used one and blew some letters up to 1.6 times their size, glowing white. Wrap it (`((x % 1) + 1) % 1`).
- 3D view: when the console's beat lights steer the light show, keep the beat count going up (the bar number plus the light), not just 0 to 3, or the patterns that change every eight beats never change.

## Not built yet
- AI-generated audio tracks with vocals (ElevenLabs Music, Stable Audio, Lyria): all paid per track.
- Mixing real songs by key (the key is measured only for the Hybrid DJ's bass and lead).
