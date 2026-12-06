import assert from 'node:assert/strict';
import { ControllerAudio } from '../public/js/controller-audio.js';
// The controls that were "unavailable" before 6 Dec 2026: parts, PART ISO, headphone CUE, PITCH, REVERSE, inputs.
const param=()=>({value:0,setTargetAtTime(v){assert.ok(Number.isFinite(v));this.value=v;}});
const node=()=>({gain:param(),frequency:param(),delayTime:param(),playbackRate:param(),detune:param(),Q:param(),connect(n){return n},disconnect(){},start(){},stop(){},getByteTimeDomainData(a){a.fill(128);}});
const ctx={currentTime:0,sampleRate:44100,createGain:node,createBiquadFilter:node,createAnalyser:node,createDelay:node,createBufferSource:node,
  createBuffer:(ch,len,sr)=>{const d=[...Array(ch)].map(()=>new Float32Array(len));return {numberOfChannels:ch,length:len,sampleRate:sr,duration:len/sr,getChannelData:i=>d[i]};}};
const engine={ctx,pre:node(),reverb:node(),wake:async()=>true,userSet(){},setVolume(){},setColour(){}};
const a=new ControllerAudio(engine,{padDown(){},padUp(){},stopPads(){}},()=>{});
await a.ready();
const buf=ctx.createBuffer(1,44100*60,44100);a.decks.A.buffer=buf;a.decks.B.buffer=buf;

// ACTIVE PART: all on = straight through; DRUMS off = the band path with the drum bands closed
await a.command('part','A','drums');
assert.equal(a.decks.A.dry.gain.value,0);
assert.deepEqual(a.decks.A.bands.map(b=>b.gain.value),[0,1,1,1,0]);
await a.command('part','A','drums');
assert.equal(a.decks.A.dry.gain.value,1);

// PART ISO cycles DRUMS only -> VOCAL only -> INST only -> all
await a.command('iso','A');assert.deepEqual(a.decks.A.parts,{drums:true,vocal:false,inst:false});
await a.command('iso','A');assert.deepEqual(a.decks.A.parts,{drums:false,vocal:true,inst:false});
await a.command('iso','A');await a.command('iso','A');assert.equal(a.decks.A.dry.gain.value,1);

// headphone CUE: the cued channel up front, the others at the MIXING level; master CUE clears
await a.command('listen','B');
assert.equal(a.decks.B.cueG.gain.value,1);assert.equal(a.decks.A.cueG.gain.value,.5);
await a.command('cueclear');assert.equal(a.decks.A.cueG.gain.value,1);

// PITCH colour FX: the deck plays faster, and its position follows
await a.command('colorType','A','pitch');
await a.command('play','A');
await a.command('set','A',{key:'A-color',value:1});
assert.equal(a.decks.A.detune,700);
ctx.currentTime=10;
assert.ok(Math.abs(a.position('A')-10*2**(700/1200))<1e-6);

// REVERSE (held): goes back while held, then plays on from there (no SLIP)
await a.command('set','A',{key:'A-color',value:.5});
const p0=a.position('A');
await a.command('reverse','A',true);ctx.currentTime=12;
assert.ok(Math.abs(a.position('A')-(p0-2))<1e-6);
await a.command('reverse','A',false);
assert.ok(Math.abs(a.position('A')-(p0-2))<1e-6);assert.equal(a.decks.A.playing,true);

// INPUT off mutes the channel
await a.command('input','C');assert.equal(a.decks.C.input.gain.value,0);
console.log('PASS: parts, part iso, headphone cue, pitch, reverse, input');
