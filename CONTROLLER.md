# AIDJ-X4 browser controller

The default desktop console is a Three.js, fixed-overhead model of our own AIDJ-X4 controller. The Classic view remains available (phones start in it). The old 3D booth (console3d.js) was removed on 6 Dec 2026.

Four independent Web Audio file decks use channel order 3 / 1 / 2 / 4. A=1, B=2, C=3, D=4. Left deck switches A/C and right switches B/D. The demo loader creates four original synthesized loops locally, without network or file-picker access.

Supported: independent transport, temporary/hot/memory cues, loop points and 4-beat loops, beat jumps, playback-rate tempo, rate sync, EQ, trim, filters, channel faders, crossfader with A/THRU/B assignment, echo/reverb/filter Beat FX, and sampler banks. BPM is entered manually for loaded files. Jog drag seeks; it is not a continuous vinyl scratch DSP implementation.

Automation calls the same API as the UI:

```js
await window.__dj.controller.command('play', 'C');
await window.__dj.controller.command('set', 'A', { key: 'C-low', value: 0.5 });
await window.__dj.controller.command('loop', 'C', 4);
window.__dj.controller.state();
```

The local Auto DJ performs one paired-deck end transition. This is deterministic automation, not a model-driven planner. Existing AI set playback remains available from the top transport; the new local deck commands are not connected to the server's model planner.

Every control works (6 Dec 2026). Channels 1 and 2 start on the **AI set** (the top Play button); AI / FILES above a channel switches its deck to files (loading a file or the demo does it too). On the AI set (`public/js/controller-ai.js`): PLAY, CUE (saves, then returns to a cue point), IN / OUT / RELOOP (real loops in a famous song, by seeking), CUE / LOOP CALL (halve / double a loop, else previous / next cue), 4 BEAT JUMP, HOT CUE pads (per song), BEAT JUMP pads, PAD FX pads = the AI DJ moves, SAMPLER pads, jog (scratch sound + move), TEMPO / SYNC / RESET (YouTube's nearest speed), mix point ◀ ▶ (when the AI mixes to the next song, via `cur.mixOver` in famous.js) and LINK (mix now), DRUMS / INST (AI drum machine / lead synth), VOCAL (AI DJ voice), KEY (live instruments, in key), PART ISO (live instruments in / out), REVERSE (rewind sound). The channel fader, crossfader and CUE set the famous song's volume (`fam.setUser`). On files (`controller-audio.js`): parts and PART ISO split by frequency (DRUMS <200 Hz and >6 kHz, VOCAL 300 Hz-3 kHz, INST the rest), FX PART SELECT filters the beat-FX send, KEY matches the paired deck's key by pitch (changes speed too, max 3 semitones), REVERSE plays a reversed copy while held (SLIP returns to the running position), SPACE (reverb + high-pass) and PITCH (±7 semitones, speed too) colour FX, INPUT on / off for channels 3 and 4. Mixer: channel CUE = pre-listen (cued channels up front, others at MIXING, LEVEL boosts; one output in a browser), master CUE clears, MIC uses the computer's microphone (MIC LEVEL, MIC ECHO, HI, LOW; headphones advised), VOICE LEVEL = the AI DJ's voice. YouTube's sound itself cannot be processed (EQ / filters / effects on famous songs work on the AI's own sounds only).

Validation: `node --test tests/controller-audio.test.mjs tests/controller-extras.test.mjs tests/clean-mixing.test.mjs`. This tests control state and node routing with an audio-node test double; it does not assert perceptual audio quality. Manual browser checks cover rendering and layer switching. Use demo tracks for transport/LED checks when file-picker automation is unavailable.

Reference: https://support.serato.com/hc/en-us/articles/11158556414223-Pioneer-DJ-DDJ-FLX10-Quickstart-Guide

## Clean mixing update
Automatic embedded-song tricks and synthetic transition bridges are disabled. Manual pads and performance buttons remain available. YouTube uses a short volume fade followed by the next song; its single player cannot provide a continuous beat-matched overlap and buffering can leave a gap. Generated compatible tracks use equal-power blends with softened bass swaps; incompatible tracks use a clean fade without scratch/fill/impact samples. Local-controller Auto DJ uses up to eight bars (capped at half the outgoing track length) and equal-power fading, with routing set before the incoming source starts. This local mode does not detect phrases, beat phase or vocal clashes.

Regression checks: `node tests/clean-mixing.test.mjs` and `node tests/controller-audio.test.mjs`. These verify scheduling/routing logic, not perceptual audio quality.
