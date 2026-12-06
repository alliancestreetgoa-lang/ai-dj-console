// Original synthesized performance phrases, inspired by current genre trends.
// No downloaded samples, artist recordings or stem extraction.
export const TREND_PADS = [
  ['ukgbass', 'UKG Bass', '[', '1 bar · swung garage bass with a sliding sub'],
  ['afroperc', 'Afro Perc', ']', '1 bar · shakers, congas and off-beat accents'],
  ['junglebreak', 'Jungle Break', '\\', '1 bar · original chopped drum pattern with ghost snares'],
  ['ravestab', 'Rave Stab', '-', '2 beats · bright layered chord hits'],
  ['frenchchop', 'French Chop', '=', '1 bar · filtered disco-style chord chops'],
  ['hyperzap', 'Hyper Zap', '`', '1 beat · pitched digital blips and a noise tail'],
];
export const TREND_IDS = new Set(TREND_PADS.map(([id]) => id));
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

// Called inside Engine.shot(), so retriggering and Shift-to-stop share the
// existing per-pad voice bus. All events are scheduled on the audio clock.
export function playTrendPad(engine, name, t, sd) {
  if (!TREND_IDS.has(name)) return false;
  const e = engine;
  const steps = name === 'ravestab' ? 8 : name === 'hyperzap' ? 4 : 16;
  const out = e.up(1.35);
  const key = e.padKey();
  e.mark(name, t, steps * sd + 0.12);
  const at = step => t + step * sd;
  if (name === 'ukgbass') {
    for (const [step, degree, length] of [[0, 0, 2], [3.3, 0, 1], [6, 4, 2], [9.3, 2, 1], [12, 0, 2], [15, -1, .65]]) {
      const f = hz(36 + key(degree));
      const filter = e.filt(at(step), out, 380, 1.4, 1900, sd * .8);
      e.osc(at(step), filter, 'square', f * 2, sd * length, .19, { a: .004, rel: .04 });
      e.osc(at(step), out, 'sine', f, sd * length, .38, { a: .006, rel: .05, f0: f * 1.5, sweep: sd * .35 });
    }
  } else if (name === 'afroperc') {
    for (let step = 0; step < 16; step++) e.shaker(at(step + (step % 2 ? .16 : 0)), out, step % 4 === 2 ? .27 : .12);
    for (const [step, pitch] of [[0, 180], [3, 270], [6, 220], [10, 180], [11.5, 300], [14, 250]]) e.tom(at(step), out, pitch, .42, .12);
    for (const step of [4, 12]) e.rim(at(step), out, .22);
  } else if (name === 'junglebreak') {
    const kick = { f0: 160, f1: 51, dec: .15, gain: .65, sweep: .035 };
    for (const step of [0, 6, 10.5]) e.kick(at(step), out, kick, .6);
    for (const [step, vel] of [[4, .48], [7, .16], [9, .2], [12, .52], [14.5, .2], [15.5, .18]]) e.snare(at(step), out, { dec: .09, f: 2400, tone: 205 }, vel);
    for (let step = 0; step < 16; step++) e.hat(at(step), out, step % 2 ? .09 : .17, step === 10 ? .12 : .035);
  } else if (name === 'ravestab') {
    for (const step of [0, 3, 6]) {
      const filter = e.filt(at(step), out, 1100, 1.5, 6200, sd * 1.1);
      for (const degree of [0, 2, 4]) {
        const f = hz(60 + key(degree));
        e.osc(at(step), filter, 'sawtooth', f, sd * 1.15, .095, { a: .005, rel: .07, detune: -8 });
        e.osc(at(step), filter, 'sawtooth', f, sd * 1.15, .095, { a: .005, rel: .07, detune: 8 });
      }
    }
  } else if (name === 'frenchchop') {
    for (const step of [0, 2.5, 4, 6.5, 8, 10.5, 12, 14.5]) {
      const filter = e.filt(at(step), out, 450 + step * 80, .9, 3200, sd * .75);
      for (const degree of [0, 2, 4, 6]) e.osc(at(step), filter, 'sawtooth', hz(48 + key(degree)), sd * .7, .1, { a: .004, rel: .025 });
    }
  } else if (name === 'hyperzap') {
    for (const [step, degree] of [[0, 7], [.75, 4], [1.5, 9], [2.25, 2], [3, 0]]) {
      const f = hz(60 + key(degree));
      const filter = e.filt(at(step), out, 4500, .7);
      e.osc(at(step), filter, 'square', f, sd * .35, .14, { a: .002, rel: .025, f0: f * 2, sweep: sd * .2 });
    }
    e.noise(at(3), out, { dur: sd * .8, f: 3500, f2: 9000, vel: .12 });
  }
  return true;
}
