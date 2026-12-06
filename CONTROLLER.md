# AIDJ-X4 browser controller

The default desktop console is a Three.js, fixed-overhead model of our own AIDJ-X4 controller. The previous booth is still available at `?console=original#console`, and the Classic view remains available.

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

Not emulated: real-time stem separation/Part ISO, stem-specific FX, key lock/key sync, continuous scratch/reverse DSP, rekordbox Mix Point Link, hardware input switches, DMX, microphone and separate headphone/booth output routing. Those controls disclose their limitation. Color noise/crush use the original generated-audio bus. YouTube audio cannot be routed through this DSP graph.

Validation: `node tests/controller-audio.test.mjs`. This tests control state and node routing with an audio-node test double; it does not assert perceptual audio quality. Manual browser checks cover rendering and layer switching. Use demo tracks for transport/LED checks when file-picker automation is unavailable.

Reference: https://support.serato.com/hc/en-us/articles/11158556414223-Pioneer-DJ-DDJ-FLX10-Quickstart-Guide

## Clean mixing update
Automatic embedded-song tricks and synthetic transition bridges are disabled. Manual pads and performance buttons remain available. YouTube uses a short volume fade followed by the next song; its single player cannot provide a continuous beat-matched overlap and buffering can leave a gap. Generated compatible tracks use equal-power blends with softened bass swaps; incompatible tracks use a clean fade without scratch/fill/impact samples. Local-controller Auto DJ uses up to eight bars (capped at half the outgoing track length) and equal-power fading, with routing set before the incoming source starts. This local mode does not detect phrases, beat phase or vocal clashes.

Regression checks: `node tests/clean-mixing.test.mjs` and `node tests/controller-audio.test.mjs`. These verify scheduling/routing logic, not perceptual audio quality.
