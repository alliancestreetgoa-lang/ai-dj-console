import { playTrendPad } from './trending-pads.js';
// AI DJ engine: generates every sound in the browser (no audio files) and mixes two decks automatically.
import { STYLES, ATMOS } from './styles.js';
import { HornMethods, HOLD, CHOKE, CHOKE_CUTS, OWN_VOICE } from './horns.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  desi: [0, 1, 4, 5, 7, 8, 10], // phrygian dominant: the bright, tense scale of many Bollywood and bhangra hooks
};
export function camelot(root, scale) {
  if (scale === 'desi') return camelot((root + 5) % 12, 'minor'); // it shares its notes with the minor key a fourth above
  if (scale === 'major') return ((((root * 7) % 12) + 7) % 12) + 1 + 'B';
  return ((((((root - 9 + 12) % 12) * 7) % 12) + 7) % 12) + 1 + 'A';
}

const steps = (...on) => on;
const four = [0, 4, 8, 12];
const off = [2, 6, 10, 14];
const all16 = (v, acc) => Array.from({ length: 16 }, (_, i) => (i % 4 === 2 ? acc : v));

// Musical recipe for each DJ type. L letters: k kick, s snare/clap, h hats, p hand percussion, b bass, c chords, l lead, r snare roll, z riser.
const MUSIC = {
  house: {
    variants: [
      { name: 'classic', swing: 0.08, kick: four, snare: [4, 12], hat: all16(0.1, 0), ohat: off, bass: [{ s: 2, rel: 0, len: 2 }, { s: 6, rel: 0, len: 2 }, { s: 10, rel: 7, len: 2 }, { s: 14, rel: 0, len: 2 }], bassType: 'pluck' },
      { name: 'deep', swing: 0.12, kick: four, snare: [4, 12], hat: all16(0.12, 0), ohat: off, bass: [{ s: 0, rel: 0, len: 3 }, { s: 3, rel: 0, len: 2 }, { s: 6, rel: 7, len: 2 }, { s: 10, rel: 0, len: 3 }, { s: 14, rel: 4, len: 2 }], bassType: 'sub' },
    ],
    clap: true,
    kickP: { f0: 140, f1: 48, sweep: 0.09, dec: 0.32, gain: 1 },
    scales: ['dorian', 'minor'],
    progs: [[0, 5, 2, 6], [0, 3, 0, 4], [1, 4, 0, 0], [0, 6, 5, 4]],
    chordBars: 1,
    seventh: true,
    chordRhythms: [[{ s: 0, len: 2 }, { s: 3, len: 2 }, { s: 6, len: 3 }, { s: 11, len: 2 }], [{ s: 2, len: 2 }, { s: 6, len: 2 }, { s: 10, len: 2 }, { s: 14, len: 2 }], [{ s: 0, len: 3 }, { s: 6, len: 4 }, { s: 12, len: 2 }]],
    chordType: 'keys', leadType: 'pluck', leadDensity: 0.3, cut: 1400, pump: 0.45, delay: 0.12,
    sections: [['intro', 16, 'kh'], ['groove', 16, 'kshb'], ['main', 16, 'kshbc'], ['break', 8, 'hcl'], ['peak', 16, 'kshbcl'], ['outro', 16, 'kshb']],
  },
  techno: {
    variants: [
      { name: 'driving', swing: 0, kick: four, snare: [], hat: all16(0.14, 0), ohat: off, perc: [3, 11, 14], bass: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15].map((s) => ({ s, rel: 0, len: 1 })), bassType: 'rumble' },
      { name: 'acid', swing: 0, kick: four, snare: [4, 12], hat: all16(0.1, 0), ohat: off, perc: [6, 9], bass: [2, 3, 6, 7, 10, 11, 14, 15].map((s) => ({ s, rel: 0, len: 1 })), bassType: 'rumble' },
    ],
    clap: true,
    kickP: { f0: 170, f1: 42, sweep: 0.07, dec: 0.36, gain: 1.1 },
    scales: ['phrygian', 'minor'],
    progs: [[0, 0, 0, 0], [0, 0, 1, 0], [0, 0, 0, 5]],
    chordBars: 2,
    seventh: false,
    chordRhythms: [[{ s: 3, len: 1 }, { s: 10, len: 1 }], [{ s: 6, len: 2 }], [{ s: 2, len: 1 }, { s: 7, len: 1 }, { s: 13, len: 1 }]],
    chordType: 'stab', leadType: 'acid', leadDensity: 0.6, cut: 1100, pump: 0.3, delay: 0.3,
    sections: [['intro', 16, 'kh'], ['build', 16, 'khb'], ['main', 16, 'kshbl'], ['break', 8, 'bcl'], ['peak', 16, 'kshbcl'], ['outro', 16, 'khb']],
  },
  hiphop: {
    variants: [
      { name: 'boom-bap', bpm: [84, 96], swing: 0.22, kick: [0, 7, 10], snare: [4, 12], hat: [0.3, 0, 0.18, 0, 0.3, 0, 0.18, 0, 0.3, 0, 0.18, 0, 0.3, 0, 0.18, 0], ohat: [], bass: [{ s: 0, rel: 0, len: 5 }, { s: 7, rel: 0, len: 2 }, { s: 10, rel: 7, len: 4 }], bassType: 'sub' },
      { name: 'boom-bap', bpm: [86, 98], swing: 0.2, kick: [0, 6, 8, 11], snare: [4, 12], hat: [0.3, 0, 0.18, 0, 0.3, 0, 0.18, 0.1, 0.3, 0, 0.18, 0, 0.3, 0, 0.18, 0], ohat: [14], bass: [{ s: 0, rel: 0, len: 4 }, { s: 6, rel: 0, len: 2 }, { s: 8, rel: 4, len: 3 }, { s: 11, rel: 0, len: 3 }], bassType: 'sub' },
      { name: 'trap', bpm: [136, 148], swing: 0, kick: [0, 6, 10], snare: [8], hat: [0.25, 0, 0.2, 0, 0.25, 0, 0.2, 0, 0.25, 0, 0.2, 0, 0.25, 0, 0.2, 0], ohat: [], rolls: true, bass: [{ s: 0, rel: 0, len: 6 }, { s: 6, rel: 0, len: 4 }, { s: 10, rel: 7, len: 6 }], bassType: '808' },
    ],
    clap: false,
    kickP: { f0: 120, f1: 50, sweep: 0.06, dec: 0.28, gain: 1 },
    scales: ['minor', 'dorian'],
    progs: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 6, 5, 4], [0, 0, 5, 3]],
    chordBars: 1,
    seventh: true,
    chordRhythms: [[{ s: 0, len: 6 }, { s: 10, len: 4 }], [{ s: 0, len: 4 }, { s: 6, len: 3 }, { s: 12, len: 3 }], [{ s: 0, len: 14 }]],
    chordType: 'keys', leadType: 'bell', leadDensity: 0.25, cut: 1200, pump: 0.15, delay: 0.1,
    sections: [['intro', 4, 'c'], ['verse', 16, 'kshbc'], ['hook', 8, 'kshbcl'], ['verse', 8, 'kshb'], ['hook', 8, 'kshbcl']],
  },
  festival: {
    variants: [
      { name: 'big room', swing: 0, kick: four, snare: [4, 12], hat: all16(0.08, 0), ohat: off, bass: off.map((s) => ({ s, rel: 0, len: 2 })), bassType: 'saw' },
      { name: 'progressive', swing: 0, kick: four, snare: [4, 12], hat: all16(0.08, 0), ohat: off, bass: [{ s: 2, rel: 0, len: 1 }, { s: 3, rel: 0, len: 1 }, { s: 6, rel: 0, len: 2 }, { s: 10, rel: 0, len: 1 }, { s: 11, rel: 0, len: 1 }, { s: 14, rel: 7, len: 2 }], bassType: 'saw' },
    ],
    clap: true,
    kickP: { f0: 190, f1: 46, sweep: 0.08, dec: 0.38, gain: 1.15 },
    scales: ['major', 'minor'],
    progsBy: { major: [[5, 3, 0, 4], [0, 4, 5, 3], [3, 0, 4, 5]], minor: [[0, 5, 2, 6], [0, 5, 6, 4], [5, 6, 0, 0]] },
    chordBars: 1,
    seventh: false,
    chordRhythms: [[{ s: 0, len: 3 }, { s: 3, len: 3 }, { s: 6, len: 2 }, { s: 8, len: 3 }, { s: 11, len: 3 }, { s: 14, len: 2 }], [{ s: 0, len: 2 }, { s: 2, len: 2 }, { s: 4, len: 2 }, { s: 6, len: 2 }, { s: 8, len: 2 }, { s: 10, len: 2 }, { s: 12, len: 2 }, { s: 14, len: 2 }]],
    chordType: 'supersaw', leadType: 'sawlead', leadDensity: 0.45, cut: 2600, pump: 0.6, delay: 0.18,
    sections: [['intro', 8, 'kh'], ['build', 8, 'crz'], ['drop', 16, 'kshbcl'], ['break', 8, 'cl'], ['build', 8, 'crz'], ['drop', 16, 'kshbcl'], ['outro', 8, 'khb']],
  },
  dnb: {
    variants: [
      { name: 'two-step', swing: 0, kick: [0, 10], snare: [4, 12], ghost: [7, 15], hat: [0.3, 0, 0.2, 0, 0.3, 0, 0.2, 0.12, 0.3, 0, 0.2, 0, 0.3, 0, 0.2, 0.12], ohat: [], bass: [{ s: 0, rel: 0, len: 8 }, { s: 10, rel: 0, len: 6 }], bassType: 'reese' },
      { name: 'roller', swing: 0, kick: [0, 6, 10], snare: [4, 12], ghost: [9, 14], hat: [0.3, 0.1, 0.2, 0.1, 0.3, 0.1, 0.2, 0.1, 0.3, 0.1, 0.2, 0.1, 0.3, 0.1, 0.2, 0.1], ohat: [], bass: [{ s: 0, rel: 0, len: 3 }, { s: 3, rel: 0, len: 3 }, { s: 6, rel: 7, len: 4 }, { s: 10, rel: 0, len: 3 }, { s: 13, rel: 5, len: 3 }], bassType: 'reese' },
    ],
    clap: false,
    kickP: { f0: 160, f1: 55, sweep: 0.05, dec: 0.2, gain: 1 },
    snareP: { dec: 0.16, f: 2200, tone: 220 },
    scales: ['minor', 'phrygian'],
    progs: [[0, 5, 6, 4], [0, 2, 5, 4], [0, 0, 5, 6]],
    chordBars: 2,
    seventh: true,
    chordRhythms: [[{ s: 0, len: 16 }]],
    chordType: 'pad', leadType: 'pluck', leadDensity: 0.3, cut: 900, pump: 0.2, delay: 0.2,
    sections: [['intro', 8, 'hc'], ['build', 8, 'hcrz'], ['drop', 24, 'kshbcl'], ['break', 8, 'hcl'], ['drop', 24, 'kshbcl']],
  },
  afro: {
    variants: [
      { name: 'afro house', bpm: [118, 124], swing: 0.06, shaker: true, kick: four, snare: [4, 12], hat: [0.2, 0.08, 0.14, 0.08, 0.2, 0.08, 0.14, 0.08, 0.2, 0.08, 0.14, 0.08, 0.2, 0.08, 0.14, 0.1], ohat: off, rim: [3, 6, 10], conga: [{ s: 2, f: 330, v: 0.3 }, { s: 3, f: 250, v: 0.5 }, { s: 6, f: 330, v: 0.45 }, { s: 7, f: 250, v: 0.3 }, { s: 10, f: 250, v: 0.5 }, { s: 11, f: 330, v: 0.3 }, { s: 14, f: 400, v: 0.45 }, { s: 15, f: 250, v: 0.35 }], bass: [{ s: 0, rel: 0, len: 3 }, { s: 3, rel: 0, len: 2 }, { s: 6, rel: 0, len: 2 }, { s: 10, rel: 7, len: 2 }, { s: 12, rel: 0, len: 3 }], bassType: 'sub' },
      { name: 'amapiano', bpm: [110, 114], swing: 0.1, shaker: true, kick: four, snare: [], hat: [0.1, 0.1, 0.22, 0.1, 0.1, 0.1, 0.22, 0.1, 0.1, 0.1, 0.22, 0.1, 0.1, 0.1, 0.22, 0.12], ohat: [], rim: [2, 7, 10, 15], conga: [{ s: 6, f: 220, v: 0.4 }, { s: 13, f: 300, v: 0.35 }, { s: 14, f: 220, v: 0.4 }], bass: [{ s: 0, rel: 0, len: 3 }, { s: 3, rel: 0, len: 2 }, { s: 6, rel: 4, len: 2 }, { s: 8, rel: 0, len: 2 }, { s: 11, rel: 7, len: 2 }, { s: 14, rel: 2, len: 2 }], bassType: 'log' },
      { name: 'afrobeats', bpm: [98, 108], swing: 0.12, shaker: true, kick: [0, 6, 8, 14], snare: [4, 12], hat: [0.18, 0.06, 0.12, 0.06, 0.18, 0.06, 0.12, 0.06, 0.18, 0.06, 0.12, 0.06, 0.18, 0.06, 0.12, 0.08], ohat: [], rim: [3, 11], conga: [{ s: 3, f: 330, v: 0.45 }, { s: 7, f: 250, v: 0.5 }, { s: 10, f: 330, v: 0.4 }, { s: 11, f: 250, v: 0.4 }, { s: 15, f: 400, v: 0.35 }], bass: [{ s: 0, rel: 0, len: 4 }, { s: 6, rel: 0, len: 2 }, { s: 8, rel: 4, len: 3 }, { s: 14, rel: 7, len: 2 }], bassType: 'sub' },
    ],
    clap: true,
    clapVel: 0.4,
    fill: 'conga',
    kickP: { f0: 118, f1: 46, sweep: 0.08, dec: 0.3, gain: 0.95 },
    scales: ['minor', 'dorian'],
    progs: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 6, 5, 6], [0, 0, 5, 3]],
    chordBars: 2,
    seventh: true,
    chordRhythms: [[{ s: 3, len: 2 }, { s: 6, len: 2 }, { s: 11, len: 3 }], [{ s: 0, len: 2 }, { s: 6, len: 3 }, { s: 12, len: 2 }], [{ s: 2, len: 2 }, { s: 5, len: 2 }, { s: 10, len: 2 }, { s: 13, len: 2 }]],
    chordType: 'keys', leadType: 'kalimba', leadDensity: 0.42, cut: 1500, pump: 0.3, delay: 0.22,
    sections: [['intro', 16, 'ph'], ['groove', 16, 'kphb'], ['main', 16, 'ksphbc'], ['break', 8, 'pcl'], ['peak', 16, 'ksphbcl'], ['outro', 16, 'kphb']],
  },
  bollywood: {
    variants: [
      { name: 'desi bounce', bpm: [96, 106], swing: 0, kick: four, snare: [3, 6, 11, 14], hat: [0.24, 0, 0.14, 0, 0.24, 0, 0.14, 0, 0.24, 0, 0.14, 0, 0.24, 0, 0.14, 0], ohat: [], conga: [{ s: 0, f: 92, v: 0.7 }, { s: 3, f: 430, v: 0.4 }, { s: 6, f: 92, v: 0.55 }, { s: 7, f: 430, v: 0.3 }, { s: 10, f: 92, v: 0.6 }, { s: 13, f: 430, v: 0.4 }, { s: 14, f: 430, v: 0.3 }], bass: [{ s: 0, rel: 0, len: 3 }, { s: 3, rel: 0, len: 2 }, { s: 6, rel: 0, len: 2 }, { s: 8, rel: 0, len: 3 }, { s: 11, rel: 7, len: 2 }, { s: 14, rel: 0, len: 2 }], bassType: 'sub' },
      // bhangra: the dhol "chaal". Off-beats sit on the odd steps and are pulled early, which gives the triplet swing.
      { name: 'bhangra', bpm: [92, 102], swing: -0.33, kick: [0, 11, 12], snare: [4, 12], hat: [0.2, 0, 0, 0.14, 0.2, 0, 0, 0.14, 0.2, 0, 0, 0.14, 0.2, 0, 0, 0.14], ohat: [], conga: [{ s: 0, f: 92, v: 0.8 }, { s: 3, f: 430, v: 0.35 }, { s: 4, f: 430, v: 0.45 }, { s: 7, f: 430, v: 0.35 }, { s: 8, f: 430, v: 0.45 }, { s: 11, f: 92, v: 0.7 }, { s: 12, f: 92, v: 0.75 }, { s: 15, f: 430, v: 0.4 }], bass: [{ s: 0, rel: 0, len: 3 }, { s: 4, rel: 0, len: 2 }, { s: 7, rel: 7, len: 1 }, { s: 8, rel: 0, len: 3 }, { s: 11, rel: 0, len: 1 }, { s: 12, rel: 4, len: 3 }], bassType: 'sub' },
      { name: 'filmi disco', bpm: [122, 128], swing: 0, kick: four, snare: [4, 12], hat: all16(0.1, 0), ohat: off, conga: [{ s: 3, f: 300, v: 0.35 }, { s: 6, f: 200, v: 0.4 }, { s: 11, f: 300, v: 0.35 }, { s: 14, f: 200, v: 0.45 }, { s: 15, f: 300, v: 0.3 }], bass: [0, 2, 4, 6, 8, 10, 12, 14].map((s, i) => ({ s, rel: i % 2 ? 7 : 0, len: 2 })), bassType: 'pluck' },
    ],
    clap: true,
    fill: 'dhol',
    kickP: { f0: 150, f1: 50, sweep: 0.07, dec: 0.3, gain: 1.05 },
    scales: ['desi', 'minor', 'major'],
    progsBy: { desi: [[0, 1, 0, 3], [0, 0, 1, 0], [0, 3, 1, 0], [0, 1, 3, 1]], minor: [[0, 5, 6, 4], [0, 6, 5, 6], [0, 3, 5, 4]], major: [[0, 3, 4, 0], [0, 4, 5, 3], [0, 0, 3, 4]] },
    chordBars: 1,
    seventh: false,
    chordRhythms: [[{ s: 2, len: 2 }, { s: 6, len: 2 }, { s: 10, len: 2 }, { s: 14, len: 2 }], [{ s: 0, len: 3 }, { s: 3, len: 3 }, { s: 6, len: 2 }, { s: 8, len: 3 }, { s: 11, len: 3 }, { s: 14, len: 2 }], [{ s: 0, len: 4 }, { s: 8, len: 4 }]],
    chordType: 'stab', leadType: 'tumbi', leadDensity: 0.55, cut: 2000, pump: 0.3, delay: 0.14,
    sections: [['intro', 4, 'pl'], ['verse', 8, 'ksphb'], ['build', 4, 'pcr'], ['hook', 16, 'ksphbcl'], ['verse', 8, 'ksphbc'], ['hook', 8, 'ksphbcl']],
  },
  pop: {
    variants: [
      { name: 'dance pop', bpm: [118, 126], swing: 0, kick: four, snare: [4, 12], hat: all16(0.08, 0), ohat: off, bass: [{ s: 0, rel: 0, len: 2 }, { s: 3, rel: 0, len: 2 }, { s: 6, rel: 0, len: 2 }, { s: 8, rel: 0, len: 2 }, { s: 11, rel: 0, len: 2 }, { s: 14, rel: 7, len: 2 }], bassType: 'pluck' },
      { name: 'disco pop', bpm: [112, 122], swing: 0.04, kick: four, snare: [4, 12], hat: [0.2, 0, 0.12, 0.1, 0.2, 0, 0.12, 0.1, 0.2, 0, 0.12, 0.1, 0.2, 0, 0.12, 0.1], ohat: off, bass: [0, 2, 4, 6, 8, 10, 12, 14].map((s, i) => ({ s, rel: i % 2 ? 7 : 0, len: 2 })), bassType: 'pluck' },
      { name: 'pop bounce', bpm: [98, 108], swing: 0.1, kick: [0, 7, 8, 10], snare: [4, 12], hat: [0.24, 0, 0.14, 0, 0.24, 0, 0.14, 0, 0.24, 0, 0.14, 0, 0.24, 0, 0.14, 0.1], ohat: [14], bass: [{ s: 0, rel: 0, len: 4 }, { s: 7, rel: 0, len: 1 }, { s: 8, rel: 0, len: 2 }, { s: 10, rel: 7, len: 2 }, { s: 14, rel: 0, len: 2 }], bassType: 'sub' },
    ],
    clap: true,
    fill: 'snare',
    kickP: { f0: 150, f1: 50, sweep: 0.07, dec: 0.3, gain: 1 },
    scales: ['major', 'minor'],
    progsBy: { major: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4], [3, 4, 5, 0]], minor: [[0, 5, 2, 6], [0, 6, 5, 6], [0, 3, 5, 4]] },
    chordBars: 1,
    seventh: false,
    chordRhythms: [[{ s: 0, len: 3 }, { s: 3, len: 3 }, { s: 6, len: 2 }, { s: 10, len: 2 }, { s: 12, len: 3 }], [{ s: 0, len: 2 }, { s: 4, len: 2 }, { s: 8, len: 2 }, { s: 12, len: 2 }], [{ s: 2, len: 2 }, { s: 6, len: 2 }, { s: 10, len: 2 }, { s: 14, len: 2 }]],
    chordType: 'keys', leadType: 'pluck', leadDensity: 0.4, cut: 2200, pump: 0.4, delay: 0.14,
    sections: [['intro', 4, 'c'], ['verse', 8, 'kshb'], ['pre', 4, 'hcr'], ['chorus', 16, 'kshbcl'], ['verse', 8, 'kshbc'], ['chorus', 8, 'kshbcl']],
  },
  trance: {
    variants: [
      // uplifting: the rolling bass on the three sixteenths after every kick
      { name: 'uplifting', bpm: [136, 140], swing: 0, kick: four, snare: [4, 12], hat: all16(0.07, 0), ohat: off, bass: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15].map((s) => ({ s, rel: 0, len: 1 })), bassType: 'psy' },
      { name: 'progressive', bpm: [130, 134], swing: 0, kick: four, snare: [4, 12], hat: all16(0.08, 0), ohat: off, perc: [3, 11], bass: off.map((s) => ({ s, rel: 0, len: 2 })), bassType: 'saw' },
      { name: 'vocal trance', bpm: [136, 140], swing: 0, kick: four, snare: [4, 12], hat: all16(0.06, 0), ohat: off, bass: off.map((s) => ({ s, rel: 0, len: 2 })), bassType: 'pluck' },
    ],
    clap: true,
    kickP: { f0: 180, f1: 46, sweep: 0.07, dec: 0.3, gain: 1.05 },
    scales: ['minor', 'major'],
    progsBy: { minor: [[0, 5, 2, 6], [5, 6, 0, 0], [0, 6, 5, 4], [0, 3, 5, 6]], major: [[5, 3, 0, 4], [0, 4, 5, 3], [3, 4, 5, 5]] },
    chordBars: 1,
    seventh: false,
    // the trance gate: chords chopped into sixteenths
    chordRhythms: [[0, 2, 3, 6, 8, 10, 11, 14].map((s) => ({ s, len: 1 })), [{ s: 0, len: 3 }, { s: 3, len: 3 }, { s: 6, len: 2 }, { s: 8, len: 3 }, { s: 11, len: 3 }, { s: 14, len: 2 }], [{ s: 0, len: 16 }]],
    chordType: 'supersaw', leadType: 'sawlead', leadDensity: 0.5, cut: 2700, pump: 0.5, delay: 0.26,
    sections: [['intro', 16, 'kh'], ['groove', 16, 'kshb'], ['break', 16, 'cl'], ['build', 8, 'crz'], ['drop', 16, 'kshbcl'], ['outro', 16, 'khb']],
  },
  psytrance: {
    variants: [
      // full-on: the kick, then three bass notes before the next kick ("kick, bass, bass, bass")
      { name: 'full-on', bpm: [142, 146], swing: 0, kick: four, snare: [4, 12], hat: all16(0.1, 0), ohat: off, bass: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15].map((s) => ({ s, rel: 0, len: 1 })), bassType: 'psy' },
      { name: 'goa trance', bpm: [138, 144], swing: 0, kick: four, snare: [12], hat: all16(0.12, 0), ohat: off, perc: [3, 7, 11], bass: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15].map((s, i) => ({ s, rel: i % 6 === 5 ? 7 : 0, len: 1 })), bassType: 'psy' },
      { name: 'dark psy', bpm: [148, 150], swing: 0, kick: four, snare: [], hat: all16(0.14, 0), ohat: off, perc: [6, 9, 14], bass: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15].map((s) => ({ s, rel: 0, len: 1 })), bassType: 'psy' },
    ],
    clap: false,
    snareP: { dec: 0.12, f: 2600, tone: 220 },
    snareVel: 0.5,
    kickP: { f0: 170, f1: 52, sweep: 0.045, dec: 0.17, gain: 1.15 },
    scales: ['phrygian', 'desi', 'minor'],
    progsBy: { phrygian: [[0, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 6]], desi: [[0, 0, 1, 0], [0, 1, 0, 0]], minor: [[0, 0, 0, 5], [0, 0, 6, 0]] },
    chordBars: 4,
    seventh: false,
    chordRhythms: [[{ s: 0, len: 16 }]],
    chordType: 'pad', leadType: 'acid', leadDensity: 0.7, cut: 1300, pump: 0.12, delay: 0.38,
    sections: [['intro', 16, 'kh'], ['build', 16, 'khb'], ['main', 16, 'kshbl'], ['break', 8, 'cl'], ['peak', 32, 'kshbcl'], ['outro', 16, 'khb']],
  },
  dubstep: {
    variants: [
      // half-time: the snare on the third beat makes 140 BPM feel like 70
      { name: 'half-time', swing: 0.04, kick: [0, 10], snare: [8], hat: [0.22, 0, 0.12, 0, 0.22, 0, 0.12, 0.1, 0.22, 0, 0.12, 0, 0.22, 0, 0.12, 0.1], ohat: [], bass: [{ s: 0, rel: 0, len: 4 }, { s: 6, rel: 0, len: 2 }, { s: 8, rel: 0, len: 4 }, { s: 12, rel: 5, len: 2 }, { s: 14, rel: 6, len: 2 }], bassType: 'wobble' },
      { name: 'brostep', swing: 0, kick: [0, 3, 10], snare: [8], hat: [0.2, 0, 0.14, 0, 0.2, 0, 0.14, 0, 0.2, 0, 0.14, 0, 0.2, 0, 0.14, 0.12], ohat: [], bass: [{ s: 0, rel: 0, len: 2 }, { s: 2, rel: 0, len: 2 }, { s: 4, rel: 0, len: 1 }, { s: 6, rel: 0, len: 2 }, { s: 10, rel: 0, len: 2 }, { s: 12, rel: 3, len: 2 }, { s: 14, rel: 0, len: 2 }], bassType: 'growl' },
    ],
    clap: false,
    snareP: { dec: 0.24, f: 1700, tone: 185 },
    kickP: { f0: 150, f1: 44, sweep: 0.07, dec: 0.42, gain: 1.15 },
    scales: ['minor', 'phrygian'],
    progs: [[0, 0, 5, 6], [0, 5, 3, 4], [0, 0, 0, 5]],
    chordBars: 2,
    seventh: false,
    chordRhythms: [[{ s: 0, len: 16 }]],
    chordType: 'pad', leadType: 'bell', leadDensity: 0.28, cut: 1600, pump: 0.35, delay: 0.25,
    sections: [['intro', 8, 'hc'], ['build', 8, 'hcrz'], ['drop', 16, 'kshb'], ['break', 8, 'cl'], ['build', 8, 'crz'], ['drop', 16, 'kshbl'], ['outro', 8, 'kh']],
  },
  hardstyle: {
    variants: [
      // the reverse bass: a distorted bass note on the off-beat after every kick
      { name: 'euphoric', swing: 0, kick: four, snare: [4, 12], hat: all16(0.07, 0), ohat: off, bass: off.map((s) => ({ s, rel: 0, len: 2 })), bassType: 'hard' },
      { name: 'raw', swing: 0, kick: four, snare: [4, 12], hat: all16(0.1, 0), ohat: off, perc: [3, 11, 14], bass: [2, 3, 6, 7, 10, 11, 14, 15].map((s) => ({ s, rel: 0, len: 1 })), bassType: 'hard' },
    ],
    clap: true,
    kickP: { f0: 240, f1: 52, sweep: 0.06, dec: 0.34, gain: 1.05, drive: 8 },
    scales: ['minor', 'major'],
    progsBy: { minor: [[0, 5, 2, 6], [0, 5, 6, 4], [5, 6, 0, 0]], major: [[5, 3, 0, 4], [0, 4, 5, 3]] },
    chordBars: 1,
    seventh: false,
    chordRhythms: [[{ s: 0, len: 4 }, { s: 4, len: 4 }, { s: 8, len: 4 }, { s: 12, len: 4 }], [{ s: 0, len: 16 }]],
    chordType: 'supersaw', leadType: 'screech', leadDensity: 0.5, cut: 2800, pump: 0.55, delay: 0.2,
    sections: [['intro', 8, 'kh'], ['main', 16, 'kshb'], ['break', 16, 'cl'], ['build', 8, 'crz'], ['drop', 16, 'kshbcl'], ['outro', 8, 'khb']],
  },
  lounge: {
    calm: true, // no impact sounds when a section starts
    variants: [
      { name: 'downtempo', bpm: [88, 98], swing: 0.16, shaker: true, kick: [0, 7, 10], snare: [4, 12], hat: [0.12, 0, 0.08, 0.05, 0.12, 0, 0.08, 0, 0.12, 0, 0.08, 0.05, 0.12, 0, 0.08, 0], ohat: [], bass: [{ s: 0, rel: 0, len: 4 }, { s: 7, rel: 0, len: 2 }, { s: 10, rel: 4, len: 4 }], bassType: 'sub' },
      { name: 'chill house', bpm: [108, 116], swing: 0.1, shaker: true, kick: four, snare: [4, 12], hat: all16(0.07, 0), ohat: off, bass: [{ s: 0, rel: 0, len: 3 }, { s: 6, rel: 0, len: 2 }, { s: 10, rel: 4, len: 3 }, { s: 14, rel: 0, len: 2 }], bassType: 'sub' },
      // bossa lounge: rim clicks in a bossa nova pattern over a soft kick
      { name: 'bossa lounge', bpm: [96, 104], swing: 0.08, shaker: true, kick: [0, 6, 8, 14], snare: [], rim: [0, 3, 6, 10, 13], hat: [0.1, 0.05, 0.08, 0.05, 0.1, 0.05, 0.08, 0.05, 0.1, 0.05, 0.08, 0.05, 0.1, 0.05, 0.08, 0.05], ohat: [], conga: [{ s: 7, f: 220, v: 0.25 }, { s: 15, f: 330, v: 0.2 }], bass: [{ s: 0, rel: 0, len: 3 }, { s: 6, rel: 4, len: 2 }, { s: 8, rel: 0, len: 3 }, { s: 14, rel: 4, len: 2 }], bassType: 'sub' },
    ],
    clap: false,
    snareP: { dec: 0.09, f: 3200, tone: 170 },
    snareVel: 0.35,
    fill: 'conga',
    kickP: { f0: 105, f1: 46, sweep: 0.08, dec: 0.28, gain: 0.75 },
    scales: ['dorian', 'major', 'minor'],
    progsBy: { dorian: [[0, 3, 0, 3], [1, 4, 0, 0], [0, 6, 3, 4]], major: [[0, 5, 1, 4], [3, 2, 1, 4], [0, 3, 1, 4]], minor: [[0, 3, 6, 2], [0, 5, 3, 4]] },
    chordBars: 1,
    seventh: true,
    chordRhythms: [[{ s: 0, len: 6 }, { s: 6, len: 4 }, { s: 12, len: 3 }], [{ s: 0, len: 15 }], [{ s: 2, len: 2 }, { s: 7, len: 3 }, { s: 12, len: 3 }]],
    chordType: 'rhodes', leadType: 'kalimba', leadDensity: 0.2, cut: 1300, pump: 0.08, delay: 0.32,
    sections: [['intro', 8, 'c'], ['groove', 16, 'kphbc'], ['main', 16, 'ksphbcl'], ['break', 8, 'cl'], ['main', 16, 'ksphbcl'], ['outro', 8, 'kphc']],
  },
  retro: {
    variants: [
      // disco: the octave bass jumping on the eighths, and sixteenth hats
      { name: 'disco', bpm: [114, 122], swing: 0.03, kick: four, snare: [4, 12], hat: [0.18, 0, 0.1, 0.12, 0.18, 0, 0.1, 0.12, 0.18, 0, 0.1, 0.12, 0.18, 0, 0.1, 0.12], ohat: off, bass: [0, 2, 4, 6, 8, 10, 12, 14].map((s, i) => ({ s, rel: i % 2 ? 7 : 0, len: 2 })), bassType: 'pluck' },
      // 80s synth-pop: a driving eighth-note synth bass and a big snare on two and four
      { name: '80s synth-pop', bpm: [112, 122], swing: 0, kick: [0, 8, 10], snare: [4, 12], hat: all16(0.1, 0), ohat: [], bass: [0, 2, 4, 6, 8, 10, 12, 14].map((s) => ({ s, rel: 0, len: 1 })), bassType: 'saw' },
      { name: '90s eurodance', bpm: [124, 132], swing: 0, kick: four, snare: [4, 12], hat: all16(0.08, 0), ohat: off, bass: off.map((s) => ({ s, rel: 0, len: 2 })), bassType: 'saw' },
    ],
    clap: true,
    kickP: { f0: 140, f1: 50, sweep: 0.07, dec: 0.28, gain: 1 },
    scales: ['minor', 'major', 'dorian'],
    progsBy: { major: [[0, 5, 3, 4], [0, 3, 4, 3], [0, 4, 5, 3]], minor: [[0, 5, 6, 4], [0, 3, 6, 5], [0, 6, 5, 6]], dorian: [[0, 3, 0, 3], [0, 3, 6, 3]] },
    chordBars: 1,
    seventh: true,
    chordRhythms: [[2, 6, 10, 14].map((s) => ({ s, len: 1 })), [{ s: 0, len: 3 }, { s: 3, len: 3 }, { s: 8, len: 2 }, { s: 12, len: 4 }], [{ s: 0, len: 16 }]],
    chordType: 'strings', leadType: 'pluck', leadDensity: 0.4, cut: 2100, pump: 0.3, delay: 0.16,
    sections: [['intro', 8, 'kh'], ['verse', 16, 'kshb'], ['chorus', 16, 'kshbcl'], ['break', 8, 'hcb'], ['chorus', 16, 'kshbcl'], ['outro', 8, 'kshb']],
  },
  // Open format: a different genre every few tracks. Each groove brings its own sounds (recipe), in place of the
  // DJ type's own.
  open: {
    keep: 0.25, // how often the next track stays in the same groove
    variants: [
      { name: 'hip-hop', bpm: [86, 96], swing: 0.2, kick: [0, 7, 10], snare: [4, 12], hat: [0.3, 0, 0.18, 0, 0.3, 0, 0.18, 0, 0.3, 0, 0.18, 0, 0.3, 0, 0.18, 0.1], ohat: [], bass: [{ s: 0, rel: 0, len: 5 }, { s: 7, rel: 0, len: 2 }, { s: 10, rel: 7, len: 4 }], bassType: '808', recipe: { clap: false, chordType: 'keys', leadType: 'bell', pump: 0.15 } },
      // reggaeton: the dembow, "boom, ch-boom, chick"
      { name: 'reggaeton', bpm: [90, 98], swing: 0, kick: four, snare: [3, 6, 11, 14], hat: [0.2, 0, 0.12, 0, 0.2, 0, 0.12, 0, 0.2, 0, 0.12, 0, 0.2, 0, 0.12, 0], ohat: [], bass: [{ s: 0, rel: 0, len: 3 }, { s: 3, rel: 0, len: 3 }, { s: 6, rel: 0, len: 2 }, { s: 8, rel: 0, len: 3 }, { s: 11, rel: 0, len: 3 }, { s: 14, rel: 0, len: 2 }], bassType: 'sub', recipe: { chordType: 'stab', leadType: 'pluck' } },
      { name: 'afrobeats', bpm: [100, 108], swing: 0.12, shaker: true, kick: [0, 6, 8, 14], snare: [4, 12], hat: [0.18, 0.06, 0.12, 0.06, 0.18, 0.06, 0.12, 0.06, 0.18, 0.06, 0.12, 0.06, 0.18, 0.06, 0.12, 0.08], ohat: [], rim: [3, 11], conga: [{ s: 3, f: 330, v: 0.3 }, { s: 10, f: 220, v: 0.35 }], bass: [{ s: 0, rel: 0, len: 3 }, { s: 6, rel: 0, len: 2 }, { s: 8, rel: 4, len: 3 }, { s: 14, rel: 0, len: 2 }], bassType: 'sub', recipe: { leadType: 'kalimba', fill: 'conga' } },
      { name: 'bollywood bounce', bpm: [96, 106], swing: 0, kick: four, snare: [3, 6, 11, 14], hat: [0.24, 0, 0.14, 0, 0.24, 0, 0.14, 0, 0.24, 0, 0.14, 0, 0.24, 0, 0.14, 0], ohat: [], conga: [{ s: 0, f: 92, v: 0.6 }, { s: 3, f: 430, v: 0.4 }, { s: 6, f: 92, v: 0.5 }, { s: 10, f: 430, v: 0.4 }, { s: 12, f: 92, v: 0.5 }], bass: [{ s: 0, rel: 0, len: 3 }, { s: 6, rel: 0, len: 2 }, { s: 8, rel: 0, len: 3 }, { s: 14, rel: 4, len: 2 }], bassType: 'sub', recipe: { scales: ['desi', 'minor'], progsBy: null, progs: [[0, 1, 0, 3], [0, 0, 1, 0], [0, 5, 6, 4]], leadType: 'tumbi', chordType: 'stab', fill: 'dhol' } },
      { name: 'house', bpm: [122, 126], swing: 0.06, kick: four, snare: [4, 12], hat: all16(0.1, 0), ohat: off, bass: [{ s: 2, rel: 0, len: 2 }, { s: 6, rel: 0, len: 2 }, { s: 10, rel: 7, len: 2 }, { s: 14, rel: 0, len: 2 }], bassType: 'pluck', recipe: { chordType: 'keys', leadType: 'pluck', pump: 0.45 } },
      { name: 'big room', bpm: [126, 128], swing: 0, kick: four, snare: [4, 12], hat: all16(0.08, 0), ohat: off, bass: off.map((s) => ({ s, rel: 0, len: 2 })), bassType: 'saw', recipe: { chordType: 'supersaw', leadType: 'sawlead', pump: 0.6 } },
    ],
    clap: true,
    kickP: { f0: 150, f1: 50, sweep: 0.07, dec: 0.3, gain: 1 },
    scales: ['minor', 'major'],
    progsBy: { minor: [[0, 5, 6, 4], [0, 3, 5, 4], [0, 6, 5, 6]], major: [[0, 4, 5, 3], [5, 3, 0, 4]] },
    chordBars: 1,
    seventh: false,
    chordRhythms: [[{ s: 0, len: 3 }, { s: 3, len: 3 }, { s: 6, len: 2 }, { s: 10, len: 2 }, { s: 12, len: 3 }], [{ s: 2, len: 2 }, { s: 6, len: 2 }, { s: 10, len: 2 }, { s: 14, len: 2 }]],
    chordType: 'keys', leadType: 'pluck', leadDensity: 0.4, cut: 2100, pump: 0.35, delay: 0.14,
    sections: [['intro', 4, 'kh'], ['verse', 8, 'kshb'], ['hook', 16, 'kshbcl'], ['verse', 8, 'kshbc'], ['hook', 8, 'kshbcl']],
  },
};

// How each transition type works: how many bars it lasts, and where the new track enters.
const TRANS = {
  blend: { bars: 16, say: 'Long blend. Bass swap at the half-way phrase.' },
  layer: { bars: 16, say: 'Layering the new track under the old one, then a filter sweep out.' },
  cut: { bars: 2, say: 'Echo out, scratch, and drop the new track on the one.' },
  drop: { bars: 8, say: 'Build-up of the new track over the old one. Switching at the drop.' },
  double: { bars: 24, say: 'Lining up a double drop: both tracks will drop together.' },
  roll: { bars: 4, say: 'Filter up, drum fill, and the new track drops on the one.' },
};
// transitions where the two tracks do not play together: the new one starts when the old one stops
const HARD = { cut: 1, roll: 1 };

// Famous songs play in YouTube's player: one song at a time, and their sound cannot be shaped or laid over another
// song. So the DJ joins two of them with a short beat of its own ("bridge"): a build-up under the song that is
// leaving, a break in the DJ type's groove, and a fill into the next song.
//   sec: what plays, as [name, bars, layers] (layers as in MUSIC).   cut: the bar on which the old song is fully out.
//   fade: how the old song's volume moves until then.   riser: [first bar, bars].   fill: a drum fill over the last bar.
//   scratch: a scratch over the last two beats before the cut and before the end.
//   top: how much the drums that play under the old song are turned up, so they are heard through it.
//   loud: how much the drums are turned up for the whole mix (a snare-roll build-up is quiet next to a full beat).
//   level: the whole beat up or down, so that every DJ type's beat measures about as loud as the others.
const BRIDGE = {
  house: { sec: [['tops', 2, 'h'], ['drop', 2, 'kshb']], cut: 2, fade: 'smooth', riser: [0, 2], fill: true, top: 6 },
  techno: { sec: [['tops', 2, 'h'], ['drop', 2, 'khb']], cut: 2, fade: 'late', riser: [0, 2], fill: true, top: 5 },
  hiphop: { sec: [['wait', 1, ''], ['drop', 1, 'ksh']], cut: 1, fade: 'cut', scratch: true, level: 1.3 },
  festival: { sec: [['build', 4, 'r']], cut: 3, fade: 'half', riser: [0, 4], top: 1.3, loud: 5 },
  dnb: { sec: [['tops', 2, 'h'], ['drop', 2, 'ksh']], cut: 2, fade: 'half', riser: [0, 2], fill: true, top: 3.5, level: 1.4 },
  afro: { sec: [['tops', 2, 'ph'], ['drop', 2, 'kphb']], cut: 2, fade: 'smooth', fill: true, top: 2.5, level: 0.75 },
  bollywood: { sec: [['tops', 1, 'p'], ['drop', 2, 'ksph']], cut: 1, fade: 'roll', fill: true, top: 2, level: 0.7 },
  pop: { sec: [['tops', 1, 'h'], ['drop', 2, 'ksh']], cut: 1, fade: 'roll', riser: [0, 1], fill: true, top: 6, level: 1.1 },
  trance: { sec: [['build', 2, 'hr'], ['drop', 2, 'kshb']], cut: 2, fade: 'smooth', riser: [0, 2], top: 4 },
  psytrance: { sec: [['tops', 2, 'hb'], ['drop', 2, 'khb']], cut: 2, fade: 'late', riser: [0, 2], fill: true, top: 4 },
  dubstep: { sec: [['build', 2, 'r'], ['drop', 2, 'kshb']], cut: 2, fade: 'half', riser: [0, 2], top: 1.5, loud: 3, level: 1.2 },
  hardstyle: { sec: [['build', 2, 'r'], ['drop', 2, 'ksb']], cut: 2, fade: 'half', riser: [0, 2], top: 1.5, loud: 3 },
  lounge: { sec: [['tops', 2, 'ph'], ['drop', 2, 'kphc']], cut: 2, fade: 'smooth', top: 2, level: 0.7 },
  retro: { sec: [['tops', 1, 'h'], ['drop', 2, 'kshb']], cut: 1, fade: 'roll', riser: [0, 1], fill: true, top: 5 },
  open: { sec: [['wait', 1, ''], ['drop', 1, 'ksh']], cut: 1, fade: 'cut', scratch: true, level: 1.2 },
};
// The old song's volume (1 to 0) as the build-up goes from its start (p = 0) to the cut (p = 1).
// How many times each pad's sound is turned up, so that all of them measure about as loud as each other
// and are heard over a song. Set by measurement (see the README), not by ear.
const PAD_GAIN = { scratch: 8, riser: 6, fill: 4, boom: 1.3, rewind: 7, siren: 3, laser: 4.5, whistle: 4.5, sweep: 5, kickroll: 1, hatroll: 10, drop808: 0.72, braam: 1.7, wobble: 1.9, hardkick: 1.4, logdrum: 1, phonk: 4.5, brake: 4 };
const FADE = {
  smooth: (p) => Math.cos((p * Math.PI) / 2), // a long, even fade
  late: (p) => (p < 0.5 ? 1 : Math.cos((p - 0.5) * Math.PI)), // held, then faded
  half: (p) => 1 - 0.55 * p, // eased down, then cut
  roll: (p) => 1 - 0.3 * p, // barely eased, then cut
  cut: (p) => (p < 0.875 ? 1 : (1 - p) * 8), // full until the last half beat
};

const TITLE_WORDS = {
  house: [['Velvet', 'Golden', 'Midnight', 'Sunday', 'Paradise', 'Warm', 'Rooftop', 'Soul'], ['Groove', 'Garage', 'Avenue', 'Feeling', 'Keys', 'Session', 'Lights', 'Rhythm']],
  techno: [['Steel', 'Concrete', 'Black', 'Signal', 'Vector', 'Night', 'Acid', 'Static'], ['Engine', 'Protocol', 'Chamber', 'Pulse', 'Machine', 'Tunnel', 'Grid', 'Reactor']],
  hiphop: [['Corner', 'Dusty', 'Gold', 'Late', 'Block', 'Crown', 'Concrete', 'Smoke'], ['Cypher', 'Crates', 'Chains', 'Bounce', 'Stories', 'Heights', 'Rotation', 'Tape']],
  festival: [['Sky', 'Neon', 'Titan', 'Euphoria', 'Solar', 'Thunder', 'Laser', 'Legend'], ['Rising', 'Anthem', 'Kingdom', 'Drop', 'Horizon', 'Fire', 'Nation', 'Wave']],
  dnb: [['Jungle', 'Rapid', 'Low', 'Night', 'Liquid', 'Terminal', 'Sub', 'Razor'], ['Runner', 'Pressure', 'Break', 'Velocity', 'Echo', 'Reese', 'Signal', 'Drift']],
  afro: [['Savanna', 'Golden', 'Rising', 'Coastal', 'Mother', 'Ancient', 'Harbour', 'Ember'], ['Drums', 'Spirit', 'Ritual', 'Tide', 'Dance', 'Echoes', 'Rhythm', 'Sun']],
  bollywood: [['Mumbai', 'Desi', 'Monsoon', 'Rangeela', 'Filmi', 'Dhol', 'Jaipur', 'Midnight'], ['Dhamaka', 'Beat', 'Jalsa', 'Baraat', 'Nights', 'Tashan', 'Masti', 'Groove']],
  pop: [['Sunlit', 'Neon', 'Sugar', 'Velvet', 'Electric', 'Friday', 'Candy', 'Starlit'], ['Hearts', 'Chorus', 'Postcard', 'Skyline', 'Confetti', 'Heartbeat', 'Radio', 'Daydream']],
  trance: [['Eternal', 'Silver', 'Northern', 'Infinite', 'Crystal', 'Euphoric', 'Distant', 'Celestial'], ['Skies', 'Horizon', 'Promise', 'Aurora', 'Memories', 'Light', 'Journey', 'Wings']],
  psytrance: [['Anjuna', 'Cosmic', 'Shiva', 'Arambol', 'Fractal', 'Lunar', 'Jungle', 'Electric'], ['Sunrise', 'Mantra', 'Tribe', 'Spiral', 'Portal', 'Dimension', 'Ritual', 'Frequency']],
  dubstep: [['Heavy', 'Rogue', 'Tectonic', 'Monster', 'Rusted', 'Hydraulic', 'Neon', 'Savage'], ['Wobble', 'Machine', 'Collapse', 'Riddim', 'Impact', 'Titan', 'Growl', 'Quake']],
  hardstyle: [['Raw', 'Eternal', 'Iron', 'Warrior', 'Blazing', 'Unity', 'Legion', 'Thunder'], ['Spirit', 'Kick', 'Anthem', 'Rebellion', 'Victory', 'Flame', 'Forces', 'Heart']],
  lounge: [['Velvet', 'Amber', 'Candlelit', 'Palm', 'Silk', 'Azure', 'Lazy', 'Golden'], ['Terrace', 'Hour', 'Breeze', 'Lagoon', 'Evening', 'Cocktail', 'Shores', 'Bossa']],
  retro: [['Disco', 'Funky', 'Mirror', 'Roller', 'Neon', 'Boogie', 'Cosmic', 'Vinyl'], ['Fever', 'Nights', 'Ball', 'Machine', 'Strut', 'Train', 'Dancer', 'Heat']],
  open: [['Midnight', 'Global', 'Party', 'Crowd', 'Festival', 'Wedding', 'Mixtape', 'Weekend'], ['Mashup', 'Rotation', 'Fusion', 'Session', 'Shuffle', 'Passport', 'Medley', 'Express']],
};

function genLead(r, density) {
  const notes = [];
  let deg = pick(r, [0, 2, 4]);
  for (let s = 0; s < 32; s++) {
    const strong = s % 4 === 0;
    if (r() < density * (strong ? 1.4 : s % 2 === 0 ? 1 : 0.6)) {
      deg = strong ? pick(r, [0, 2, 4, 7]) : clamp(deg + pick(r, [-2, -1, 1, 2]), -2, 9);
      notes.push({ s, rel: deg, len: pick(r, [1, 2, 2, 3]) });
    }
  }
  if (!notes.length) notes.push({ s: 0, rel: 0, len: 2 }, { s: 6, rel: 2, len: 2 }, { s: 12, rel: 4, len: 2 });
  return notes;
}

export function makeTrack(styleId, atmosId, seed, hint = {}, prev = null) {
  const S = STYLES[styleId];
  const A = ATMOS[atmosId] || ATMOS.club;
  const M0 = MUSIC[styleId];
  const r = rng(seed);
  // a DJ stays in one groove for a few tracks before changing it
  const keep = prev && prev.style === styleId && prev.v && M0.variants.includes(prev.v) && r() < (M0.keep ?? 0.5);
  const v = keep ? prev.v : pick(r, M0.variants);
  const M = v.recipe ? { ...M0, ...v.recipe } : M0; // a groove may bring its own sounds (open format)
  const range = v.bpm || S.bpm;
  let bpm = hint.bpm && hint.bpm >= range[0] - 4 && hint.bpm <= range[1] + 4 ? hint.bpm : range[0] + r() * (range[1] - range[0]);
  // a DJ moves tempo in small steps: stay within a few BPM of the track before
  if (!hint.bpm && prev && prev.style === styleId && prev.variant === v.name) bpm = clamp(prev.bpm / (ATMOS[prev.atmos] || A).bpmMul + (r() * 5 - 1.5), range[0], range[1]);
  bpm = Math.round(bpm * A.bpmMul);
  let scale = A.scale || (SCALES[hint.scale] ? hint.scale : pick(r, M.scales));
  if ((styleId === 'festival' || styleId === 'pop') && A.scale) scale = 'minor';
  if (!M.scales.includes(scale) && !A.scale) scale = M.scales[0];
  let root;
  if (Number.isInteger(hint.key)) root = ((hint.key % 12) + 12) % 12;
  else if (prev && prev.style === styleId) root = (prev.root + pick(r, [0, 0, 7, 5])) % 12; // harmonic mixing: same key or a neighbour on the wheel
  else root = Math.floor(r() * 12);
  const progs = M.progsBy ? M.progsBy[scale] || M.progsBy[scale === 'major' ? 'major' : 'minor'] : M.progs;
  const energy = clamp((hint.energy || 5 + Math.floor(r() * 4)) + A.energy, 1, 10);
  const words = TITLE_WORDS[styleId];
  const sections = [];
  let bar = 0;
  for (const [n, bars, L] of M.sections) {
    sections.push({ n, start: bar, bars, L });
    bar += bars;
  }
  const barSec = [];
  sections.forEach((s) => {
    for (let i = 0; i < s.bars; i++) barSec.push(s);
  });
  return {
    id: seed,
    style: styleId,
    atmos: A.id,
    title: hint.title || pick(r, words[0]) + ' ' + pick(r, words[1]),
    note: hint.note || '',
    variant: v.name,
    v,
    bpm,
    root,
    scale,
    key: NOTES[root] + (scale === 'major' ? ' major' : scale === 'desi' ? ' desi' : ' minor'),
    camelot: camelot(root, scale),
    energy,
    prog: pick(r, progs),
    chordRhythm: pick(r, M.chordRhythms),
    lead: genLead(r, M.leadDensity),
    cut: M.cut * A.cut * (0.75 + energy * 0.05),
    octave: styleId === 'dnb' || styleId === 'hiphop' ? 0 : 0,
    sections,
    barSec,
    bars: bar,
    trans: S.transition.type,
    M: M === M0 ? undefined : M,
  };
}

// Other ways from one famous song to the next, made from the DJ type's own recipe (moves.js chooses between them):
//   long   twice as long, with a slow and even fade: a patient blend
//   build  three bars of snare-roll build-up with the old song under the first two; the next song is the drop
//   solo   the DJ has already taken the old song out by hand (a brake, a spin-back, a loop roll): the beat alone, then the fill
//   fill   the quickest: one bar of kick, riser and fill, and the next song
function recipe(styleId, kind) {
  const B = BRIDGE[styleId];
  const last = B.sec[B.sec.length - 1];
  const beat = last[0] === 'build' ? ['drop', 2, 'ksh'] : last;
  if (kind === 'long') return { ...B, sec: B.sec.map(([n, bars, L]) => [n, bars * 2, L]), cut: B.cut * 2, riser: B.riser && B.riser.map((x) => x * 2), fade: B.fade === 'cut' || B.fade === 'roll' ? 'half' : 'smooth' };
  if (kind === 'build') return { ...B, sec: [['build', 3, 'r']], cut: 2, fade: 'half', riser: [0, 3], fill: false, scratch: false, top: 1.3, loud: 5, level: 1 };
  if (kind === 'solo') return { ...B, sec: [beat], cut: 0, riser: null, fill: true, top: 1, loud: 1 };
  if (kind === 'fill') return { ...B, sec: [['drop', 1, 'k']], cut: 0, riser: [0, 1], fill: true, top: 1, loud: 1 };
  return B;
}

// The DJ's own beat between two famous songs: a few bars in the DJ type's groove (see BRIDGE).
// intro: the opening of a set. There is no song to mix out of, so the recipe is shortened to about four seconds:
// the build-up, then the full beat, and the first song comes in when it ends.
// ---- Hybrid DJ: the live instruments (names for the screen; the patterns are played in Engine.hybridStep) ----
export const HYBRID = {
  drums: { name: 'Drum machine', pats: ['Claps & hats', 'Ride & rim', 'Full kit'] },
  bass: { name: 'Bass synth', pats: ['Off-beat pulse', 'Acid line', 'Rolling'] },
  lead: { name: 'Lead synth', pats: ['Arp, eighths', 'Arp, sixteenths', 'Chord stabs'] },
  perc: { name: 'Percussion', pats: ['Light', 'Groove', 'Full'] },
};
export const HYBRID_ORDER = ['drums', 'bass', 'lead', 'perc'];
// the acid line: step, scale step from the chord's root (7 = the octave), accent, slide into the note
// How loud each live instrument plays, for each of its three patterns, set by measurement on 5 Dec 2026 against the
// AI music's usual level (about -8.5 dB RMS before the master, in its groove, verse, build and chorus parts):
// claps & hats and the ride about 18 dB under the music, the full kit 7 dB under, the bass 10 under, the lead 11
// under, percussion 13 under (15 for the light pattern). All four together sit about 6 dB under the music, so they
// add to it without covering it. Percussion has three sounds: dhol, hand drums and metal.
const HY_LEVEL = {
  drums: [7.7, 5.45, 0.9],
  bass: [1.49, 0.89, 1.1],
  lead: [1.44, 1.83, 2.15],
  perc: { hand: [2.27, 1.35, 1.27], dhol: [0.88, 0.81, 0.78], metal: [6.7, 6.7, 5.65] },
};
const HY_KEYS_LEVEL = 1.6; // the notes the listener plays: a little louder than the lead's own notes
const HY_ACID = [
  { s: 0, n: 0, a: 1 },
  { s: 2, n: 7 },
  { s: 3, n: 0, sl: 1 },
  { s: 5, n: 2 },
  { s: 6, n: 7, a: 1 },
  { s: 8, n: 0 },
  { s: 10, n: 4, sl: 1 },
  { s: 11, n: 3 },
  { s: 13, n: 7, a: 1 },
  { s: 14, n: 0 },
];

// jam: Hybrid DJ, bars where the AI DJ's beat and the live instruments play together once the old song is out
export function makeBridge(styleId, seed, intro = false, kind = 'classic', jam = 0) {
  const B = recipe(styleId, kind);
  const T = makeTrack(styleId, 'club', seed);
  const k = styleId === 'hiphop' && T.bpm > 120 ? 2 : 1; // trap is counted at double speed, so it gets twice the bars
  let sec = B.sec;
  let cutBars = B.cut;
  let riser = B.riser;
  if (intro) {
    const seconds = (x) => (x.reduce((a, q) => a + q[1], 0) * k * 240) / T.bpm;
    sec = B.sec.filter((q) => q[0] !== 'wait');
    const short = sec.map(([n, bars, L]) => [n, Math.max(1, Math.round(bars / 2)), L]);
    if (seconds(short) >= 3.4) sec = short;
    while (seconds(sec) < 3.4) sec = sec.map((q, i) => (i === sec.length - 1 ? [q[0], q[1] * 2, q[2]] : q));
    // the opening bar has no song over it, so it gets a kick drum as well
    if (sec.length > 1 && !sec[0][2].includes('k')) sec = sec.map((q, i) => (i ? q : [q[0], q[1], 'k' + q[2]]));
    cutBars = sec.length > 1 ? sec[0][1] : 0;
    riser = B.riser ? [0, sec[0][1]] : null;
  } else if (jam) {
    let acc = 0;
    let at = sec.length;
    for (let i = 0; i < sec.length; i++) {
      acc += sec[i][1];
      if (acc >= cutBars) {
        at = i + 1;
        break;
      }
    }
    const L = (sec.find((q) => q[2].includes('k')) || [0, 0, 'kshb'])[2];
    sec = [...sec.slice(0, at), ['jam', jam, L.includes('h') ? L : L + 'h'], ...sec.slice(at)];
  }
  const sections = [];
  let bar = 0;
  for (const [n, bars, L] of sec) {
    sections.push({ n, start: bar, bars: bars * k, L });
    bar += bars * k;
  }
  const barSec = [];
  sections.forEach((s) => {
    for (let i = 0; i < s.bars; i++) barSec.push(s);
  });
  const cut = cutBars * k;
  const scratch = B.scratch ? (intro ? [bar * 16 - 8] : [cut * 16 - 8, bar * 16 - 8]) : null;
  return { ...T, id: 'bridge-' + seed, title: 'AI DJ beat', note: '', sections, barSec, bars: bar, bridge: { intro, kind, cut, fade: B.fade, level: B.level || 1, loud: B.loud || 1, top: intro ? 1 : B.top || 1, riser: riser ? riser.map((x) => x * k) : null, fill: !!B.fill, scratch } };
}

// ---- real songs: find the tempo and the first beat so they can be beat-matched ----
// The search covers one full octave of tempos (85 to 170 BPM), so a song is measured at its real speed whatever
// DJ type is playing. The result is then doubled or halved into the DJ type's range when that fits.
//   inRange: the song's tempo suits this DJ type.   steady: the beat is regular enough to beat-match.
export const STEADY = 1.35;
// The tempo range real songs are matched to for a DJ type.
export function mixRange(styleId) {
  return styleId === 'hiphop' ? [72, 112] : STYLES[styleId].bpm;
}
// Does a measured tempo suit a range, as it is or counted at double or half speed? Returns the multiplier, or 0.
export function tempoFits(range, bpm) {
  const lo = range[0] * 0.93;
  const hi = range[1] * 1.07;
  for (const m of [1, 2, 0.5]) if (bpm * m >= lo && bpm * m <= hi) return m;
  return 0;
}
export function analyze(buffer, range) {
  const sr = buffer.sampleRate;
  const c0 = buffer.getChannelData(0);
  const c1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : c0;
  const hop = 512;
  const n = Math.floor(c0.length / hop);
  const fps = sr / hop;
  if (n < fps * 20) return { bpm: Math.round((range[0] + range[1]) / 2), raw: 0, offset: 0, confidence: 0, inRange: false, steady: false };
  const env = new Float32Array(n);
  const a = 1 - Math.exp((-2 * Math.PI * 150) / sr);
  let lp = 0;
  let pe = 0;
  let pl = 0;
  for (let i = 0; i < n; i++) {
    let e = 0;
    let l = 0;
    for (let j = i * hop, end = j + hop; j < end; j++) {
      const x = (c0[j] + c1[j]) * 0.5;
      lp += a * (x - lp);
      e += x * x;
      l += lp * lp;
    }
    e = Math.sqrt(e / hop);
    l = Math.sqrt(l / hop);
    env[i] = Math.max(0, e - pe) + 2 * Math.max(0, l - pl); // kick drums count double
    pe = e;
    pl = l;
  }
  // a little tolerance in time, so a tempo that is slightly off still lines up with the drum hits
  const widen = (w) => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let j = Math.max(0, i - w), end = Math.min(n - 1, i + w); j <= end; j++) if (env[j] > m) m = env[j];
      out[i] = m;
    }
    return out;
  };
  const env1 = widen(1);
  const env2 = widen(2);
  // average strength of the hits that land on the beat, at the best starting point
  const comb = (e, bpm, i0, i1) => {
    const P = (fps * 60) / bpm;
    let best = -1;
    let bestPh = 0;
    for (let ph = 0; ph < P; ph++) {
      let sum = 0;
      let cnt = 0;
      for (let x = i0 + ph; x < i1 - 1; x += P) {
        sum += e[Math.round(x)];
        cnt++;
      }
      if (cnt && sum / cnt > best) {
        best = sum / cnt;
        bestPh = i0 + ph;
      }
    }
    return [best, bestPh, P];
  };
  // rough tempo of the start, the middle and the end of the song, measured separately.
  // A song made to a steady beat gives the same answer three times; a song with a loose or changing beat does not.
  const parts = [1 / 6, 1 / 2, 5 / 6].map((at) => {
    const half = Math.min(n / 6, fps * 50);
    const i0 = Math.max(0, Math.floor(n * at - half));
    const i1 = Math.min(n, Math.ceil(n * at + half));
    let top = [0, 120];
    for (let b = 85; b < 170; b += 0.1) {
      const r = comb(env2, b, i0, i1);
      if (r[0] > top[0]) top = [r[0], b];
    }
    return top;
  });
  let pair = null; // two parts of the song that agree on the tempo
  for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) {
    if (Math.abs(parts[i][1] - parts[j][1]) <= 0.35 && (!pair || parts[i][0] + parts[j][0] > pair[0])) pair = [parts[i][0] + parts[j][0], (parts[i][1] + parts[j][1]) / 2];
  }
  const rough = pair ? pair[1] : parts.reduce((x, y) => (y[0] > x[0] ? y : x))[1];
  let fine = [0, 0, 1];
  let fb = rough;
  for (let b = rough - 0.12; b <= rough + 0.12; b += 0.01) {
    const r = comb(env1, b, 0, n);
    if (r[0] > fine[0]) {
      fine = r;
      fb = b;
    }
  }
  // most electronic music is made at a whole-number tempo
  const whole = Math.round(fb);
  if (Math.abs(whole - fb) < 0.15) {
    const r = comb(env1, whole, 0, n);
    if (r[0] >= fine[0] * 0.96) {
      fine = [fine[0], r[1], r[2]];
      fb = whole;
    }
  }
  // bring the tempo into the DJ type's range by doubling or halving it, when that fits
  const fit = tempoFits(range, fb);
  const inRange = fit > 0;
  const k = fit || 1;
  // where is beat one? try every beat of one bar and take the one with the strongest hits
  const ph = fine[1] % fine[2];
  const P = fine[2];
  const bar = (4 * P) / k;
  const unit = Math.min(P, P / k);
  let first = ph;
  let top = -1;
  for (let x0 = ph; x0 < ph + bar - 0.5; x0 += unit) {
    let sum = 0;
    for (let x = x0; x < n - 1; x += bar) sum += env1[Math.round(x)];
    if (sum > top) {
      top = sum;
      first = x0;
    }
  }
  let mean = 0;
  for (let i = 0; i < n; i++) mean += env1[i];
  mean /= n;
  const confidence = fine[0] / (mean || 1);
  return { bpm: Math.round(fb * k * 100) / 100, raw: Math.round(fb * 100) / 100, offset: (first * hop) / sr, confidence: Math.round(confidence * 100) / 100, inRange, steady: !!pair && confidence >= STEADY, parts: parts.map((x) => Math.round(x[1] * 10) / 10) };
}

const PLAY_BARS = { house: 96, techno: 96, hiphop: 48, festival: 64, dnb: 96, afro: 96, bollywood: 56, pop: 56, trance: 128, psytrance: 128, dubstep: 64, hardstyle: 64, lounge: 128, retro: 64, open: 48 };
// meta.kind is 'free' (a free-licence song from the internet) or 'mine' (one of the listener's own files)
// The key of a real song: how much of each of the twelve notes it holds over a minute from its middle (a chromagram,
// measured with Goertzel filters on a copy at about 11 kHz), matched to the Krumhansl-Kessler key profiles.
// Returns { root, scale: 'major' | 'minor', r } (r: how well the best key fits, 0 to 1), or null if no key stands out.
// A minor key and its relative major hold the same notes, so the one can be taken for the other; the instruments stay
// in key either way. It pauses after every slice of the song, so the music on air keeps playing smoothly (the sound
// engine is fed from this same thread).
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
export async function detectKey(buffer) {
  const sr = buffer.sampleRate;
  const c0 = buffer.getChannelData(0);
  const c1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : c0;
  const dec = Math.max(1, Math.floor(sr / 11025));
  const fs = sr / dec;
  const len = Math.min(c0.length, Math.floor(sr * 60));
  const from = Math.max(0, Math.floor((c0.length - len) / 2));
  const n = Math.floor(len / dec);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let j = 0, k = from + i * dec; j < dec; j++, k++) v += c0[k] + c1[k];
    x[i] = v / (2 * dec);
  }
  const frame = 8192;
  const win = new Float32Array(frame);
  for (let i = 0; i < frame; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frame - 1));
  const coef = [];
  for (let m = 40; m < 84; m++) coef.push([m % 12, 2 * Math.cos((2 * Math.PI * 440 * Math.pow(2, (m - 69) / 12)) / fs)]);
  const chroma = new Float64Array(12);
  const fc = new Float64Array(12);
  for (let f0 = 0; f0 + frame <= n; f0 += frame) {
    fc.fill(0);
    for (const [pc, cw] of coef) {
      let s1 = 0;
      let s2 = 0;
      for (let i = 0; i < frame; i++) {
        const s0 = x[f0 + i] * win[i] + cw * s1 - s2;
        s2 = s1;
        s1 = s0;
      }
      fc[pc] += Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - cw * s1 * s2));
    }
    const top = Math.max(...fc);
    if (top > 1e-6) for (let k = 0; k < 12; k++) chroma[k] += fc[k] / top;
    await new Promise((r) => setTimeout(r, 0));
  }
  const corr = (prof, root) => {
    const mx = chroma.reduce((a, b) => a + b, 0) / 12;
    const mp = prof.reduce((a, b) => a + b, 0) / 12;
    let sxy = 0;
    let sxx = 0;
    let syy = 0;
    for (let k = 0; k < 12; k++) {
      const a = chroma[(k + root) % 12] - mx;
      const b = prof[k] - mp;
      sxy += a * b;
      sxx += a * a;
      syy += b * b;
    }
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
  };
  let best = null;
  for (let root = 0; root < 12; root++)
    for (const [scale, prof] of [['major', KK_MAJOR], ['minor', KK_MINOR]]) {
      const r = corr(prof, root);
      if (!best || r > best.r) best = { root, scale, r: Math.round(r * 100) / 100 };
    }
  return best && best.r >= 0.5 ? best : null;
}

export function makeAudioTrack(styleId, atmosId, meta, buffer, an) {
  const mine = meta.kind === 'mine';
  const total = Math.floor(((buffer.duration - an.offset - 3) * an.bpm) / 240);
  const bars = Math.max(8, Math.min(total, PLAY_BARS[styleId] + 32));
  const sec = { n: 'song', start: 0, bars, L: 'k' };
  return {
    id: (mine ? 'mine-' : 'free-') + meta.id,
    audio: { buffer, offset: an.offset, entry: Math.min(32, Math.max(0, total - bars)) },
    meta,
    style: styleId,
    atmos: atmosId,
    title: meta.title,
    artist: meta.creator,
    note: '',
    variant: mine ? '' : meta.license,
    bpm: an.bpm,
    key: mine && meta.creator === 'Your file' ? '' : meta.creator,
    camelot: mine ? 'your song' : 'free song',
    loose: !an.steady, // no regular beat found: this song is cut in, not beat-matched
    // the key found in the song (detectKey), so the live instruments and the pitched pads can play in it
    ...(an.key ? { root: an.key.root, scale: an.key.scale, prog: [0], keyFound: true, keyName: `${NOTES[an.key.root]} ${an.key.scale}` } : {}),
    energy: 6,
    sections: [sec],
    barSec: Array(bars).fill(sec),
    bars,
    trans: STYLES[styleId].transition.type,
  };
}

export class Engine {
  constructor() {
    this.listeners = [];
    this.playing = false;
    this.volume = 0.85;
    this.trim = 1; // see setTrim
    this.voices = new Map(); // the pad sounds that are sounding: one per pad (see voiceOn)
    this.grip = {}; // pads held down by the listener (horn, trumpet)
    this.brassLevel = 1; // the listener's level for the horn and the brass (the slider on the Brass row)
    this.songLevel = null; // set by the app: the famous song's volume as the DJ has set it (0 to 1), or null when none plays
    // Hybrid DJ: the live instruments (see hybridStep)
    this.hy = { on: false, ai: true, planned: false, notes: [], lit: {}, lastBass: 0, parts: { drums: { on: false, pat: 0 }, bass: { on: false, pat: 1 }, lead: { on: false, pat: 0 }, perc: { on: false, pat: 1 } } };
  }
  on(fn) {
    this.listeners.push(fn);
  }
  emit(type, data) {
    this.listeners.forEach((fn) => fn(type, data));
  }

  init() {
    if (this.ctx) return;
    const c = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.master = c.createGain();
    this.master.gain.value = this.volume * this.trim;
    const comp = (this.comp = c.createDynamicsCompressor()); // kept on the engine so tests can read its gain reduction
    comp.threshold.value = -10;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    this.analyser = c.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.82;
    this.pre = c.createGain();
    this.pre.gain.value = 0.55;
    // A safety limiter at the very end. Pads on top of a loud track went past full scale (measured: peaks of 1.1 to 1.9),
    // which a speaker plays as a harsh crackle. The limiter holds the peaks, and the soft clipper after it is the
    // ceiling: nothing leaves above 0.93. Below 0.8 of full scale the sound passes through unchanged.
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -1.5;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.12;
    const limTrim = c.createGain();
    limTrim.gain.value = 1 / 1.1034; // takes back the make-up gain this limiter setting adds by itself (measured: x 1.1034)
    const ceil = c.createWaveShaper();
    const cn = 4097;
    const cc = new Float32Array(cn);
    for (let i = 0; i < cn; i++) {
      const x = (i / (cn - 1)) * 2 - 1;
      const ax = Math.abs(x);
      cc[i] = Math.sign(x) * (ax <= 0.8 ? ax : 0.8 + 0.15 * Math.tanh((ax - 0.8) / 0.15));
    }
    ceil.curve = cc;
    // the listener's colour FX (the 3D console's SOUND COLOR FX): a filter, a noise sweep, an echo and a crusher, all
    // neutral until the COLOR knob is turned
    const C = (this.colourFx = { type: 'filter', v: 0.5 });
    C.hp = c.createBiquadFilter();
    C.hp.type = 'highpass';
    C.hp.frequency.value = 20;
    C.hp.Q.value = 0.9;
    C.lp = c.createBiquadFilter();
    C.lp.type = 'lowpass';
    C.lp.frequency.value = 20000;
    C.lp.Q.value = 0.9;
    C.dry = c.createGain();
    C.wet = c.createGain();
    C.wet.gain.value = 0;
    C.crush = c.createWaveShaper();
    const kn = 1024, kc = new Float32Array(kn);
    for (let i = 0; i < kn; i++) {
      const x = (i / (kn - 1)) * 2 - 1;
      kc[i] = Math.round(Math.tanh(x * 3) * 6) / 6; // driven and cut to a few steps: a hard, lo-fi crunch
    }
    C.crush.curve = kc;
    C.echoSend = c.createGain();
    C.echoSend.gain.value = 0;
    C.echo = c.createDelay(2);
    C.echoFb = c.createGain();
    C.echoFb.gain.value = 0.5;
    const elp = c.createBiquadFilter();
    elp.type = 'lowpass';
    elp.frequency.value = 4000;
    C.noise = c.createGain();
    C.noise.gain.value = 0;
    C.noiseF = c.createBiquadFilter();
    C.noiseF.type = 'bandpass';
    C.noiseF.Q.value = 1.2;
    C.noiseF.frequency.value = 2000;
    this.pre.connect(C.hp).connect(C.lp);
    C.lp.connect(C.dry).connect(comp);
    C.lp.connect(C.crush).connect(C.wet).connect(comp);
    C.lp.connect(C.echoSend).connect(C.echo).connect(elp).connect(C.echoFb).connect(C.echo);
    elp.connect(comp);
    C.noiseF.connect(C.noise).connect(comp);
    comp.connect(this.master).connect(lim).connect(limTrim).connect(ceil).connect(this.analyser).connect(c.destination);
    this.recDest = c.createMediaStreamDestination();
    ceil.connect(this.recDest);
    // noise
    const nb = (this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate));
    const d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ns = c.createBufferSource();
    ns.buffer = nb;
    ns.loop = true;
    ns.connect(this.colourFx.noiseF);
    ns.start();
    // delay bus
    this.delay = c.createDelay(2);
    this.delayFb = c.createGain();
    this.delayFb.gain.value = 0.45;
    const dlp = c.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 3500;
    this.delayIn = c.createGain();
    this.delayIn.connect(this.delay).connect(dlp).connect(this.delayFb).connect(this.delay);
    dlp.connect(this.pre);
    // reverb
    const len = c.sampleRate * 2.4;
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const x = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    this.reverb = c.createConvolver();
    this.reverb.buffer = ir;
    this.revOut = c.createGain();
    this.revOut.gain.value = 0.2;
    this.reverb.connect(this.revOut).connect(this.pre);
    this.fx = c.createGain();
    this.fx.gain.value = 0.8;
    this.fx.connect(this.pre);
    this.decks = { A: this.mkDeck('A'), B: this.mkDeck('B') };
    // the live instruments: straight to the master, past the decks' faders and filters; the lead also into the echo
    this.hyBus = c.createGain();
    this.hyBus.gain.value = 0.8;
    this.hyBus.connect(this.pre);
    this.hyOut = {};
    for (const k of [...HYBRID_ORDER, 'keys']) {
      this.hyOut[k] = c.createGain();
      this.hyOut[k].gain.value = k === 'keys' ? HY_KEYS_LEVEL : 0;
      this.hyOut[k].connect(this.hyBus);
    }
    const send = c.createGain();
    send.gain.value = 0.3;
    send.connect(this.delayIn);
    this.hyOut.lead.connect(send);
    this.hyOut.keys.connect(send);
  }

  mkDeck(name) {
    const c = this.ctx;
    const g = () => c.createGain();
    const bq = (type, f, q) => {
      const b = c.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      if (q) b.Q.value = q;
      return b;
    };
    const d = { name, drums: g(), bassBus: g(), musicBus: g(), pump: g(), low: bq('lowshelf', 180), high: bq('highshelf', 5000), hp: bq('highpass', 20, 0.9), lp: bq('lowpass', 20000, 0.9), out: g(), send: g(), rev: g(), track: null, start: 0, endBar: 0, active: false, ui: { out: 0, low: 0, hp: 20, lp: 20000, send: 0 }, r: rng(name === 'A' ? 11 : 29) };
    d.out.gain.value = 0;
    d.send.gain.value = 0;
    d.rev.gain.value = 0.18;
    d.drums.connect(d.low);
    d.bassBus.connect(d.pump);
    d.musicBus.connect(d.pump);
    d.pump.connect(d.low);
    // the listener's own channel strip (the 3D console's mixer): trim, three-band EQ, filter, echo and reverb sends,
    // the channel fader, the crossfader and an on / off switch. All neutral until touched, after the AI's own mix.
    const u = (d.user = { trim: g(), low: bq('lowshelf', 150), mid: bq('peaking', 1000, 0.8), hi: bq('highshelf', 5000), hp: bq('highpass', 20, 0.9), lp: bq('lowpass', 20000, 0.9), fader: g(), xf: g(), on: g(), echo: g(), rev: g() });
    u.echo.gain.value = 0;
    u.rev.gain.value = 0;
    d.low.connect(d.high).connect(d.hp).connect(d.lp).connect(d.out).connect(u.trim).connect(u.low).connect(u.mid).connect(u.hi).connect(u.hp).connect(u.lp).connect(u.fader).connect(u.xf).connect(u.on).connect(this.pre);
    u.lp.connect(u.echo).connect(this.delayIn);
    u.lp.connect(u.rev).connect(this.reverb);
    d.lp.connect(d.send).connect(this.delayIn);
    d.musicBus.connect(d.rev).connect(this.reverb);
    return d;
  }

  set(d, key, value, t, tc = 0.04) {
    const p = { out: d.out.gain, low: d.low.gain, hp: d.hp.frequency, lp: d.lp.frequency, send: d.send.gain, music: d.musicBus.gain }[key];
    p.setTargetAtTime(value, t, tc);
    d.ui[key] = value;
  }
  resetDeck(d, t) {
    this.set(d, 'low', 0, t);
    this.set(d, 'hp', 20, t);
    this.set(d, 'lp', 20000, t);
    this.set(d, 'send', 0, t);
    this.set(d, 'music', 1, t);
  }

  // ---------- the listener's own mixer (the 3D console) ----------
  // Every value is 0 to 1 the way the knob or fader shows it; 0.5 is the middle of a knob.
  userSet(key, v) {
    if (!this.ctx) return;
    v = clamp(v, 0, 1);
    const t = this.ctx.currentTime;
    const ramp = (param, x) => param.setTargetAtTime(x, t, 0.03);
    const db = (x) => Math.pow(10, x / 20);
    const [deck, what] = key.split('-');
    const d = this.decks[deck];
    // an EQ knob: all the way down cuts the band out, all the way up lifts it 9 dB
    const band = (x) => (x < 0.5 ? -40 * (0.5 - x) * 2 : (x - 0.5) * 2 * 9);
    const filterTo = (hp, lp, x) => {
      if (Math.abs(x - 0.5) < 0.03) {
        ramp(hp.frequency, 20);
        ramp(lp.frequency, 20000);
      } else if (x < 0.5) {
        ramp(hp.frequency, 20);
        ramp(lp.frequency, 120 * Math.pow(20000 / 120, x / 0.5));
      } else {
        ramp(lp.frequency, 20000);
        ramp(hp.frequency, 20 * Math.pow(6000 / 20, (x - 0.5) / 0.5));
      }
    };
    if (d) {
      const u = d.user;
      if (what === 'trim') ramp(u.trim.gain, db((v - 0.5) * 24));
      if (what === 'low' || what === 'mid' || what === 'hi') ramp(u[what].gain, band(v));
      if (what === 'filter') filterTo(u.hp, u.lp, v);
      if (what === 'echo') ramp(u.echo.gain, v * 0.9);
      if (what === 'rev') ramp(u.rev.gain, v * 1.4);
      if (what === 'fader') ramp(u.fader.gain, v * v);
      if (what === 'on') ramp(u.on.gain, v ? 1 : 0);
    }
    if (key === 'xf') {
      // both decks full in the middle, the far deck fading out towards either end
      ramp(this.decks.A.user.xf.gain, clamp((1 - v) * 2, 0, 1));
      ramp(this.decks.B.user.xf.gain, clamp(v * 2, 0, 1));
    }
    if (key === 'pads') ramp(this.fx.gain, v * 1.6);
    if (key === 'live') ramp(this.hyBus.gain, v * 1.6);
    if (key === 'tempo') this.tempoMul = 1 + (v - 0.5) * 0.16; // +/- 8 %, like a player's tempo fader
    if (key === 'color') {
      this.colourFx.v = v;
      this.applyColour();
    }
  }
  setColour(type) {
    if (!this.ctx) return;
    this.colourFx.type = type;
    this.applyColour();
  }
  applyColour() {
    const C = this.colourFx;
    const t = this.ctx.currentTime;
    const ramp = (param, x) => param.setTargetAtTime(x, t, 0.03);
    const v = C.v, amt = Math.abs(v - 0.5) * 2;
    const on = amt > 0.03;
    // filter
    if (C.type === 'filter' && on && v < 0.5) ramp(C.lp.frequency, 120 * Math.pow(20000 / 120, v / 0.5));
    else ramp(C.lp.frequency, 20000);
    if (C.type === 'filter' && on && v > 0.5) ramp(C.hp.frequency, 20 * Math.pow(6000 / 20, (v - 0.5) / 0.5));
    else ramp(C.hp.frequency, 20);
    // noise: white noise swept up (knob right) or down (knob left)
    ramp(C.noise.gain, C.type === 'noise' && on ? amt * 0.18 : 0);
    ramp(C.noiseF.frequency, v > 0.5 ? 1500 + amt * 9000 : 1500 - amt * 1200);
    // echo: more echo the further the knob turns; shorter echoes to the right
    ramp(C.echoSend.gain, C.type === 'echo' && on ? amt * 0.8 : 0);
    C.echo.delayTime.setTargetAtTime((60 / (this.bpm || 124)) * (v > 0.5 ? 0.5 : 0.75), t, 0.05);
    // crush
    ramp(C.wet.gain, C.type === 'crush' && on ? amt : 0);
    ramp(C.dry.gain, C.type === 'crush' && on ? 1 - amt * 0.7 : 1);
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v * this.trim, this.ctx.currentTime, 0.03);
  }
  // Turn everything the engine plays up or down together, on top of the listener's volume. Used while famous songs
  // play, so the AI DJ's own beat and pads sit level with YouTube's songs instead of jumping out above them.
  setTrim(x) {
    this.trim = x;
    this.setVolume(this.volume);
  }

  // provider() must return the next track to play. Called whenever a deck becomes free.
  async start(firstTrack, provider) {
    this.init();
    await this.ctx.resume();
    this.stop(true);
    this.setTrim(1);
    this.provider = provider;
    const t = this.ctx.currentTime + 0.12;
    this.g = 0;
    this.nextTime = t;
    this.bpm = firstTrack.bpm;
    this.tr = null;
    this.forceCut = false;
    const A = this.decks.A;
    const B = this.decks.B;
    [A, B].forEach((d) => {
      d.active = false;
      d.track = null;
      this.resetDeck(d, t);
      this.set(d, 'out', 0, t, 0.01);
    });
    // start a little before the second section so the music arrives quickly
    const s1 = firstTrack.sections[1] ? firstTrack.sections[1].start : 0;
    const startBar = Math.max(0, s1 - 4);
    this.load(A, firstTrack, -startBar * 16);
    this.set(A, 'out', 1, t, 0.01);
    this.cur = A;
    this.applyAtmos(firstTrack, t);
    this.playing = true;
    this.next = provider(firstTrack);
    this.emit('track', { deck: 'A', track: firstTrack });
    this.emit('log', `Now playing "${firstTrack.title}" at ${firstTrack.bpm} BPM, key ${firstTrack.camelot}.`);
    this.emit('next', this.next);
    this.timer = setInterval(() => this.tick(), 25);
  }

  // Get the sound engine ready. Browsers only let sound start after a click on the page, so this is called from one.
  async wake() {
    this.init();
    if (this.ctx.state !== 'running') await Promise.race([this.ctx.resume(), new Promise((r) => setTimeout(r, 600))]);
    return this.ctx.state === 'running';
  }

  // ---- bridge: the DJ's own beat between two famous songs (see BRIDGE and makeBridge) ----
  // Starts the beat and returns its timing in seconds: `in` until it is first heard, `cut` from there to the moment
  // the old song must be out, `end` to its planned end, `hold` how long it keeps rolling past the end if the next
  // song is late. fade(p) is the old song's volume from the start (p = 0) to the cut (p = 1).
  // hold: how long the beat may carry on past its end while the next song loads, in steps (64 = four bars)
  // at: the moment the beat must start, in the sound engine's own time (0: as soon as possible)
  async bridge(track, hold = 64, at = 0) {
    if (!(await this.wake())) throw new Error('The sound engine could not start.');
    if (this.playing) this.stop(true);
    this.cancelBridge();
    const c = this.ctx;
    const t = Math.max(at || 0, c.currentTime + 0.1);
    const B = track.bridge;
    const sd = 60 / track.bpm / 4;
    const d = this.decks.A;
    Object.values(this.decks).forEach((x) => {
      x.active = false;
      this.stopSrc(x, 0);
      this.resetDeck(x, t);
      this.set(x, 'out', 0, c.currentTime, 0.01);
    });
    this.g = 0;
    this.nextTime = t;
    this.bpm = track.bpm;
    this.tr = null;
    this.cur = d;
    this.load(d, track, 0);
    this.applyAtmos(track, t);
    this.set(d, 'out', (B.cut ? (B.intro ? 0.7 : 0.45) : 1) * B.level, t, 0.01);
    d.drums.gain.setValueAtTime(B.top * B.loud, t);
    // the riser and the fill go through their own volume, so they can be stopped the moment the next song starts
    const bus = c.createGain();
    bus.connect(this.fx);
    if (B.riser) {
      // turned up, because here it has to be heard over a song that is still playing
      const up = c.createGain();
      up.gain.value = B.intro ? 3 : 5;
      up.connect(bus);
      this.riser(t + B.riser[0] * 16 * sd, B.riser[1] * 16 * sd, up);
    }
    this.br = { track, t0: t, sd, steps: track.bars * 16, hold, bus, fills: this.up(4, bus) };
    this.brTimer = setInterval(() => this.bridgeTick(), 25);
    this.bridgeTick();
    const lag = c.outputLatency || c.baseLatency || 0;
    return { in: t - c.currentTime + lag, cut: B.cut * 16 * sd, end: track.bars * 16 * sd, hold: hold * sd, fade: FADE[B.fade] };
  }

  bridgeTick() {
    const c = this.ctx;
    while (this.br && this.nextTime < c.currentTime + 0.14) {
      const b = this.br;
      const t = this.nextTime;
      const g = this.g;
      const B = b.track.bridge;
      const d = this.decks.A;
      const over = g - b.steps; // steps past the planned end
      if (over >= b.hold) return this.endBridge(t);
      if (over >= 0) {
        // the next song is still loading: the beat carries on, one bar at a time, as a DJ would keep it going
        this.schedule(d, b.steps - 16 + (over % 16), t);
      } else {
        const cut = B.cut * 16;
        const low = B.intro ? 0.7 : 0.45;
        if (cut && g <= cut) this.set(d, 'out', (low + (1 - low) * (g / cut)) * B.level, t); // the DJ's beat comes up as the old song goes down
        if (g === cut) d.drums.gain.setValueAtTime(B.loud, t);
        const fillAt = b.steps - 16;
        if (B.fill && g >= fillAt) {
          if (g === fillAt) this.mark('fill', t, 16 * b.sd);
          this.fillHit(t, g - fillAt, 16, d.M.fill || 'snare', b.fills);
        }
        if (B.scratch && B.scratch.includes(g)) this.scratch(t, b.sd * 7, 8);
        this.schedule(d, g, t);
      }
      this.hybridStep(g, t);
      this.nextTime += b.sd;
      this.g++;
    }
  }

  // The bridge is over: a crash, and the DJ's beat is silent for the next song.
  endBridge(t) {
    const b = this.br;
    if (!b) return;
    b.bus.gain.setTargetAtTime(0, t, 0.012);
    this.impact(t);
    this.stopBridge(t);
    this.emit('bridge', { end: true });
  }
  // The next song has started: end the bridge now.
  dropBridge() {
    if (this.br) this.endBridge(this.ctx.currentTime + 0.02);
  }
  // Stop the bridge without a crash (the listener stopped the music, or chose something else).
  cancelBridge() {
    const b = this.br;
    if (!b) return;
    b.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    this.stopBridge(this.ctx.currentTime);
  }
  stopBridge(t) {
    clearInterval(this.brTimer);
    this.br = null;
    const d = this.decks.A;
    d.active = false;
    this.set(d, 'out', 0, t, 0.012);
    d.drums.gain.cancelScheduledValues(t);
    d.drums.gain.setValueAtTime(1, t + 0.1);
  }
  bridgeState() {
    const b = this.br;
    if (!b) return null;
    const pos = clamp((this.ctx.currentTime - b.t0) / b.sd, 0, b.steps + b.hold);
    const sec = b.track.barSec[Math.min(Math.floor(pos / 16), b.track.bars - 1)];
    return { bpm: b.track.bpm, variant: b.track.variant, step: Math.floor(pos) % 16, p: Math.min(1, pos / b.steps), cut: (b.track.bridge.cut * 16) / b.steps, out: this.decks.A.ui.out, section: sec.n, held: pos > b.steps };
  }

  stop(silent) {
    clearInterval(this.timer);
    this.cancelBridge();
    if (this.ctx && this.decks) {
      const t = this.ctx.currentTime;
      Object.values(this.decks).forEach((d) => {
        d.active = false;
        this.set(d, 'out', 0, t, 0.03);
        this.stopSrc(d, t + 0.2);
      });
    }
    this.playing = false;
    this.tr = null;
    this.afterTr = null;
    this.pending = null;
    if (!silent) this.emit('stop');
  }

  stopSrc(d, t) {
    if (d.src) {
      try {
        d.src.stop(t);
      } catch {}
      d.src = null;
    }
  }

  // Put a different track in the "next" slot without mixing yet.
  setNext(track) {
    const apply = () => {
      this.next = track;
      this.emit('next', track);
    };
    if (!this.tr) return apply();
    this.afterTr = apply;
    this.pending = track; // what is lined up for after the mix under way
  }

  load(d, track, start) {
    this.stopSrc(d, 0);
    d.gate = 0;
    d.track = track;
    d.start = start;
    d.endBar = track.bars;
    d.active = true;
    d.M = track.M || MUSIC[track.style];
  }

  applyAtmos(track, t) {
    const A = ATMOS[track.atmos] || ATMOS.club;
    this.revOut.gain.setTargetAtTime(A.reverb, t, 0.5);
  }

  // Replace the upcoming track (used when the listener picks a new DJ type or atmosphere) and mix into it now.
  switchTo(track) {
    if (!this.playing) return;
    const apply = () => {
      this.next = track;
      this.emit('next', track);
      this.skip(track.style !== this.cur.track.style);
    };
    if (!this.tr) return apply();
    this.afterTr = apply;
    this.pending = track;
    // A different DJ type was asked for in the middle of a long mix: bring that mix to its end
    // within about a bar, so the new DJ type is not kept waiting for half a minute.
    if (track.style !== this.tr.to.track.style && !HARD[this.tr.type]) {
      const want = Math.ceil((this.g - this.tr.start + 8) / 16) * 16;
      if (want < this.tr.len) {
        this.tr.len = want;
        this.emit('log', 'Ending this mix early for the new DJ type.');
      }
    }
  }

  // Which transition suits the next track: the DJ type's own mix, or a quick switch when the two tracks cannot be beat-matched.
  transFor(curTrack, next) {
    if (this.forceCut || next.style !== curTrack.style) return 'cut';
    const ratio = next.bpm / curTrack.bpm;
    if (curTrack.loose || next.loose || ratio > 1.09 || ratio < 0.92) return HARD[next.trans] ? next.trans : 'roll';
    return next.trans;
  }

  // Mix into the next track now instead of waiting for the end of this one.
  skip(hardCut) {
    if (!this.playing || this.tr) return;
    const d = this.cur;
    const ls = this.g - d.start;
    const bar = Math.floor(ls / 16) + 1;
    this.forceCut = !!hardCut;
    const type = this.transFor(d.track, this.next);
    d.endBar = Math.min(d.track.bars, bar + TRANS[type].bars);
    if (d.endBar - TRANS[type].bars < bar) {
      this.forceCut = true;
      d.endBar = Math.min(d.track.bars, bar + TRANS.cut.bars);
    }
  }

  tick() {
    const c = this.ctx;
    while (this.nextTime < c.currentTime + 0.14) {
      this.step(this.nextTime);
      this.nextTime += 60 / (this.bpm * (this.tempoMul || 1)) / 4;
      this.g++;
    }
  }

  step(t) {
    const g = this.g;
    const cur = this.cur;
    const ls = g - cur.start;
    if (ls >= 0 && ls % 16 === 0) {
      const bar = ls / 16;
      if (!this.tr) {
        const type = this.transFor(cur.track, this.next);
        if (bar >= cur.endBar - TRANS[type].bars) this.beginTransition(type, t);
      }
    }
    if (this.tr) {
      const p = (g - this.tr.start) / this.tr.len;
      if (p >= 1) this.endTransition(t);
      else this.applyTransition(p, t);
    }
    this.delay.delayTime.setTargetAtTime((60 / this.bpm) * 0.75, t, 0.05);
    for (const d of Object.values(this.decks)) if (d.active) this.schedule(d, g, t);
    this.hybridStep(g, t);
  }

  beginTransition(type, t) {
    const from = this.cur;
    const to = from === this.decks.A ? this.decks.B : this.decks.A;
    const track = this.next;
    const T = TRANS[type];
    const len = T.bars * 16;
    const hard = !!HARD[type];
    this.resetDeck(to, t);
    let entry = 0;
    if (type === 'drop') entry = (track.sections.find((s) => s.n === 'build') || { start: 0 }).start;
    if (track.audio) entry = type === 'blend' || type === 'layer' ? Math.min(track.audio.entry, 8) : track.audio.entry;
    else if (hard) {
      // enter where the beat is already playing
      const s = track.sections.find((x) => x.L.includes('k') && x.L.includes('b')) || track.sections.find((x) => x.L.includes('k'));
      entry = s ? s.start : 0;
    }
    if (hard) {
      this.load(to, track, this.g + len - entry * 16);
      if (track.audio || type === 'roll') to.gate = this.g + len; // silent until the switch
    } else this.load(to, track, this.g - entry * 16);
    this.tr = { type, start: this.g, len, from, to, bpm0: this.bpm, bpm1: track.bpm, flags: {} };
    this.forceCut = false;
    this.set(to, 'out', hard ? 1 : 0, t, 0.01);
    if (!hard) this.set(to, 'low', -26, t, 0.01);
    this.emit('transition', { type, bars: T.bars, from: from.name, to: to.name, track });
    this.emit('log', `Mixing into "${track.title}" (${track.loose ? 'no steady beat' : track.bpm + ' BPM'}, ${track.camelot}). ${T.say}`);
  }

  applyTransition(p, t) {
    const { type, from: A, to: B, flags } = this.tr;
    const say = (k, msg) => {
      if (!flags[k]) {
        flags[k] = 1;
        this.emit('log', msg);
      }
    };
    if (!HARD[type]) this.bpm = this.tr.bpm0 + (this.tr.bpm1 - this.tr.bpm0) * p;
    if (type === 'blend') {
      const eased = p * p * (3 - 2 * p);
      this.set(A, 'out', Math.cos(eased * Math.PI / 2), t);
      this.set(B, 'out', Math.sin(eased * Math.PI / 2), t);
      if (p >= 0.5) {
        say('swap', 'Bass swap: low EQ cut on the old track, bass in on the new one.');
        this.set(B, 'low', 0, t, 0.3);
        this.set(A, 'low', -26, t, 0.3);
      }
      if (p > 0.75) this.set(A, 'hp', 20 + (p - 0.75) * 4 * 900, t);
    } else if (type === 'layer') {
      this.set(B, 'out', Math.min(1, p * 3), t);
      this.set(B, 'hp', p < 0.5 ? 20 + 600 * (1 - p * 2) : 20, t);
      if (p >= 0.5) {
        say('swap', 'Bass swap. Starting the high-pass filter sweep on the old track.');
        this.set(B, 'low', 0, t, 0.3);
        this.set(A, 'low', -26, t, 0.3);
        this.set(A, 'hp', 20 * Math.pow(150, (p - 0.5) * 2), t);
        this.set(A, 'send', 0.45, t);
      }
      if (p > 0.85) this.set(A, 'out', 1 - (p - 0.85) * 6, t);
    } else if (type === 'cut') {
      if (p >= 0.5) {
        say('echo', 'Echo out and scratch.');
        this.set(A, 'send', 0.7, t);
        this.set(A, 'lp', 20000 * Math.pow(0.03, (p - 0.5) * 2), t);
        if (!flags.scr) {
          flags.scr = 1;
          const beat = 60 / this.bpm;
          this.scratch(t + beat * 2, beat * 1.9);
        }
      }
    } else if (type === 'drop') {
      this.set(B, 'out', 1, t);
      this.set(A, 'hp', 20 * Math.pow(100, p), t);
      this.set(A, 'out', 1 - p * 0.45, t);
    } else if (type === 'double') {
      this.set(B, 'out', 1, t);
      if (p >= 2 / 3) {
        say('dd', 'DOUBLE DROP: both tracks playing their drops together.');
        this.set(B, 'low', 0, t, 0.02);
        this.set(A, 'low', -14, t, 0.02);
        this.set(A, 'music', 0.3, t);
      }
    } else if (type === 'roll') {
      this.set(A, 'hp', 20 * Math.pow(45, p), t);
      if (p >= 0.5 && !flags.fill) {
        flags.fill = 1;
        this.emit('log', 'Filter up and drum fill.');
        this.fill(t, 60 / this.bpm / 4, this.tr.start + this.tr.len - this.g, (A.M && A.M.fill) || 'snare');
      }
      if (p >= 0.75) this.set(A, 'send', 0.5, t);
    }
  }

  endTransition(t) {
    const { from, to, type } = this.tr;
    this.set(from, 'out', 0, t, type === 'blend' ? 0.05 : 0.012);
    from.active = false;
    this.stopSrc(from, t + 0.5);
    this.resetDeck(to, t);
    this.set(to, 'out', 1, t, 0.01);
    this.bpm = this.tr.bpm1;
    this.cur = to;
    this.tr = null;
    if (type === 'drop' || HARD[type] || type === 'double') this.impact(t);
    this.applyAtmos(to.track, t);
    this.emit('track', { deck: to.name, track: to.track });
    this.emit('log', `Now playing "${to.track.title}".`);
    if (this.afterTr) {
      // a track was chosen while this mix was under way (a new DJ type, or a real song that became ready): it comes next
      const fn = this.afterTr;
      this.afterTr = null;
      this.pending = null;
      fn();
    } else {
      this.next = this.provider(to.track);
      this.emit('next', this.next);
    }
  }

  // ---- sequencing of one 16th-note step for one deck ----
  schedule(d, g, t0) {
    const T = d.track;
    const ls = g - d.start;
    if (ls < 0) return;
    const bar = Math.floor(ls / 16);
    if (bar >= d.endBar || bar >= T.bars || g < d.gate) return;
    if (T.audio) {
      // a real song: keep its speed locked to the master tempo
      const rate = this.bpm / T.bpm;
      if (!d.src) {
        const src = (d.src = this.ctx.createBufferSource());
        src.buffer = T.audio.buffer;
        src.playbackRate.value = rate;
        const g1 = this.ctx.createGain();
        g1.gain.value = 1.1;
        src.connect(g1).connect(d.drums);
        src.start(t0, Math.max(0, T.audio.offset + (ls * 60) / T.bpm / 4));
        d.section = 'song';
      } else d.src.playbackRate.setValueAtTime(rate, t0);
      return;
    }
    const s = ls % 16;
    const sec = T.barSec[bar];
    const L = sec.L;
    const inBar = bar - sec.start;
    const v = T.v;
    const M = d.M;
    const sd = 60 / this.bpm / 4;
    const t = t0 + (s % 2 === 1 ? v.swing * sd : 0);
    const isBreak = sec.n === 'break' || sec.n === 'intro';
    const cd = T.prog[Math.floor(bar / M.chordBars) % T.prog.length];
    const sc = SCALES[T.scale];
    const deg = (n) => T.root + sc[((n % 7) + 7) % 7] + 12 * Math.floor(n / 7);

    if (s === 0 && inBar === 0) {
      d.section = sec.n;
      if (bar > 0 && (sec.n === 'drop' || sec.n === 'peak' || sec.n === 'main' || sec.n === 'hook' || sec.n === 'chorus') && d === this.cur && !this.tr && !M.calm) this.impact(t);
      if (L.includes('z')) this.riser(t, sec.bars * 16 * sd);
    }
    if (L.includes('k') && v.kick.includes(s)) {
      this.kick(t, d.drums, M.kickP, 1);
      const pg = d.pump.gain;
      pg.cancelScheduledValues(t);
      pg.setValueAtTime(1 - M.pump, t);
      pg.linearRampToValueAtTime(1, t + sd * 3.2);
    }
    if (L.includes('s')) {
      if (v.snare.includes(s)) M.clap ? this.clap(t, d.drums, M.clapVel || 0.7) : this.snare(t, d.drums, M.snareP, M.snareVel || 0.8);
      if (v.ghost && v.ghost.includes(s)) this.snare(t, d.drums, M.snareP, 0.2);
      // fill at the end of a section
      if (inBar === sec.bars - 1 && s >= 12 && sec.bars >= 8) this.snare(t, d.drums, M.snareP, 0.35 + (s - 12) * 0.1);
    }
    if (L.includes('h')) {
      const hv = v.hat[s];
      if (hv > 0) v.shaker ? this.shaker(t, d.drums, hv) : this.hat(t, d.drums, hv, 0.035);
      if (v.ohat.includes(s)) this.hat(t, d.drums, 0.28, 0.16);
      if (v.perc && v.perc.includes(s) && L.includes('k')) this.perc(t, d.drums, 0.2);
      if (v.rolls && s % 4 === 0 && d.r() < 0.3) for (let i = 1; i < 6; i++) this.hat(t + (i * sd * 2) / 6, d.drums, 0.16 + i * 0.02, 0.025);
    }
    if (L.includes('p')) {
      if (v.conga) for (const n of v.conga) if (n.s === s) this.tom(t, d.drums, n.f, n.v);
      if (v.rim && v.rim.includes(s)) this.rim(t, d.drums, 0.5);
    }
    if (L.includes('r')) {
      const pr = (inBar * 16 + s) / (sec.bars * 16);
      const every = pr < 0.5 ? 4 : pr < 0.75 ? 2 : 1;
      if (s % every === 0 && pr < 0.97) this.snare(t, d.drums, { dec: 0.1, f: 1800 + pr * 2500, tone: 200 + pr * 200 }, 0.35 + pr * 0.45);
    }
    if (L.includes('b')) {
      for (const n of v.bass) if (n.s === s) this.bass(t, d.bassBus, 36 + deg(cd) + (n.rel === 7 ? 12 : n.rel ? sc[n.rel % 7] : 0) - (deg(cd) > T.root + 7 ? 12 : 0), n.len * sd, v.bassType, 0.8, T.cut);
    }
    if (L.includes('c')) {
      const tones = [cd, cd + 2, cd + 4].concat(M.seventh ? [cd + 6] : []).map((n) => 60 + deg(n) - (deg(n) > 8 ? 12 : 0));
      if (isBreak || M.chordType === 'pad') {
        if (s === 0 && (M.chordBars === 1 || bar % M.chordBars === 0 || inBar === 0)) this.chord(t, d.musicBus, tones, 16 * sd * (M.chordBars - (bar % M.chordBars)), M.chordType === 'supersaw' ? 'supersaw' : 'pad', 0.5, T.cut);
      } else for (const n of T.chordRhythm) if (n.s === s) this.chord(t, d.musicBus, tones, n.len * sd, M.chordType, 0.55, T.cut);
    }
    if (L.includes('l')) {
      const ps = (bar % 2) * 16 + s;
      for (const n of T.lead) if (n.s === ps) this.lead(t, d.musicBus, 72 + deg(cd + n.rel) - (deg(cd + n.rel) > 14 ? 12 : 0), n.len * sd, M.leadType, 0.4, T.cut);
    }
  }

  // ---- Hybrid DJ: live instruments over the decks ----
  // A drum machine, a bass synth, a lead synth and hand percussion, played on the master clock, so they stay on the beat
  // of AI music and of real songs (whose speed is locked to that clock), and in the track's key (a real song: the key
  // detectKey found in it; none found means no bass or lead on that song). Between famous songs they jam with the AI
  // DJ's own beat. hy.ai: the AI decides which instruments play, every eight bars and when a section starts.
  hybrid(on) {
    const H = this.hy;
    H.on = !!on;
    H.planned = false;
    H.notes = [];
    for (const p of Object.values(H.parts)) p.on = false;
    this.emit('hybrid', { state: true });
  }
  // The listener plays an instrument: on/off, or another pattern.
  hybridPart(name, on, pat) {
    const p = this.hy.parts[name];
    if (!p) return;
    if (on != null) p.on = !!on;
    if (pat != null) p.pat = ((pat % 3) + 3) % 3;
    this.emit('hybrid', { state: true });
  }
  // A note from the listener's keys (scale step n), played on the next sixteenth while the music runs.
  hybridNote(n) {
    if (!this.ctx) return;
    const H = this.hy;
    if ((this.playing || this.br) && H.on) return H.notes.push(n);
    const k = this.padKey();
    const t = this.ctx.currentTime + 0.01;
    this.hyLeadNote(t, this.hyPitch(60 + k(n)), 0.32, 0.7, this.hyOut.keys);
    this.hyLight('keys', t);
  }
  // when each instrument last played, for the lights on the console (audio-clock times, a few kept: they are
  // scheduled a moment ahead of when they are heard)
  hyLight(part, t) {
    const L = (this.hy.lit[part] ||= []);
    L.push(t);
    if (L.length > 6) L.shift();
  }
  hyLit(part) {
    const L = this.hy.lit[part];
    if (!L || !this.ctx) return false;
    const now = this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0);
    return L.some((t) => now - t >= 0 && now - t < 0.11);
  }
  hyLevel(part, v, t) {
    const L = (this.hy.lv ||= {});
    if (L[part] === v) return;
    L[part] = v;
    this.hyOut[part].gain.setTargetAtTime(v, t, 0.012);
  }
  hyPitch(m) {
    while (m < 64) m += 12;
    while (m > 88) m -= 12;
    return m;
  }
  // The key the instruments play in: the track's chord at this bar, as scale steps (deg) and the chord's step (cd).
  hyKey(d, bar) {
    const T = d && d.track;
    const sc = T && SCALES[T.scale];
    if (!sc || (T.audio && !T.keyFound)) return null;
    // the AI DJ's beat between two famous songs: until the cut the old song is still heard, in a key nobody knows, so
    // the bass and the lead wait for it to go (the drum machine and the percussion may play from the start)
    if (T.bridge && bar < T.bridge.cut) return null;
    const M = d.M || MUSIC[T.style] || {};
    const prog = T.prog && T.prog.length ? T.prog : [0];
    const cd = prog[Math.floor(bar / (M.chordBars || 1)) % prog.length];
    return { cd, deg: (n) => T.root + sc[((n % 7) + 7) % 7] + 12 * Math.floor(n / 7) };
  }

  hybridStep(g, t) {
    const H = this.hy;
    if (!H.on) return;
    const d = this.cur;
    const T = d && d.track;
    if (!T || !d.active) return;
    const ls = g - d.start;
    if (ls < 0) return;
    const s = ls % 16;
    const bar = Math.floor(ls / 16);
    const sec = T.barSec[Math.min(bar, T.bars - 1)];
    if (!sec) return;
    if (s === 0 && H.ai && (!H.planned || bar === sec.start || (bar - sec.start) % 8 === 0)) this.hyArrange(d, sec, bar);
    const sd = 60 / this.bpm / 4;
    const tt = t + (s % 2 === 1 && T.v && T.v.swing ? T.v.swing * sd : 0);
    const key = this.hyKey(d, bar);
    const P = H.parts;
    while (H.notes.length) {
      const n = H.notes.shift();
      const k = key ? key.deg : this.padKey();
      this.hyLeadNote(tt, this.hyPitch(60 + k(n)), sd * 2.5, 0.7, this.hyOut.keys);
      this.hyLight('keys', tt);
    }
    for (const k of HYBRID_ORDER) if (P[k].on) this.hyLevel(k, k === 'perc' ? HY_LEVEL.perc[this.hyFlavour(T)][P.perc.pat] : HY_LEVEL[k][P[k].pat], tt);
    if (P.drums.on && this.hyDrums(P.drums.pat, s, tt, T)) this.hyLight('drums', tt);
    if (P.perc.on && this.hyPerc(P.perc.pat, s, tt, T)) this.hyLight('perc', tt);
    if (!key) return; // no key known: rhythm only
    if (P.bass.on && this.hyBassStep(P.bass.pat, s, tt, sd, key)) this.hyLight('bass', tt);
    if (P.lead.on && this.hyLeadStep(P.lead.pat, s, tt, sd, key)) this.hyLight('lead', tt);
  }

  // The AI's arrangement: which instruments play in this part of the track. A real song has no sections, so its
  // instruments change every eight bars; a calm DJ type (lounge) only gets soft percussion and the arpeggio.
  hyArrange(d, sec, bar) {
    const H = this.hy;
    const T = d.track;
    const keyed = !!this.hyKey(d, bar);
    const calm = d.M && d.M.calm;
    const ALL = {
      intro: [['perc'], ['drums']],
      groove: [['perc', 'drums'], ['perc', 'bass']],
      verse: [['perc'], ['drums', 'perc']],
      build: [['lead', 'perc'], ['drums', 'lead']],
      pre: [['lead'], ['drums', 'lead']],
      drop: [['drums', 'bass', 'lead'], ['bass', 'lead', 'perc'], ['drums', 'bass']],
      chorus: [['lead', 'perc'], ['drums', 'lead']],
      break: [['lead'], ['lead', 'perc']],
      outro: [['drums'], ['perc']],
      tops: [['drums'], ['perc']],
      wait: [[]],
      jam: [['drums', 'bass', 'lead', 'perc']],
      song: [['perc'], ['drums', 'perc'], ['drums', 'bass'], ['bass', 'lead'], ['lead', 'perc'], ['drums', 'bass', 'lead']],
    };
    ALL.peak = ALL.main = ALL.drop;
    ALL.hook = ALL.chorus;
    let pool = calm ? [['perc'], ['lead'], ['perc', 'lead']] : ALL[sec.n] || [['drums'], ['perc']];
    if (!keyed) pool = pool.map((a) => a.filter((x) => x !== 'bass' && x !== 'lead')).filter((a) => a.length || sec.n === 'wait');
    if (!pool.length) pool = [['perc']];
    const now = Object.keys(H.parts).filter((k) => H.parts[k].on).sort().join(',');
    const choices = pool.filter((a) => a.slice().sort().join(',') !== now);
    const list = choices.length && (sec.n === 'song' || bar === sec.start || Math.random() < 0.5) ? choices : pool;
    const want = list[Math.floor(Math.random() * list.length)] || [];
    const was = { ...Object.fromEntries(Object.entries(H.parts).map(([k, p]) => [k, p.on])) };
    for (const [k, p] of Object.entries(H.parts)) {
      const on = want.includes(k);
      if (on && !p.on) {
        // a pattern that suits the moment
        const r = Math.random();
        if (k === 'drums') p.pat = !sec.L.includes('k') && sec.n !== 'wait' ? 2 : r < 0.6 ? 0 : 1;
        if (k === 'bass') p.pat = r < 0.5 ? 1 : r < 0.8 ? 0 : 2;
        if (k === 'lead') p.pat = sec.n === 'break' || sec.n === 'build' ? (r < 0.6 ? 0 : 1) : r < 0.5 ? 2 : r < 0.8 ? 1 : 0;
        if (k === 'perc') p.pat = sec.n === 'intro' ? 0 : r < 0.5 ? 1 : 2;
        if (calm) p.pat = 0;
      }
      p.on = on;
    }
    H.planned = true;
    const ins = want.filter((k) => !was[k]);
    const outs = Object.keys(was).filter((k) => was[k] && !want.includes(k));
    if (ins.length || outs.length) {
      const name = (k) => `${HYBRID[k].name.toLowerCase()} (${HYBRID[k].pats[H.parts[k].pat].toLowerCase()})`;
      const text = ins.length ? `Live instruments in: ${ins.map(name).join(', ')}${outs.length ? `; out: ${outs.map((k) => HYBRID[k].name.toLowerCase()).join(', ')}` : ''}.` : `Live instruments out: ${outs.map((k) => HYBRID[k].name.toLowerCase()).join(', ')}.`;
      this.emit('hybrid', { state: true, text });
    }
  }

  // Drum machine: 0 claps and open hats, 1 ride and rimshots, 2 a full kit (for parts of a track that have no kick).
  hyDrums(pat, s, t, T) {
    const out = this.hyOut.drums;
    let hit = false;
    if (pat === 0) {
      if (s === 4 || s === 12) hit = !!this.clap(t, out, 0.5) || true;
      if (s % 4 === 2) this.hat(t, out, 0.22, 0.13);
      else if (s % 2 === 1) this.hat(t, out, 0.07, 0.03);
    } else if (pat === 1) {
      if (s % 4 === 0 || s === 14) {
        this.ride(t, out, s % 4 === 0 ? 0.2 : 0.13);
        hit = s % 4 === 0;
      }
      if (s === 3 || s === 6 || s === 11 || s === 14) this.rim(t, out, 0.5);
    } else {
      const fast = this.bpm >= 160;
      const slow = this.bpm < 108;
      const half = T.style === 'dubstep';
      const kicks = half ? [0] : fast ? [0, 10] : slow ? [0, 7, 10] : [0, 4, 8, 12];
      const snares = half ? [8] : [4, 12];
      if (kicks.includes(s)) {
        this.kick(t, out, { f0: 165, f1: 48, sweep: 0.06, dec: 0.3, gain: 1 }, 0.8);
        hit = true;
      }
      if (snares.includes(s)) this.clap(t, out, 0.55);
      if (s % 2 === 0) this.hat(t, out, s % 4 === 2 ? 0.18 : 0.08, s % 4 === 2 ? 0.1 : 0.03);
    }
    return hit;
  }
  ride(t, dest, vel) {
    this.noise(t, dest, { dur: 0.3, type: 'highpass', f: 6500, vel: vel * 0.8 });
    for (const f of [3150, 4720]) this.osc(t, dest, 'square', f, 0.22, vel * 0.07, { a: 0.001, rel: 0.2 });
  }
  // Percussion that suits the DJ type: dhol for Bollywood, hand drums for house, Afro, lounge and the like,
  // tambourine and metal hits for the electronic types. 0 light, 1 groove, 2 full.
  hyFlavour(T) {
    const v = (T.v && T.v.name) || '';
    if (T.style === 'bollywood' || /bollywood|bhangra|desi/.test(v)) return 'dhol';
    return ['afro', 'open', 'lounge', 'house', 'pop', 'retro', 'hiphop'].includes(T.style) ? 'hand' : 'metal';
  }
  hyPerc(pat, s, t, T) {
    const out = this.hyOut.perc;
    const fl = this.hyFlavour(T);
    if (fl === 'dhol') {
      // dhol: the low dagga and the high tilli, in the bhangra chaal
      const low = pat === 0 ? [0, 8] : [0, 6, 8, 14];
      const high = pat === 0 ? [4, 12] : pat === 1 ? [3, 4, 11, 12] : [2, 3, 4, 7, 10, 11, 12, 15];
      if (low.includes(s)) this.tom(t, out, 92, 0.62, 0.18);
      if (high.includes(s)) this.tom(t, out, 430, 0.42, 0.07);
      return low.includes(s);
    }
    if (fl === 'hand') {
      if (s % 2 === 0 || pat > 0) this.shaker(t, out, s % 4 === 2 ? 0.18 : 0.09);
      let hit = false;
      // congas: two in the light pattern, four in the groove, and bongos on top in the full one
      for (const [x, f] of pat === 0 ? [[3, 330], [10, 220]] : [[3, 330], [7, 250], [10, 220], [14, 330]])
        if (s === x) {
          this.tom(t, out, f, pat === 0 ? 0.32 : 0.42);
          hit = true;
        }
      if (pat === 2) for (const [x, f] of [[5, 520], [6, 440], [13, 520], [15, 600]]) if (s === x) this.tom(t, out, f, 0.3, 0.08);
      return hit;
    }
    if (s % 2 === 0 || pat > 0) this.shaker(t, out, s % 4 === 2 ? 0.2 : 0.08);
    if ((pat === 0 && s === 10) || (pat >= 1 && (s === 3 || s === 11))) this.perc(t, out, pat === 0 ? 0.2 : 0.25);
    if (pat === 2 && (s === 6 || s === 9 || s === 14)) this.tom(t, out, 700, 0.26, 0.05);
    return s % 4 === 2;
  }
  // Bass synth: an acid line (a saw through a resonant filter that snaps open on each note). 0 off-beat pulse,
  // 1 acid line with accents and slides, 2 rolling sixteenths.
  hyBassStep(pat, s, t, sd, key) {
    const note = (n, up = 0) => {
      let m = 36 + key.deg(key.cd + n) + up;
      while (m > 52) m -= 12;
      while (m < 34) m += 12;
      return m;
    };
    let hit = null;
    if (pat === 0 && s % 4 === 2) hit = { m: note(0), len: 1.5 };
    if (pat === 1) {
      const A = HY_ACID.find((x) => x.s === s);
      if (A) hit = { m: note(A.n), len: A.sl ? 2 : 1.2, a: A.a, sl: A.sl };
    }
    if (pat === 2 && s % 4 !== 1) hit = { m: note(s >= 12 ? 4 : 0), len: 0.9, a: s % 4 === 0 };
    if (!hit) return false;
    const from = hit.sl && this.hy.lastBass ? this.hy.lastBass : 0;
    this.hyBass(t, hit.m, hit.len * sd, 0.55, hit.a, from);
    this.hy.lastBass = hit.m;
    return true;
  }
  hyBass(t, midi, dur, vel, accent, fromMidi) {
    const fl = this.filt(t, this.hyOut.bass, 240, accent ? 12 : 7, accent ? 3200 : 1600, accent ? 0.16 : 0.1);
    this.osc(t, fl, 'sawtooth', mtof(midi), dur, vel * (accent ? 1.25 : 1), fromMidi ? { a: 0.003, rel: 0.03, f0: mtof(fromMidi), sweep: Math.min(0.06, dur * 0.5) } : { a: 0.003, rel: 0.03 });
  }
  // Lead synth: 0 an arpeggio of the chord in eighths, 1 in sixteenths, 2 chord stabs on the off-beats. With an echo.
  hyLeadStep(pat, s, t, sd, key) {
    const m = (n) => this.hyPitch(60 + key.deg(key.cd + n));
    if (pat === 0 && s % 2 === 0) this.hyLeadNote(t, m([0, 2, 4, 7][(s / 2) % 4]), sd * 1.6, 0.5);
    else if (pat === 1) this.hyLeadNote(t, m([0, 2, 4, 7, 9, 7, 4, 2][s % 8]), sd * 0.9, 0.38);
    else if (pat === 2 && s % 4 === 2) for (const n of [0, 2, 4]) this.hyLeadNote(t, m(n), sd * 1.1, 0.3);
    else return false;
    return true;
  }
  hyLeadNote(t, midi, dur, vel, dest = this.hyOut.lead) {
    const f = mtof(midi);
    const fl = this.filt(t, dest, 2300, 2.5, 5600, 0.07);
    this.osc(t, fl, 'square', f, dur, vel * 0.42, { a: 0.002, rel: 0.05 });
    this.osc(t, fl, 'sawtooth', f, dur, vel * 0.3, { a: 0.002, rel: 0.05, detune: 9 });
    this.osc(t, fl, 'sawtooth', f, dur, vel * 0.3, { a: 0.002, rel: 0.05, detune: -9 });
  }

  // ---- synth voices ----
  noise(t, dest, { dur, type = 'highpass', f = 6000, f2, q = 0.7, vel = 0.5, attack = 0 }) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const fl = c.createBiquadFilter();
    fl.type = type;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    fl.Q.value = q;
    const g = c.createGain();
    if (attack) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vel, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    } else {
      g.gain.setValueAtTime(vel, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    }
    src.connect(fl).connect(g).connect(dest);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }
  osc(t, dest, type, f, dur, vel, { a = 0.004, rel = 0.05, detune = 0, f0, sweep } = {}) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.detune.value = detune;
    if (f0) {
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f, t + sweep);
    } else o.frequency.setValueAtTime(f, t);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + a);
    g.gain.setValueAtTime(vel, t + Math.max(a, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + rel + 0.05);
    return g;
  }
  filt(t, dest, cut, q, envTo, envDur) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = q || 0.8;
    const c0 = clamp(cut, 60, 18000);
    if (envTo) {
      f.frequency.setValueAtTime(clamp(envTo, 60, 18000), t);
      f.frequency.exponentialRampToValueAtTime(c0, t + envDur);
    } else f.frequency.setValueAtTime(c0, t);
    f.connect(dest);
    return f;
  }
  kick(t, dest, p, vel) {
    if (p.drive) {
      // a hardstyle kick: the drum pushed into a clipper, so its tail turns into a distorted tone
      this.kickDrive = this.kickDrive || new Map();
      let ws = this.kickDrive.get(dest);
      if (!ws) {
        ws = this.shaper(p.drive);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 4200;
        const g = this.ctx.createGain();
        g.gain.value = 0.5;
        ws.connect(lp).connect(g).connect(dest);
        this.kickDrive.set(dest, ws);
      }
      this.osc(t, ws, 'sine', p.f1, p.dec, vel * p.gain * 2.2, { a: 0.001, rel: 0.04, f0: p.f0, sweep: p.sweep });
      this.osc(t, dest, 'triangle', 200, 0.03, vel * 0.4, { a: 0.001, rel: 0.03, f0: 900, sweep: 0.03 }); // the knock at the front
      this.noise(t, dest, { dur: 0.012, f: 2500, vel: vel * 0.25 });
      return;
    }
    this.osc(t, dest, 'sine', p.f1, p.dec, vel * p.gain, { a: 0.001, rel: 0.03, f0: p.f0, sweep: p.sweep });
    this.noise(t, dest, { dur: 0.012, f: 2500, vel: vel * 0.25 });
  }
  snare(t, dest, p = {}, vel) {
    this.noise(t, dest, { dur: p.dec || 0.17, type: 'bandpass', f: p.f || 1900, q: 0.6, vel: vel * 0.9 });
    this.osc(t, dest, 'triangle', (p.tone || 190) * 0.7, 0.07, vel * 0.5, { a: 0.001, f0: p.tone || 190, sweep: 0.05 });
  }
  clap(t, dest, vel) {
    for (let i = 0; i < 3; i++) this.noise(t + i * 0.011, dest, { dur: 0.02, type: 'bandpass', f: 1300, q: 1.2, vel });
    this.noise(t + 0.03, dest, { dur: 0.16, type: 'bandpass', f: 1300, q: 1.2, vel: vel * 0.8 });
  }
  hat(t, dest, vel, dur) {
    this.noise(t, dest, { dur, f: 8500, vel });
  }
  perc(t, dest, vel) {
    this.osc(t, dest, 'square', 520, 0.04, vel, { a: 0.001, rel: 0.02, f0: 900, sweep: 0.03 });
  }
  // conga, dhol and other hand drums: a pitched thump with a short slap
  tom(t, dest, f, vel, dec = 0.16) {
    this.osc(t, dest, 'sine', f * 0.72, dec, vel, { a: 0.001, rel: 0.05, f0: f * 1.25, sweep: 0.05 });
    this.noise(t, dest, { dur: 0.018, type: 'bandpass', f: Math.min(9000, f * 6), q: 0.8, vel: vel * 0.35 });
  }
  rim(t, dest, vel) {
    this.osc(t, dest, 'square', 1750, 0.012, vel * 0.5, { a: 0.0005, rel: 0.012 });
    this.noise(t, dest, { dur: 0.02, type: 'bandpass', f: 3200, q: 2, vel: vel * 0.6 });
  }
  shaker(t, dest, vel) {
    this.noise(t, dest, { dur: 0.055, type: 'bandpass', f: 7200, q: 0.9, vel, attack: 0.012 });
  }
  // One step of a drum fill that gets faster towards its end. i: the step, out of `steps`.
  fillHit(t, i, steps, kind, dest = this.fx) {
    const pr = i / steps;
    const every = pr < 0.5 ? 4 : pr < 0.75 ? 2 : 1;
    if (i % every) return;
    if (kind === 'dhol') {
      const low = i % 4 === 0 || i >= steps - 2;
      this.tom(t, dest, low ? 92 : 430, 0.5 + pr * 0.4, low ? 0.16 : 0.08);
    } else if (kind === 'conga') this.tom(t, dest, [250, 330, 400][i % 3], 0.4 + pr * 0.4, 0.12);
    else this.snare(t, dest, { dec: 0.1, f: 1800 + pr * 2500, tone: 200 + pr * 200 }, 0.35 + pr * 0.45);
  }
  // A drum fill that gets faster, for switches where the two tracks do not play together.
  fill(t, sd, steps, kind, dest = this.fx) {
    this.mark('fill', t, steps * sd);
    for (let i = 0; i < steps; i++) this.fillHit(t + i * sd, i, steps, kind, dest);
  }
  // A louder way into the effects bus, for one-shot sounds that have to be heard over a full song
  // (the pads, and the AI DJ's sounds between famous songs). x: how many times louder.
  up(x, dest = this.sink || this.fx) {
    if (x === 1) return dest;
    const g = this.ctx.createGain();
    g.gain.value = x;
    g.connect(dest);
    return g;
  }
  // Every one-shot effect is reported, so the screen can light the pad that is sounding.
  mark(name, t, dur) {
    this.emit('fx', { name, in: Math.max(0, t - this.ctx.currentTime), dur });
  }
  // When a pad pressed now sounds. With no beat running (nothing on, or a famous song, whose beat the app cannot know):
  // at once. With a beat running: on the next beat, the way a sampler set to quantize waits (the pad flashes until
  // then), except that a press just after a beat plays at once, since a player pressing on the beat is always a little
  // late. (Before, every press waited for the scheduler's next free sixteenth: a tenth to a quarter of a second late,
  // and rarely on the beat.)
  // When a pad sounds. With no beat running: at once. With a beat: on the next beat, unless a beat has only just gone
  // by (70 ms or less), when it sounds at once. All in the engine's own time: the pad and the music reach the speakers
  // with the same delay, so a pad scheduled on a beat is heard on that beat, on any speakers (Bluetooth ones lag about
  // a quarter of a second; measuring from what is already heard would put a late tap that far off the beat).
  padTime() {
    const c = this.ctx;
    const now = c.currentTime;
    if (!(this.playing || this.br) || this.quantize === false) return now + 0.004;
    const sd = 60 / (this.bpm * (this.tempoMul || 1)) / 4;
    const sNow = this.g - (this.nextTime - now) / sd; // now, in steps of the beat grid
    const last = Math.floor(sNow / 4) * 4; // a beat is every fourth step
    const tLast = this.nextTime - (this.g - last) * sd;
    if (last >= 0 && now - tLast <= 0.07) return now + 0.004;
    const tNext = tLast + 4 * sd;
    return tNext < now + 0.012 ? now + 0.004 : tNext;
  }
  // The sampler pads: sounds the listener can fire at any time, whatever is playing. Called the moment a pad is pressed
  // down. Returns how long until it sounds, in seconds (the screen flashes the pad until then), or null.
  async pad(name, styleId) {
    const hold = HOLD.has(name);
    const grip = hold ? (this.grip[name] = { up: false, release: null, at: performance.now(), upAt: 0, zero: 0 }) : null;
    if (!(await this.wake())) return null;
    const c = this.ctx;
    const t = this.padTime();
    const live = this.playing || this.br;
    const range = (STYLES[styleId] || STYLES.house).bpm;
    const sd = 60 / (live ? this.bpm * (this.tempoMul || 1) : (range[0] + range[1]) / 2) / 4;
    if (hold) {
      if (this.grip[name] !== grip) return null; // a newer press of the same pad took over while the engine woke up
      // The press in the engine's own time. The first sound of a session waits while the speakers start up (the
      // engine's clock stood still for about 0.7 s in tests), so how long the pad is held is measured on the page's
      // clock and laid onto the engine's from here: a long hold is still a long blast, only later.
      grip.zero = c.currentTime - (performance.now() - grip.at) / 1000;
      const h = this.holdStart(name, t);
      grip.release = h.release;
      if (grip.up) h.release(grip.zero + (grip.upAt - grip.at) / 1000); // let go before the sound was ready
    } else this.shot(name, styleId, t, sd);
    return t - c.currentTime;
  }
  // The listener let go of a pad: a held sound (horn, trumpet) ends.
  padUp(name) {
    const g = this.grip[name];
    if (!g || g.up) return;
    g.up = true;
    g.upAt = performance.now();
    if (g.release) g.release(g.zero + (g.upAt - g.at) / 1000);
  }
  // Shift and a pad: its sound stops at once, echo and all (as Shift does on DJ samplers).
  padStop(name) {
    this.padUp(name);
    const v = this.voices.get(name);
    if (!v || !this.ctx) return false;
    this.voices.delete(name);
    this.fadeVoice(v, this.ctx.currentTime, 0.012);
    this.emit('fxcut', { name, in: 0 });
    return true;
  }
  // ---- one sound per pad ----
  // A second press of a pad restarts its sound (the old one fades out within a few milliseconds), and a sound cuts off
  // the others of its group (CHOKE in horns.js: one horn, one hit and one riser at a time; a hit cuts off a riser).
  // ch: { out: the sound's own volume, sends: echo sends that go round it }. t0, t1: when it starts and ends.
  voiceOn(name, ch, t0, t1) {
    this.choke(name, t0);
    this.voices.set(name, { ch, t0, t1 });
  }
  choke(name, t) {
    const group = CHOKE[name];
    const cuts = group ? [group, ...(CHOKE_CUTS[group] || [])] : [];
    const names = [name, ...Object.keys(CHOKE).filter((n) => n !== name && cuts.includes(CHOKE[n]))];
    for (const n of names) {
      const v = this.voices.get(n);
      if (!v) continue;
      this.voices.delete(n);
      this.fadeVoice(v, Math.max(t, this.ctx.currentTime), 0.004);
      this.emit('fxcut', { name: n, in: Math.max(0, t - this.ctx.currentTime) });
    }
  }
  fadeVoice(v, t, tau) {
    for (const p of [v.ch.out.gain, ...(v.ch.sends || []).map((s) => s.gain)]) {
      p.cancelScheduledValues(t);
      p.setTargetAtTime(0, t, tau);
    }
  }
  // One pad sound at a time of the caller's choosing (the AI DJ's own use of the pads, see moves.js).
  // sd: the length of a step. bus: a volume of its own for the sound (see `bus`); left out, it goes straight to the effects.
  shot(name, styleId, t, sd, bus = null) {
    const was = [this.sink, this.sends];
    let ch = null;
    if (!OWN_VOICE.has(name)) {
      // the sound gets a volume of its own, so that a second press or another sound of its group can cut it off
      ch = { out: this.ctx.createGain(), sends: [] };
      ch.out.connect(bus || this.fx);
      this.voiceOn(name, ch, t, t + 30);
    }
    this.sink = ch ? ch.out : bus; // the horn and the brass make their own (see horns.js)
    this.sends = ch ? ch.sends : null;
    try {
      this.shotNow(name, styleId, t, sd);
    } finally {
      [this.sink, this.sends] = was;
    }
  }
  shotNow(name, styleId, t, sd) {
    if (playTrendPad(this, name, t, sd)) return;
    // each is turned up so that it is heard over whatever is playing (measured against the level of a full beat)
    const G = PAD_GAIN;
    const M = MUSIC[styleId] || MUSIC.house;
    const beat = this.playing || this.br ? sd * 4 : 0; // a beat's length when the sound lands on a beat grid
    if (name === 'horn') this.hornCall(t, 'single', { beat });
    else if (name === 'trumpet') this.trumpetStab(t);
    else if (name === 'fanfare') this.fanfare(t, beat);
    else if (name === 'baraat') this.baraat(t, beat);
    else if (name === 'tutari') this.tutari(t);
    else if (name === 'scratch') this.scratch(t, sd * 8, G.scratch);
    else if (name === 'riser') this.riser(t, sd * 32, this.up(G.riser));
    else if (name === 'fill') this.fill(t, sd, 16, M.fill || 'snare', this.up(G.fill));
    else if (name === 'boom') this.impact(t, G.boom);
    else if (name === 'rewind') this.rewind(t, G.rewind);
    else if (name === 'siren') this.siren(t, sd, G.siren);
    else if (name === 'laser') this.laser(t, sd, G.laser);
    else if (name === 'whistle') this.whistle(t, sd, G.whistle);
    else if (name === 'sweep') this.sweep(t, sd * 32, this.up(G.sweep));
    else if (name === 'kickroll') this.kickRoll(t, sd, M.kickP, this.up(G.kickroll));
    else if (name === 'hatroll') this.hatRoll(t, sd, this.up(G.hatroll));
    else if (name === 'drop808') this.drop808(t, G.drop808);
    else if (name === 'braam') this.braam(t, G.braam);
    else if (name === 'wobble') this.wobble(t, sd, G.wobble);
    else if (name === 'hardkick') this.hardKicks(t, sd, G.hardkick);
    else if (name === 'logdrum') this.logDrum(t, sd, G.logdrum);
    else if (name === 'phonk') this.phonk(t, sd, G.phonk);
    else if (name === 'brake') this.powerDown(t, sd * 8, G.brake);
  }

  // ---------- sounds for what the AI DJ does to a famous song while it plays (moves.js) ----------
  // A volume of its own for the sounds of one move, so that all of them can be silenced at once if the move is called off.
  bus() {
    const g = this.ctx.createGain();
    g.connect(this.fx);
    return g;
  }
  hush(bus) {
    if (!bus) return;
    const t = this.ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setTargetAtTime(0, t, 0.015);
    setTimeout(() => {
      try {
        bus.disconnect();
      } catch {}
    }, 700);
  }
  // A build-up over a song: a riser, and a roll on the DJ type's own drum that doubles its speed twice.
  // gap: steps of silence at the end, the breath before the drop.
  build(t, steps, sd, kind, gap = 0, bus = null) {
    const n = steps - gap;
    this.riser(t, n * sd, this.up(PAD_GAIN.riser, bus || this.fx));
    const dest = this.up(PAD_GAIN.fill, bus || this.fx);
    this.mark('fill', t, n * sd);
    for (let i = 0; i < n; i++) this.fillHit(t + i * sd, i, steps, kind, dest);
  }
  // A riser alone, of any length.
  lift(t, dur, bus = null) {
    this.riser(t, dur, this.up(PAD_GAIN.riser, bus || this.fx));
  }
  // A falling sweep of any length (the Sweep down pad is always two bars).
  fall(t, dur, bus = null) {
    this.sweep(t, dur, this.up(PAD_GAIN.sweep, bus || this.fx));
  }
  // A drum fill in the DJ type's own drum, of any length.
  drums(t, steps, sd, kind, bus = null) {
    this.fill(t, sd, steps, kind, this.up(PAD_GAIN.fill, bus || this.fx));
  }
  // Power down: the falling tone of a record that is stopped by hand.
  powerDown(t, dur, gain = 1, bus = null) {
    this.mark('brake', t, dur);
    const c = this.ctx;
    const dest = this.up(gain, bus || this.sink || this.fx);
    const o = c.createOscillator();
    o.type = 'sawtooth';
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3;
    const g = c.createGain();
    o.frequency.setValueAtTime(440, t);
    o.frequency.exponentialRampToValueAtTime(40, t + dur);
    lp.frequency.setValueAtTime(3400, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.4, t + 0.03);
    g.gain.setValueAtTime(0.4, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    this.noise(t, dest, { dur, type: 'lowpass', f: 5200, f2: 240, vel: 0.2 });
  }

  // ---------- pad sounds ----------
  // A soft clipper: it thickens a sound, and gives low notes overtones that small speakers can play.
  shaper(drive = 3) {
    const n = 1024;
    const curve = new Float32Array(n);
    const top = Math.tanh(drive);
    for (let i = 0; i < n; i++) curve[i] = Math.tanh(((i / (n - 1)) * 2 - 1) * drive) / top;
    const ws = this.ctx.createWaveShaper();
    ws.curve = curve;
    ws.oversample = '2x';
    return ws;
  }
  // An echo for the pads only, so the echo of the music itself is left alone. Three steps long (a dotted eighth).
  echo(sd) {
    const c = this.ctx;
    if (!this.padEcho) {
      const input = c.createGain();
      const delay = c.createDelay(1.5);
      const fb = c.createGain();
      fb.gain.value = 0.4;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      input.connect(delay).connect(lp).connect(fb).connect(delay);
      lp.connect(this.fx);
      this.padEcho = { input, delay };
    }
    this.padEcho.delay.delayTime.setValueAtTime(clamp(sd * 3, 0.12, 0.7), c.currentTime);
    return this.padEcho.input;
  }
  // Where a pad sound goes: turned up `gain` times, with a share of it sent to the pads' echo.
  out(gain = 1, echo = 0, sd = 0.125) {
    const g = this.ctx.createGain();
    g.gain.value = gain;
    g.connect(this.sink || this.fx);
    if (echo) {
      const send = this.ctx.createGain();
      send.gain.value = echo;
      g.connect(send).connect(this.echo(sd));
      if (this.sends) this.sends.push(send);
    }
    return g;
  }
  // The key the pads play in: the key of the AI track (or beat) that is playing, otherwise F minor.
  // Returns a function from a step of the scale to semitones above C.
  padKey() {
    const T = this.br ? this.br.track : this.playing && this.cur ? this.cur.track : null;
    const ok = T && (!T.audio || T.keyFound) && SCALES[T.scale];
    const root = ok ? T.root : 5;
    const sc = ok ? SCALES[T.scale] : SCALES.minor;
    return (n) => root + sc[((n % 7) + 7) % 7] + 12 * Math.floor(n / 7);
  }
  // Dub siren: a square tone whose pitch climbs and falls four times, with echo.
  siren(t, sd, gain = 1) {
    const c = this.ctx;
    const dur = 1.9;
    this.mark('siren', t, dur);
    const o = c.createOscillator();
    o.type = 'square';
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.Q.value = 2;
    const g = c.createGain();
    const part = dur / 4;
    o.frequency.setValueAtTime(620, t);
    for (let i = 0; i < 4; i++) {
      o.frequency.exponentialRampToValueAtTime(1500, t + (i + 0.55) * part);
      o.frequency.exponentialRampToValueAtTime(620, t + (i + 1) * part);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    g.gain.setValueAtTime(0.22, t + dur - 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(this.out(gain, 0.4, sd));
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  // Laser: three quick shots, each a tone falling from very high to low.
  laser(t, sd, gain = 1) {
    const step = clamp(sd * 2, 0.16, 0.3);
    this.mark('laser', t, step * 2 + 0.25);
    const dest = this.out(gain, 0.35, sd);
    for (let i = 0; i < 3; i++) {
      const a = t + i * step;
      this.osc(a, dest, 'sawtooth', 160, 0.2, 0.22, { a: 0.002, rel: 0.04, f0: 4200 - i * 500, sweep: 0.19 });
      this.osc(a, dest, 'square', 80, 0.2, 0.1, { a: 0.002, rel: 0.04, f0: 2100 - i * 250, sweep: 0.19 });
    }
  }
  // Party whistle: short, short, long, with the flutter of the pea inside it.
  whistle(t, sd, gain = 1) {
    const c = this.ctx;
    this.mark('whistle', t, 0.95);
    const dest = this.out(gain, 0.2, sd);
    for (const [at, len] of [[0, 0.11], [0.17, 0.11], [0.34, 0.55]]) {
      const a = t + at;
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(2350, a);
      o.frequency.exponentialRampToValueAtTime(2750, a + 0.03);
      const lfo = c.createOscillator();
      lfo.frequency.value = 42;
      const bend = c.createGain();
      bend.gain.value = 190;
      lfo.connect(bend).connect(o.frequency);
      const trem = c.createGain();
      trem.gain.value = 0.7;
      const depth = c.createGain();
      depth.gain.value = 0.3;
      lfo.connect(depth).connect(trem.gain);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, a);
      g.gain.exponentialRampToValueAtTime(0.2, a + 0.012);
      g.gain.setValueAtTime(0.2, a + len - 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, a + len);
      o.connect(trem).connect(g).connect(dest);
      o.start(a);
      lfo.start(a);
      o.stop(a + len + 0.05);
      lfo.stop(a + len + 0.05);
      this.noise(a, dest, { dur: len, type: 'bandpass', f: 2700, q: 6, vel: 0.12, attack: 0.01 });
    }
  }
  // Sweep down: the opposite of a riser. Bright noise that falls and fades, for the moment after a drop.
  sweep(t, dur, dest = this.fx) {
    const c = this.ctx;
    this.mark('sweep', t, dur);
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.5;
    bp.frequency.setValueAtTime(9500, t);
    bp.frequency.exponentialRampToValueAtTime(260, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(dest);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
    this.osc(t, dest, 'sawtooth', 70, dur * 0.7, 0.06, { a: 0.01, rel: dur * 0.25, f0: 900, sweep: dur * 0.7 });
  }
  // Kick roll: one bar of kick drums that double in speed, quarter notes to sixteenths.
  kickRoll(t, sd, p, dest = this.fx) {
    this.mark('kickroll', t, sd * 16);
    // through the clipper, and with a harder click, so that the kicks are heard on small speakers too
    const ws = this.shaper(4);
    const trim = this.ctx.createGain();
    trim.gain.value = 0.8;
    ws.connect(trim).connect(dest);
    for (let i = 0; i < 16; i++) {
      const every = i < 8 ? 4 : i < 12 ? 2 : 1;
      if (i % every) continue;
      const a = t + i * sd;
      const vel = 0.7 + (i / 16) * 0.3;
      this.kick(a, ws, { ...p, dec: Math.min(p.dec, sd * every * 0.9) }, vel);
      this.noise(a, dest, { dur: 0.022, type: 'bandpass', f: 2800, q: 0.8, vel: vel * 0.45 });
    }
  }
  // Hat roll: one bar of trap hi-hats, each beat cut finer than the last, the rolls climbing and falling in tone.
  hatRoll(t, sd, dest = this.fx) {
    this.mark('hatroll', t, sd * 16);
    [2, 4, 8, 6].forEach((n, b) => {
      for (let i = 0; i < n; i++) {
        const pr = i / n;
        const f = b === 2 ? 6500 + pr * 5000 : b === 3 ? 11000 - pr * 4500 : 8500;
        this.noise(t + (b * 4 + (i * 4) / n) * sd, dest, { dur: n > 4 ? 0.03 : 0.05, f, vel: (i === 0 ? 0.5 : 0.32) + (b >= 2 ? pr * 0.15 : 0) });
      }
    });
  }
  // 808 drop: a long sub-bass note that punches and then falls, driven into the clipper so it is heard on small speakers.
  drop808(t, gain = 1) {
    const c = this.ctx;
    const dur = 2.6;
    this.mark('drop808', t, dur);
    const dest = this.up(gain);
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(62, t + 0.09);
    o.frequency.exponentialRampToValueAtTime(36, t + 1.9);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9, t + 0.006);
    g.gain.setValueAtTime(0.9, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.12, t + 2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    // the same fall an octave up, quieter: the part of the note a laptop can play
    const o2 = c.createOscillator();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(380, t);
    o2.frequency.exponentialRampToValueAtTime(124, t + 0.09);
    o2.frequency.exponentialRampToValueAtTime(72, t + 1.9);
    const g2 = c.createGain();
    g2.gain.value = 0.4;
    o2.connect(g2).connect(g);
    o2.start(t);
    o2.stop(t + dur + 0.05);
    g.connect(this.shaper(2.5)).connect(dest);
    // the same note pushed much harder, with its lowest part taken out: the buzz that carries on small speakers
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 110;
    const buzz = c.createGain();
    buzz.gain.value = 0.9;
    g.connect(this.shaper(9)).connect(hp).connect(buzz).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    this.noise(t, dest, { dur: 0.014, f: 2200, vel: 0.3 });
  }
  // Deep horn ("braam"): the huge low brass hit of film trailers. A low note, its octave and its fifth, as thick saw waves.
  braam(t, gain = 1) {
    const c = this.ctx;
    const dur = 2.9;
    this.mark('braam', t, dur);
    const dest = this.up(gain);
    const key = this.padKey();
    let m = 24 + key(0);
    if (m < 28) m += 12;
    const f0 = mtof(m);
    const ws = this.shaper(4);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.4;
    lp.frequency.setValueAtTime(180, t);
    lp.frequency.exponentialRampToValueAtTime(3200, t + 0.22);
    lp.frequency.exponentialRampToValueAtTime(1100, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.05);
    g.gain.setValueAtTime(0.5, t + 1.3);
    g.gain.exponentialRampToValueAtTime(0.08, t + 2.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [mult, v] of [[1, 0.3], [2, 0.42], [2.997, 0.26], [4, 0.26], [5.993, 0.12]]) {
      for (const detune of [-14, 14]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.detune.value = detune;
        o.frequency.setValueAtTime(f0 * mult * 0.94, t);
        o.frequency.exponentialRampToValueAtTime(f0 * mult, t + 0.12);
        const og = c.createGain();
        og.gain.value = v;
        o.connect(og).connect(ws);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    }
    ws.connect(lp).connect(g).connect(dest);
    const room = c.createGain();
    room.gain.value = 0.5 * gain;
    g.connect(room).connect(this.reverb);
    this.noise(t, dest, { dur: 0.6, type: 'lowpass', f: 3000, f2: 200, vel: 0.25 });
    this.osc(t, dest, 'sine', f0, 0.9, 0.3, { a: 0.005, rel: 0.5, f0: f0 * 1.6, sweep: 0.2 });
  }
  // Wobble bass: one bar of a growling low note whose filter opens and shuts in time, faster towards the end.
  wobble(t, sd, gain = 1) {
    const c = this.ctx;
    const dur = sd * 16;
    this.mark('wobble', t, dur);
    const dest = this.up(gain);
    const key = this.padKey();
    let m = 24 + key(0);
    if (m < 28) m += 12;
    const f0 = mtof(m);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 7;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.42, t + 0.01);
    g.gain.setValueAtTime(0.42, t + dur - 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [type, mult, detune, v] of [['sawtooth', 2, -10, 0.5], ['sawtooth', 2, 10, 0.5], ['square', 4, 0, 0.22], ['sine', 1, 0, 0.45]]) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f0 * mult;
      o.detune.value = detune;
      const og = c.createGain();
      og.gain.value = v;
      o.connect(og).connect(type === 'sine' ? g : lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    // two slow wobbles, two quick ones, then a triplet: "wub, wub, wub-wub, wub-wub-wub"
    lp.frequency.setValueAtTime(140, t);
    for (const [at, len] of [[0, 4], [4, 4], [8, 2], [10, 2], [12, 4 / 3], [12 + 4 / 3, 4 / 3], [12 + 8 / 3, 4 / 3]]) {
      const a = t + at * sd;
      lp.frequency.setValueAtTime(140, a);
      lp.frequency.exponentialRampToValueAtTime(2600, a + len * sd * 0.45);
      lp.frequency.exponentialRampToValueAtTime(140, a + len * sd * 0.98);
    }
    lp.connect(this.shaper(5)).connect(g).connect(dest);
  }
  // Hard kicks: one bar of four kick drums pushed hard into the clipper, with the off-beat rumble of hard techno.
  hardKicks(t, sd, gain = 1) {
    const c = this.ctx;
    this.mark('hardkick', t, sd * 16);
    const dest = this.up(gain);
    const ws = this.shaper(9);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3800;
    const out = c.createGain();
    out.gain.value = 0.55;
    ws.connect(lp).connect(out).connect(dest);
    const len = Math.min(0.34, sd * 3.4);
    for (let b = 0; b < 4; b++) {
      const a = t + b * 4 * sd;
      this.osc(a, ws, 'sine', 55, len, 2.6, { a: 0.001, rel: 0.05, f0: 330, sweep: 0.07 });
      this.osc(a, dest, 'triangle', 210, 0.03, 0.45, { a: 0.001, rel: 0.03, f0: 950, sweep: 0.03 }); // the knock at the front
      this.noise(a, dest, { dur: 0.02, f: 3000, vel: 0.35 });
      this.osc(a + 2 * sd, ws, 'sine', 46, sd * 1.5, 0.45, { a: 0.02, rel: 0.05 });
    }
  }
  // Log drum: one bar of the amapiano bass drum, the low note answered by the notes above it, off the beat.
  logDrum(t, sd, gain = 1) {
    this.mark('logdrum', t, sd * 16);
    const dest = this.up(gain);
    const key = this.padKey();
    const donk = this.shaper(3);
    const donkOut = this.ctx.createGain();
    donkOut.gain.value = 0.75;
    donk.connect(donkOut).connect(dest);
    for (const [s, n, len] of [[0, 0, 3], [3, 0, 2], [6, 2, 2], [8, 0, 2], [11, 3, 2], [14, 2, 2]]) {
      let m = 36 + key(n);
      while (m > 50) m -= 12;
      const a = t + s * sd;
      this.bass(a, dest, m, len * sd, 'log', 0.9, 800);
      this.osc(a, donk, 'sine', mtof(m + 12), Math.min(len * sd, 0.16), 0.9, { a: 0.002, rel: 0.09, f0: mtof(m + 12) * 1.6, sweep: 0.05 }); // the woody "donk" an octave up
      this.osc(a, dest, 'triangle', mtof(m + 24), 0.05, 0.3, { a: 0.001, rel: 0.06, f0: mtof(m + 31), sweep: 0.03 }); // the knock at the front
    }
  }
  // The 808 cowbell: two square waves through a band-pass.
  bell(t, dest, f, vel, dec = 0.3) {
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(9000, f * 2.6);
    bp.Q.value = 1.1;
    bp.connect(dest);
    this.osc(t, bp, 'square', f, dec * 0.45, vel, { a: 0.001, rel: dec * 0.55 });
    this.osc(t, bp, 'square', f * 1.48, dec * 0.45, vel * 0.8, { a: 0.001, rel: dec * 0.55 });
  }
  // Phonk bell: one bar of the cowbell line of drift phonk, eighth notes with a quick turn at the end.
  phonk(t, sd, gain = 1) {
    this.mark('phonk', t, sd * 16);
    const dest = this.out(gain, 0.22, sd);
    const key = this.padKey();
    let base = 60 + key(0); // the line starts between the G above middle C and the F sharp above that
    if (base < 67) base += 12;
    for (const [s, n] of [[0, 0], [2, 0], [4, 2], [6, 0], [8, 4], [10, 3], [12, 2], [13, 1], [14, 0]]) this.bell(t + s * sd, dest, mtof(base + key(n) - key(0)), 0.5, Math.min(0.34, sd * 1.9));
  }
  bass(t, dest, midi, dur, type, vel, cut) {
    while (midi > 50) midi -= 12;
    while (midi < 33) midi += 12;
    const f = mtof(midi);
    if (type === 'sub') {
      this.osc(t, dest, 'sine', f, dur, vel, { rel: 0.06 });
      this.osc(t, this.filt(t, dest, 500), 'triangle', f * 2, dur, vel * 0.25);
    } else if (type === '808') {
      this.osc(t, dest, 'sine', f, dur * 1.1, vel * 1.1, { a: 0.002, rel: 0.25, f0: f * 2.2, sweep: 0.04 });
    } else if (type === 'rumble') {
      this.osc(t, this.filt(t, dest, 140), 'triangle', f, dur * 0.9, vel * 0.75, { rel: 0.03 });
    } else if (type === 'reese') {
      const fl = this.filt(t, dest, cut * 0.7, 2, cut * 1.6, dur * 0.6);
      this.osc(t, fl, 'sawtooth', f * 2, dur, vel * 0.3, { detune: -18, rel: 0.05 });
      this.osc(t, fl, 'sawtooth', f * 2, dur, vel * 0.3, { detune: 18, rel: 0.05 });
      this.osc(t, dest, 'sine', f, dur, vel * 0.85, { rel: 0.05 });
    } else if (type === 'log') {
      // log drum (amapiano): a woody, pitched thump that bends down into the note
      const fl = this.filt(t, dest, 900, 1.2, 2600, 0.06);
      this.osc(t, fl, 'triangle', f * 2, Math.min(dur, 0.22), vel * 0.5, { a: 0.002, rel: 0.08, f0: f * 3.2, sweep: 0.05 });
      this.osc(t, dest, 'sine', f, dur * 1.1, vel * 0.95, { a: 0.002, rel: 0.12, f0: f * 1.6, sweep: 0.06 });
    } else if (type === 'psy') {
      // psytrance: a short, tight, filtered saw between the kicks, with a sine under it
      const fl = this.filt(t, dest, cut * 0.45, 5, cut * 2.4, Math.min(0.07, dur * 0.7));
      this.osc(t, fl, 'sawtooth', f * 2, dur * 0.75, vel * 0.45, { a: 0.002, rel: 0.025 });
      this.osc(t, dest, 'sine', f, dur * 0.75, vel * 0.55, { a: 0.002, rel: 0.025 });
    } else if (type === 'wobble') {
      // dubstep wobble: a low-pass filter opened and closed by a slow oscillator, in eighths or sixteenths of the beat
      const c = this.ctx;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 6;
      lp.frequency.value = 700;
      const lfo = c.createOscillator();
      lfo.frequency.value = (this.bpm / 60) * (dur > (60 / this.bpm) * 1.5 ? 2 : 4);
      const depth = c.createGain();
      depth.gain.value = 600;
      lfo.connect(depth).connect(lp.frequency);
      lfo.start(t);
      lfo.stop(t + dur + 0.1);
      const out = c.createGain();
      out.gain.value = 0.55;
      lp.connect(this.shaper(4)).connect(out).connect(dest);
      this.osc(t, lp, 'sawtooth', f * 2, dur, vel * 0.4, { detune: -10, rel: 0.04 });
      this.osc(t, lp, 'sawtooth', f * 2, dur, vel * 0.4, { detune: 10, rel: 0.04 });
      this.osc(t, dest, 'sine', f, dur, vel * 0.7, { rel: 0.04 });
    } else if (type === 'growl') {
      // a growling bass: saw and square pushed into the clipper, through a band-pass that moves like a vowel
      const c = this.ctx;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 4;
      bp.frequency.setValueAtTime(300, t);
      bp.frequency.exponentialRampToValueAtTime(1800, t + dur * 0.5);
      bp.frequency.exponentialRampToValueAtTime(400, t + dur);
      const out = c.createGain();
      out.gain.value = 0.8;
      bp.connect(this.shaper(6)).connect(out).connect(dest);
      this.osc(t, bp, 'sawtooth', f * 2, dur, vel * 0.5, { detune: -14, rel: 0.03 });
      this.osc(t, bp, 'square', f * 2, dur, vel * 0.4, { detune: 14, rel: 0.03 });
      this.osc(t, dest, 'sine', f, dur, vel * 0.7, { rel: 0.03 });
    } else if (type === 'hard') {
      // hardstyle reverse bass: a distorted note on the off-beat after the kick
      const c = this.ctx;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      const out = c.createGain();
      out.gain.value = 0.5;
      const ws = this.shaper(7);
      ws.connect(lp).connect(out).connect(dest);
      this.osc(t, ws, 'sine', f, dur * 0.9, vel * 1.6, { a: 0.003, rel: 0.03, f0: f * 1.5, sweep: 0.03 });
      this.osc(t, dest, 'sine', f, dur * 0.9, vel * 0.4, { a: 0.003, rel: 0.03 });
    } else if (type === 'saw') {
      const fl = this.filt(t, dest, cut * 0.5, 1.5, cut * 1.5, 0.12);
      this.osc(t, fl, 'sawtooth', f, dur, vel * 0.5);
      this.osc(t, dest, 'sine', f, dur, vel * 0.6);
    } else {
      const fl = this.filt(t, dest, cut * 0.35, 3, cut * 1.3, 0.1);
      this.osc(t, fl, 'square', f, dur, vel * 0.35);
      this.osc(t, dest, 'sine', f, dur, vel * 0.6);
    }
  }
  chord(t, dest, midis, dur, type, vel, cut) {
    const n = midis.length;
    const v = vel / n;
    if (type === 'keys') {
      const fl = this.filt(t, dest, cut * 1.2, 0.7, cut * 3, 0.15);
      midis.forEach((m) => {
        this.osc(t, fl, 'triangle', mtof(m), Math.max(dur, 0.18), v * 1.5, { rel: 0.2 });
        this.osc(t, fl, 'sine', mtof(m) * 2, Math.max(dur, 0.18), v * 0.4, { rel: 0.15 });
      });
    } else if (type === 'stab') {
      const fl = this.filt(t, dest, cut * 0.6, 4, cut * 3, 0.12);
      midis.forEach((m) => this.osc(t, fl, 'sawtooth', mtof(m), 0.12, v * 1.1, { rel: 0.12 }));
    } else if (type === 'rhodes') {
      // electric piano: a soft sine with a bell-like overtone that dies away quickly
      midis.forEach((m) => {
        const f = mtof(m);
        this.osc(t, dest, 'sine', f, Math.max(dur, 0.25), v * 1.6, { a: 0.005, rel: 0.35 });
        this.osc(t, dest, 'sine', f * 2, 0.18, v * 0.35, { a: 0.002, rel: 0.2 });
        this.osc(t, dest, 'sine', f * 3, 0.06, v * 0.12, { a: 0.001, rel: 0.08 });
      });
    } else if (type === 'strings') {
      // a string section: detuned saws with a soft attack, through a gentle low-pass
      const fl = this.filt(t, dest, cut * 1.1, 0.6);
      midis.forEach((m) => [-12, 0, 12].forEach((dt) => this.osc(t, fl, 'sawtooth', mtof(m), Math.max(dur, 0.2), v * 0.4, { detune: dt, a: Math.min(0.08, dur * 0.3), rel: 0.25 })));
    } else if (type === 'supersaw') {
      const fl = this.filt(t, dest, cut * 2.2, 0.8);
      midis.forEach((m) => [-16, 0, 16].forEach((dt) => this.osc(t, fl, 'sawtooth', mtof(m), dur * 0.9, v * 0.55, { detune: dt, a: 0.006, rel: 0.09 })));
      this.osc(t, fl, 'sawtooth', mtof(midis[0] + 12), dur * 0.9, v * 0.5, { detune: 7, rel: 0.09 });
    } else {
      const fl = this.filt(t, dest, cut * 0.9, 0.7);
      midis.forEach((m) => [-9, 9].forEach((dt) => this.osc(t, fl, 'sawtooth', mtof(m), dur, v * 0.5, { detune: dt, a: Math.min(0.35, dur * 0.3), rel: 0.5 })));
    }
  }
  lead(t, dest, midi, dur, type, vel, cut) {
    const f = mtof(midi);
    if (type === 'acid') {
      const fl = this.filt(t, dest, cut * 0.5, 14, cut * 4, 0.1);
      this.osc(t, fl, 'sawtooth', f / 4, dur * 0.8, vel * 0.7, { rel: 0.03 });
    } else if (type === 'sawlead') {
      const fl = this.filt(t, dest, cut * 2.5, 1);
      [-12, 0, 12].forEach((dt) => this.osc(t, fl, 'sawtooth', f, dur, vel * 0.33, { detune: dt, rel: 0.08 }));
    } else if (type === 'bell') {
      this.osc(t, dest, 'sine', f, 0.3, vel * 0.5, { a: 0.002, rel: 0.4 });
      this.osc(t, dest, 'sine', f * 3, 0.1, vel * 0.12, { a: 0.002, rel: 0.15 });
    } else if (type === 'kalimba') {
      // thumb piano: a soft round note with a small metallic click
      this.osc(t, dest, 'sine', f, 0.22, vel * 0.55, { a: 0.002, rel: 0.3 });
      this.osc(t, dest, 'triangle', f * 2, 0.1, vel * 0.1, { a: 0.002, rel: 0.12 });
      this.osc(t, dest, 'sine', f * 4, 0.03, vel * 0.16, { a: 0.001, rel: 0.05 });
    } else if (type === 'screech') {
      // hardstyle screech: a bright, distorted saw that bends up into the note
      const c = this.ctx;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2200;
      bp.Q.value = 1.4;
      const g = c.createGain();
      g.gain.value = 0.35;
      bp.connect(this.shaper(5)).connect(g).connect(dest);
      this.osc(t, bp, 'sawtooth', f, dur, vel * 0.6, { a: 0.004, rel: 0.06, f0: f * 0.94, sweep: 0.05 });
      this.osc(t, bp, 'sawtooth', f, dur, vel * 0.5, { a: 0.004, rel: 0.06, detune: 20 });
    } else if (type === 'tumbi') {
      // tumbi: a thin, bright plucked string
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 500;
      hp.connect(dest);
      const fl = this.filt(t, hp, cut * 2.5, 3, cut * 6, 0.05);
      this.osc(t, fl, 'sawtooth', f, 0.09, vel * 0.5, { a: 0.001, rel: 0.07 });
      this.osc(t, fl, 'square', f, 0.06, vel * 0.25, { a: 0.001, rel: 0.05, detune: 6 });
    } else {
      const fl = this.filt(t, dest, cut * 1.2, 2, cut * 4, 0.1);
      this.osc(t, fl, 'square', f, Math.min(dur, 0.2), vel * 0.35, { rel: 0.12 });
      this.osc(t, fl, 'sawtooth', f, Math.min(dur, 0.2), vel * 0.2, { detune: 8, rel: 0.12 });
    }
    // a little echo on leads
    if (this.cur) this.cur.send.gain.value = this.cur.ui.send;
  }
  riser(t, dur, dest = this.fx) {
    this.mark('riser', t, dur);
    this.noise(t, dest, { dur, type: 'bandpass', f: 300, f2: 9000, q: 1.5, vel: 0.5, attack: dur * 0.95 });
    this.osc(t, dest, 'sawtooth', 880, dur, 0.08, { a: dur * 0.9, rel: 0.02, f0: 110, sweep: dur });
  }
  impact(t, gain = 1) {
    this.mark('boom', t, 0.7);
    const dest = this.up(gain);
    this.noise(t, dest, { dur: 1.6, type: 'lowpass', f: 9000, f2: 300, vel: 0.5 });
    this.osc(t, dest, 'sine', 35, 0.7, 0.8, { a: 0.002, rel: 0.3, f0: 120, sweep: 0.3 });
  }
  // Rewind: the sound of a record spun backwards, speeding up and then dragging to a stop.
  rewind(t, gain = 1) {
    const dur = 0.9;
    this.mark('rewind', t, dur);
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.5;
    const g = c.createGain();
    bp.frequency.setValueAtTime(700, t);
    bp.frequency.exponentialRampToValueAtTime(4200, t + dur * 0.35);
    bp.frequency.exponentialRampToValueAtTime(250, t + dur);
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(900, t + dur * 0.35);
    o.frequency.exponentialRampToValueAtTime(50, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.04);
    g.gain.setValueAtTime(0.5, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp);
    o.connect(bp);
    bp.connect(g).connect(this.up(gain));
    src.start(t);
    o.start(t);
    src.stop(t + dur + 0.05);
    o.stop(t + dur + 0.05);
  }
  scratch(t, dur, gain = 1) {
    this.mark('scratch', t, dur);
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3;
    const g = c.createGain();
    g.gain.value = 0;
    const moves = 6;
    for (let i = 0; i < moves; i++) {
      const a = t + (i * dur) / moves;
      const b = a + (dur / moves) * 0.8;
      const up = i % 2 === 0;
      bp.frequency.setValueAtTime(up ? 500 : 2600, a);
      bp.frequency.exponentialRampToValueAtTime(up ? 2600 : 500, b);
      o.frequency.setValueAtTime(up ? 90 : 420, a);
      o.frequency.exponentialRampToValueAtTime(up ? 420 : 90, b);
      g.gain.setValueAtTime(0.5, a);
      g.gain.setValueAtTime(0, b);
    }
    src.connect(bp);
    o.connect(bp);
    bp.connect(g).connect(this.up(gain));
    src.start(t);
    o.start(t);
    src.stop(t + dur + 0.05);
    o.stop(t + dur + 0.05);
  }

  // ---- state for the screen ----
  state() {
    if (!this.playing) return null;
    const info = (d) => {
      if (!d.track) return { name: d.name, active: false };
      const ls = this.g - d.start;
      const bar = Math.floor(ls / 16);
      const sec = d.track.barSec[clamp(bar, 0, d.track.bars - 1)];
      return { name: d.name, active: d.active, track: d.track, bar, step: ((ls % 16) + 16) % 16, progress: clamp(ls / 16 / d.track.bars, 0, 1), section: ls < 0 ? 'cued' : sec.n, ui: d.ui, live: d === this.cur };
    };
    return { bpm: this.bpm, A: info(this.decks.A), B: info(this.decks.B), cur: this.cur.name, tr: this.tr ? { type: this.tr.type, p: clamp((this.g - this.tr.start) / this.tr.len, 0, 1), from: this.tr.from.name, to: this.tr.to.name } : null, next: this.next, nextTrans: this.transFor(this.cur.track, this.next) };
  }

  // ---- recording the set to a file ----
  record() {
    if (this.rec) return;
    const chunks = [];
    const rec = (this.rec = new MediaRecorder(this.recDest.stream));
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `ai-dj-set-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${rec.mimeType.includes('mp4') ? 'm4a' : 'webm'}`;
      a.click();
      this.rec = null;
    };
    rec.start();
  }
  stopRecord() {
    if (this.rec) this.rec.stop();
  }
}

// the air horn, the trumpet and the other brass (horns.js)
Object.assign(Engine.prototype, HornMethods);

export { MUSIC, TRANS, HARD, BRIDGE };

