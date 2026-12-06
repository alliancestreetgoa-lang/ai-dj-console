// One command surface for the hardware view, automation and future planner tools.
// Local files use independent Web Audio decks. Existing generated sets keep their engine.
import { detectKey } from './engine.js';
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
// ACTIVE PART / PART ISO / FX PART SELECT on a file: real stems need a separation engine, so the parts are frequency
// bands: DRUMS = below 200 Hz and above 6 kHz (kick, hats), VOCAL = 300 Hz - 3 kHz, INST = 200-300 Hz and 3-6 kHz.
const EDGES = [200, 300, 3000, 6000];
const BAND_PART = ['drums', 'inst', 'vocal', 'inst', 'drums'];
const PART_ORDER = ['drums', 'vocal', 'inst'];
export class ControllerAudio {
  constructor(engine, ui, notify) {
    this.engine = engine; this.ui = ui; this.notify = notify;
    this.values = { master: .85, xf: .5, pads: .625, depth: .35, beat: .5 };
    this.decks = Object.fromEntries(['A','B','C','D'].map(n => [n, {name:n, detune:0, parts:{drums:true,vocal:true,inst:true}, iso:-1, inputOn:true, title:'LOAD A LOCAL TRACK', buffer:null, playing:false, offset:0, started:0, rate:1, bpm:124, cue:0, cues:[], memory:[], memoryIndex:0, mode:'sampler', page:0, loop:false, loopIn:0, loopOut:0, slip:false, vinyl:true, range:8}]));
    this.colour = 'filter'; this.effect = 'echo'; this.fxChannel = 'A'; this.fxOn = false;
    this.listeners = new Set(); this.auto = false;
    this.cued = new Set(); this.fxParts = new Set(); this.hooks = {}; this.mic = null;
    Object.assign(this.values, {'headphones-mix': .5, 'headphones-level': .5, mic1: .6, mic2: .2, 'mic-hi': .5, 'mic-low': .5, booth: 1});
  }
  async ready() {
    if (!await this.engine.wake()) throw new Error('Click a control to enable audio.');
    if (this.output) return;
    const c = this.engine.ctx;
    this.output = c.createGain(); this.output.gain.value = 1;
    this.output.connect(this.engine.pre);
    for (const d of Object.values(this.decks)) {
      const gain = () => c.createGain();
      const eq = (type,f) => {const n=c.createBiquadFilter(); n.type=type; n.frequency.value=f; return n;};
      d.input=gain(); d.trim=gain(); d.low=eq('lowshelf',150); d.mid=eq('peaking',1000); d.hi=eq('highshelf',5000);
      d.hp=eq('highpass',20); d.lp=eq('lowpass',20000); d.fader=gain(); d.xf=gain(); d.analyser=c.createAnalyser(); d.analyser.fftSize=256;
      d.input.connect(d.trim);
      // all parts on: straight through; a part off: the five bands, each on or off
      d.dry=gain(); d.trim.connect(d.dry).connect(d.low);
      d.bands=EDGES.concat([0]).map((_,i)=>{let node=d.trim;if(i>0){const f=eq('highpass',EDGES[i-1]);node.connect(f);node=f;}if(i<EDGES.length){const f=eq('lowpass',EDGES[i]);node.connect(f);node=f;}const g=gain();g.gain.value=0;node.connect(g).connect(d.low);return g;});
      d.cueG=gain();
      d.low.connect(d.mid).connect(d.hi).connect(d.hp).connect(d.lp).connect(d.fader).connect(d.xf).connect(d.cueG).connect(d.analyser).connect(this.output);
      d.send=gain(); d.send.gain.value=0; d.delay=c.createDelay(4); d.delay.delayTime.value=.24; d.feedback=gain(); d.feedback.gain.value=.35;
      d.fxBand=eq('allpass',1000); d.lp.connect(d.fxBand);
      d.fxBand.connect(d.send).connect(d.delay).connect(d.feedback).connect(d.delay); d.delay.connect(d.fader);
      d.rev=gain(); d.rev.gain.value=0; d.fxBand.connect(d.rev).connect(this.engine.reverb);
      d.space=gain(); d.space.gain.value=0; d.lp.connect(d.space).connect(this.engine.reverb);
      d.data=new Uint8Array(256);
    }
  }
  position(n) {
    const d=this.decks[n]; if (!d.buffer) return 0;
    if (d.reversing) return clamp(d.rev0.p-(this.engine.ctx.currentTime-d.rev0.time)*this.speed(d),0,d.buffer.duration);
    let p=d.offset+(d.playing?(this.engine.ctx.currentTime-d.started)*this.speed(d):0);
    if (d.loop && p>=d.loopOut) p=d.loopIn+(p-d.loopIn)%(d.loopOut-d.loopIn);
    return clamp(p,0,d.buffer.duration);
  }
  speed(d) {return d.rate*2**(d.detune/1200);}
  // PITCH colour FX and KEY: the deck's pitch in cents (it changes the speed too, like a record)
  detune(n,c) {const d=this.decks[n],p=this.position(n);d.offset=p;d.started=this.engine.ctx.currentTime;d.detune=clamp(c,-1200,1200);if(d.source)d.source.detune.setTargetAtTime(d.detune,this.engine.ctx.currentTime,.02);}
  async load(n,file) {
    if(!this.decks[n])throw new Error('Deck must be A, B, C or D.');
    await this.ready(); const buffer=await this.engine.ctx.decodeAudioData(await file.arrayBuffer());
    if (!buffer.duration) throw new Error('This file has no audio.');
    this.pause(n); Object.assign(this.decks[n],{buffer,title:file.name,offset:0,cue:0,cues:[],memory:[],loop:false,rbuf:null,key:undefined,detune:0});
    this.notify(`Deck ${n}: ${file.name}. Set the track BPM in the deck panel for accurate beat loops.`);
    this.emit('load',n);
  }
  play(n) {
    const d=this.decks[n]; if (!d.buffer) throw new Error(`Load an audio file into deck ${n} first. The top Play button controls the existing AI set.`);
    if (d.playing) return;
    if (d.offset>=d.buffer.duration) d.offset=0;
    const s=this.engine.ctx.createBufferSource(); s.buffer=d.buffer; s.playbackRate.value=d.rate; s.detune.value=d.detune;
    s.loop=d.loop; s.loopStart=d.loopIn; s.loopEnd=d.loopOut; s.connect(d.input);
    d.source=s; d.started=this.engine.ctx.currentTime; d.playing=true;
    s.onended=()=>{if(d.source===s){d.offset=d.buffer.duration;d.playing=false;d.source=null;}};
    s.start(0,d.offset);
  }
  pause(n) {const d=this.decks[n]; if(d.reversing)this.reverseUp(n); d.offset=this.position(n); d.playing=false; if(d.source){d.source.onended=null;d.source.stop();d.source.disconnect();d.source=null;}}
  seek(n,p) {const d=this.decks[n], on=d.playing;this.pause(n);d.offset=clamp(p,0,d.buffer?.duration||0);if(on)this.play(n);}
  rate(n,r) {const d=this.decks[n],p=this.position(n);d.offset=p;d.started=this.engine.ctx.currentTime;d.rate=clamp(r,.5,2);if(d.source)d.source.playbackRate.setTargetAtTime(d.rate,this.engine.ctx.currentTime,.02);}
  loop(n,beats) {
    const d=this.decks[n]; if(!d.buffer) throw new Error('LOAD a file first to loop it.');
    d.loopIn=this.position(n); d.loopOut=Math.min(d.buffer.duration,d.loopIn+beats*60/d.bpm);
    if(d.loopOut-d.loopIn<.01) throw new Error('Loop is too close to the end of the track.');
    d.loop=true; if(d.source){d.source.loopStart=d.loopIn;d.source.loopEnd=d.loopOut;d.source.loop=true;}
  }
  emit(action,deck,value) {for(const fn of this.listeners)fn({action,deck,value});}
  async command(action, n='A', value) {
    if(!['A','B','C','D'].includes(n)) throw new Error('Deck must be A, B, C or D.');
    if(['seek','jump','loop','tempo','bpm','page','call','pad','release','deletecue'].includes(action)&&!Number.isFinite(Number(value)))throw new Error('Control value must be finite.');
    await this.ready(); const d=this.decks[n];
    switch(action) {
      case 'play': d.playing?this.pause(n):this.play(n); break;
      case 'pause': this.pause(n); break;
      case 'cue': if(d.playing){this.pause(n);d.offset=d.cue;}else{d.cue=this.position(n);this.notify(`Deck ${n}: cue set at ${d.cue.toFixed(2)}s`);} break;
      case 'seek': if(!d.buffer)throw new Error(`Deck ${n}: LOAD a file first to move through it.`);this.seek(n,Number(value));break;
      case 'jump': if(!d.buffer)throw new Error(`Deck ${n}: LOAD a file first to beat jump.`);this.seek(n,this.position(n)+Number(value)*60/d.bpm);break;
      case 'loop': this.loop(n,Number(value)||4);break;
      case 'in': if(!d.buffer)throw new Error(`Deck ${n}: LOAD a file first to set a loop.`);d.loopIn=this.position(n);break;
      case 'out': if(!d.buffer)throw new Error(`Deck ${n}: LOAD a file first to set a loop.`);d.loopOut=this.position(n);if(d.loopOut<=d.loopIn+.01)throw new Error('Set OUT after IN.');d.loop=true;if(d.source){d.source.loopStart=d.loopIn;d.source.loopEnd=d.loopOut;d.source.loop=true;}break;
      case 'exit': if(d.loopOut<=d.loopIn)throw new Error('Set a loop first.');d.loop=!d.loop;if(d.source)d.source.loop=d.loop;break;
      case 'memory': d.memory.push(this.position(n)); d.memory.sort((a,b)=>a-b);this.notify(`Deck ${n}: memory cue saved`);break;
      case 'delete': d.memory.splice(d.memoryIndex,1);break;
      case 'call': if(d.loop){const span=(d.loopOut-d.loopIn)*(value>0?2:.5);d.loopOut=Math.min(d.buffer.duration,d.loopIn+span);if(d.source)d.source.loopEnd=d.loopOut;}else{if(!d.buffer)throw new Error(`Deck ${n}: LOAD a file first.`);const p=this.position(n),list=[...d.memory,...d.cues.filter(x=>x!=null),d.cue].sort((x,y)=>x-y),t=value<0?[...list].reverse().find(x=>x<p-1.5):list.find(x=>x>p+.5);if(t!=null)this.seek(n,t);else this.seek(n,p+Math.sign(value)*16*60/d.bpm);}break;
      case 'quantize': this.engine.quantize=this.engine.quantize===false;break;
      case 'slip': d.slip=!d.slip;this.notify(`Deck ${n}: slip ${d.slip?'on — hot cues return to the running position on release':'off'}`);break;
      case 'vinyl': d.vinyl=!d.vinyl;break;
      case 'range': d.range=({8:16,16:50,50:8})[d.range];this.notify(`Deck ${n}: tempo range ±${d.range}%`);break;
      case 'sync': {const other=this.decks[({A:'B',B:'A',C:'D',D:'C'})[n]];this.rate(n,other.bpm*other.rate/d.bpm);break;}
      case 'tempo': this.rate(n,1+(Number(value)-.5)*2*d.range/100);this.values[`${n}-tempo`]=clamp(+value);break;
      case 'bpm': if(!Number.isFinite(+value)||+value<40||+value>240)throw new Error('BPM must be between 40 and 240.');d.bpm=+value;break;
      case 'mode': if(!['hotcue','padfx','beatjump','sampler'].includes(value))throw new Error('Unknown pad mode.');d.mode=value;break;
      case 'page': d.page=(d.page+Number(value)+4)%4;break;
      case 'pad': {
        const i=Number(value);if(!Number.isInteger(i)||i<0||i>7)throw new Error('Pad must be 0–7.');
        if(d.mode==='hotcue') {if(!d.buffer)throw new Error(`Deck ${n}: LOAD a file first to use hot cues.`);const k=d.page*8+i;if(d.cues[k]==null)d.cues[k]=this.position(n);else {if(d.slip)d.slipReturn={time:this.engine.ctx.currentTime,position:this.position(n),playing:d.playing};this.seek(n,d.cues[k]);this.play(n);}}
        if(d.mode==='beatjump') await this.command('jump',n,[-1,1,-2,2,-4,4,-8,8][i]*2**d.page);
        if(d.mode==='sampler'||d.mode==='padfx'){const id=this.padBank(d)[i];if(id)this.ui.padDown(id);}
        break;
      }
      case 'release': {
        if(d.mode==='sampler'||d.mode==='padfx'){const id=this.padBank(d)[Number(value)];if(id)this.ui.padUp(id);}
        if(d.slipReturn){const r=d.slipReturn;this.seek(n,r.position+(this.engine.ctx.currentTime-r.time)*this.speed(d));if(!r.playing)this.pause(n);d.slipReturn=null;}break;
      }
      case 'deletecue': delete d.cues[d.page*8+Number(value)]; break;
      case 'colorType': if(!['filter','echo','noise','crush','space','pitch'].includes(value))throw new Error('Unknown color effect.');this.colour=value;this.engine.setColour(['space','pitch'].includes(value)?'filter':value);this.engine.userSet('color',.5);for(const deck of Object.values(this.decks)){deck.space.gain.setTargetAtTime(0,this.engine.ctx.currentTime,.03);if(deck.detune&&!deck.keyShift)this.detune(deck.name,0);deck.hp.frequency.setTargetAtTime(20,this.engine.ctx.currentTime,.03);deck.lp.frequency.setTargetAtTime(20000,this.engine.ctx.currentTime,.03);deck.send.gain.setTargetAtTime(0,this.engine.ctx.currentTime,.03);}break;
      case 'effect': if(!['echo','reverb','filter'].includes(value))throw new Error('Unsupported effect');this.effect=value;this.applyFx();break;
      case 'assign': if(!['A','B','THRU'].includes(value))throw new Error('Invalid crossfader assignment.');d.assign=value;this.set('xf',this.values.xf);break;
      case 'fxChannel': this.fxChannel=n;this.applyFx();break;
      case 'fx': this.fxOn=!this.fxOn;this.applyFx();break;
      case 'auto': if(!this.auto&&Object.values(this.decks).filter(x=>x.playing).length>1)throw new Error('Auto DJ needs one playing deck and its paired deck loaded but paused.');this.auto=!this.auto;this.notify(`Local-deck Auto DJ ${this.auto?'on':'off'}. Load both decks; it crossfades over up to eight bars, with a smooth equal-power fade.`);break;
      case 'set': this.set(value.key,value.value);break;
      case 'stop': for(const name of Object.keys(this.decks))this.pause(name);this.ui.stopPads();this.auto=false;break;
      case 'part': {if(!PART_ORDER.includes(value))throw new Error('Unknown part.');d.parts[value]=!d.parts[value];d.iso=-1;this.applyParts(n);this.notify(`Deck ${n} ${value.toUpperCase()}: ${d.parts[value]?'on':'off'} (parts are split by frequency on your own files).`);break;}
      case 'iso': {d.iso=d.iso>=2?-1:d.iso+1;for(const p of PART_ORDER)d.parts[p]=d.iso<0||PART_ORDER[d.iso]===p;this.applyParts(n);this.notify(`Channel ${({A:1,B:2,C:3,D:4})[n]} PART ISO: ${d.iso<0?'all parts':PART_ORDER[d.iso].toUpperCase()+' only'}.`);break;}
      case 'fxpart': {if(!PART_ORDER.includes(value))throw new Error('Unknown part.');this.fxParts.has(value)?this.fxParts.delete(value):this.fxParts.add(value);this.applyFx();this.notify(`Beat FX on: ${this.fxParts.size?[...this.fxParts].map(x=>x.toUpperCase()).join(' + '):'the whole channel'}.`);break;}
      case 'listen': {this.cued.has(n)?this.cued.delete(n):this.cued.add(n);this.applyCue();this.notify(this.cued.size?`Headphone CUE: channel ${[...this.cued].map(x=>({A:1,B:2,C:3,D:4})[x]).join(' + ')} up front, the rest at the MIXING level (one output in a browser, so the cue plays on your speakers).`:'Headphone CUE off.');break;}
      case 'cueclear': this.cued.clear();this.applyCue();this.notify('Headphone CUE off on every channel.');break;
      case 'input': d.inputOn=!d.inputOn;d.input.gain.setTargetAtTime(d.inputOn?1:0,this.engine.ctx.currentTime,.02);this.notify(`Channel ${({A:1,B:2,C:3,D:4})[n]} input ${d.inputOn?'on: your file':'off'}.`);break;
      case 'key': await this.keySync(n);break;
      case 'reverse': value?this.reverseDown(n):this.reverseUp(n);break;
      case 'mic': await this.micToggle();break;
      default: throw new Error(`Unsupported controller command: ${action}`);
    }
    this.emit(action,n,value); return this.snapshot();
  }
  padBank(d) {const banks=[['horn','siren','laser','whistle','scratch','rewind','trumpet','fanfare'],['riser','sweep','fill','kickroll','hatroll','boom','baraat','tutari'],['drop808','braam','wobble','hardkick','logdrum','phonk','ukgbass','afroperc'],['junglebreak','ravestab','frenchchop','hyperzap','horn','trumpet','fill','boom']];return banks[d.mode==='padfx'?(d.page+1)%4:d.page];}
  set(key,v) {
    if(!Number.isFinite(+v))throw new Error('Control value must be a finite number.');v=clamp(+v);
    const [n,k]=key.split('-'), d=this.decks[n], t=this.engine.ctx.currentTime;
    const ramp=(p,x)=>p.setTargetAtTime(x,t,.025);
    if(d && ['trim','low','mid','hi','fader','filter','color','tempo','feel'].includes(k)){
      if(k==='trim')ramp(d.trim.gain,10**((v-.5)*24/20));
      if(['low','mid','hi'].includes(k))ramp(d[k].gain,v<.5?(v-.5)*80:(v-.5)*18);
      if(k==='fader')ramp(d.fader.gain,v*v);
      if(k==='filter'||k==='color'){
        if(k==='filter'||this.colour==='filter'){ramp(d.hp.frequency,v>.53?20*(300**((v-.5)*2)):20);ramp(d.lp.frequency,v<.47?120*(166.67**(v*2)):20000);}
        else if(this.colour==='echo')ramp(d.send.gain,Math.abs(v-.5));
        else if(this.colour==='space'){ramp(d.space.gain,Math.abs(v-.5)*2.4);ramp(d.hp.frequency,v>.5?20*(40**((v-.5)*2)):20);}
        else if(this.colour==='pitch'){d.keyShift=false;this.detune(n,(v-.5)*2*700);}
        else {this.engine.userSet('color',v);this.notify('Noise / crush Color FX act on the generated engine bus.');}
      }
      if(k==='tempo')this.rate(n,1+(v-.5)*2*d.range/100);
      if(k==='color'){if(this.colour==='filter')this.engine.userSet(`${n}-filter`,v);else if(this.colour==='space')this.engine.userSet(`${n}-rev`,Math.abs(v-.5)*2);else if(this.colour!=='pitch')this.engine.userSet('color',v);}else if(k!=='feel'&&k!=='tempo')this.engine.userSet(key,v);
    }else if(key==='xf'){for(const deck of Object.values(this.decks)){const side=deck.assign||(['A','C'].includes(deck.name)?'A':'B');ramp(deck.xf.gain,side==='THRU'?1:(side==='A'?(v===1?0:Math.cos(v*Math.PI/2)):Math.sin(v*Math.PI/2)));}this.engine.userSet(key,v);}
    else if(key==='master'){this.engine.setVolume(v);const slider=document.querySelector('#vol');if(slider){slider.value=String(v);slider.dispatchEvent(new Event('input',{bubbles:true}));}}
    else if(key==='pads')this.engine.userSet('pads',v);
    else if(key==='headphones-mix'||key==='headphones-level'){this.values[key]=v;this.applyCue();}
    else if(key==='booth'){this.values[key]=v;if(this.hooks.voice)this.hooks.voice(v);}
    else if(['mic1','mic2','mic-hi','mic-low'].includes(key)){this.values[key]=v;this.applyMic();}
    else if(key==='depth'||key==='beat'){this.values[key]=v;this.applyFx();}
    else throw new Error(`Unsupported control: ${key}`);
    this.values[key]=v;
  }
  applyFx() {
    const one=this.fxParts.size===1?[...this.fxParts][0]:null, t=this.engine.ctx.currentTime;
    for(const n of ['A','B']){const on=this.fxOn&&n===this.fxChannel;this.engine.userSet(`${n}-echo`,on&&this.effect==='echo'?this.values.depth:0);this.engine.userSet(`${n}-rev`,on&&this.effect==='reverb'?this.values.depth:0);}
    for(const d of Object.values(this.decks)){d.fxBand.type=one==='drums'?'lowpass':one==='vocal'?'bandpass':one==='inst'?'highpass':'allpass';d.fxBand.frequency.setTargetAtTime(one==='drums'?250:one==='vocal'?1000:one==='inst'?3000:1000,t,.03);d.fxBand.Q.value=one==='vocal'?.9:.7;}
    for(const d of Object.values(this.decks)){const on=this.fxOn&&d.name===this.fxChannel;d.send.gain.setTargetAtTime(on&&this.effect==='echo'?this.values.depth:0,this.engine.ctx.currentTime,.03);d.rev.gain.setTargetAtTime(on&&this.effect==='reverb'?this.values.depth:0,this.engine.ctx.currentTime,.03);d.delay.delayTime.setTargetAtTime(60/d.bpm*[.125,.25,.5,1,2,4][Math.min(5,Math.floor(this.values.beat*6))],this.engine.ctx.currentTime,.03);if(this.effect==='filter')d.lp.frequency.setTargetAtTime(on?200+this.values.depth*8000:20000,this.engine.ctx.currentTime,.03);}}
  async demo() {
    await this.ready(); await this.command('stop');
    const c=this.engine.ctx, sr=c.sampleRate;
    for(const [index,d] of Object.values(this.decks).entries()){
      const buffer=c.createBuffer(1,sr*16, sr), out=buffer.getChannelData(0), beat=.5;
      for(let i=0;i<out.length;i++){
        const t=i/sr, local=t%beat, step=Math.floor(t/beat), hat=t%(beat/2);
        const kick=Math.sin(2*Math.PI*(48*local+4*(1-Math.exp(-local*35))))*Math.exp(-local*22)*.24;
        const bass=Math.sin(2*Math.PI*[55,65.406,73.416,82.407][index]*t)*Math.exp(-local*9)*.1;
        const hiss=(Math.sin(i*12.9898)*43758.5453%1)*Math.exp(-hat*130)*.035;
        const clap=step%2?Math.sin(i*3.24)*Math.exp(-local*65)*.06:0;
        out[i]=kick+bass+hiss+clap;
      }
      Object.assign(d,{buffer,title:`Demo ${index+1} · 120 BPM`,offset:0,bpm:120,cue:0,cues:[],memory:[],loop:false,rate:1});
      this.values[`${d.name}-tempo`]=.5;
    }
    this.emit('demo');
  }
  tick() {
    if(!this.auto||!this.output){this.transition=null;return;}
    if(!this.transition){
      const active=Object.values(this.decks).find(d=>d.playing&&!d.loop&&d.buffer.duration-this.position(d.name)<Math.min(32*60/d.bpm,d.buffer.duration/2));
      if(!active)return;
      const other=this.decks[({A:'B',B:'A',C:'D',D:'C'})[active.name]];
      if(!other.buffer||other.playing)return;
      // Set routing before starting the new source, avoiding a full-volume burst.
      active.assign=['A','C'].includes(active.name)?'A':'B';
      other.assign=active.assign==='A'?'B':'A';
      this.set('xf',active.assign==='A'?0:1);
      other.offset=other.cue;
      this.play(other.name);
      this.transition={from:active.name,to:other.name,started:this.engine.ctx.currentTime,duration:Math.max(.1,(active.buffer.duration-this.position(active.name))/active.rate)};
    }
    const tr=this.transition,p=clamp((this.engine.ctx.currentTime-tr.started)/tr.duration);
    const eased=p*p*(3-2*p);
    this.set('xf',['A','C'].includes(tr.from)?eased:1-eased);
    if(p>=1){this.pause(tr.from);this.auto=false;this.transition=null;this.notify('Auto DJ transition complete.');}
  }
  applyParts(n){const d=this.decks[n],t=this.engine.ctx.currentTime,all=PART_ORDER.every(p=>d.parts[p]);d.dry.gain.setTargetAtTime(all?1:0,t,.02);d.bands.forEach((g,i)=>g.gain.setTargetAtTime(all?0:d.parts[BAND_PART[i]]?1:0,t,.02));}
  // headphone CUE in a browser (one output): the cued channels stay up front, the others drop to the MIXING level
  cueGain(n){if(!this.cued.size)return 1;return this.cued.has(n)?.5+this.values['headphones-level']:this.values['headphones-mix'];}
  applyCue(){if(!this.output)return;const t=this.engine.ctx.currentTime;for(const d of Object.values(this.decks))d.cueG.gain.setTargetAtTime(this.cueGain(d.name),t,.03);}
  // KEY: move this deck's pitch to the nearest key that matches the other deck (it changes the speed too)
  async keySync(n){
    const d=this.decks[n],o=this.decks[({A:'B',B:'A',C:'D',D:'C'})[n]];
    if(!d.buffer||!o.buffer)throw new Error('KEY needs a file on both decks of the pair.');
    this.notify('KEY: finding the keys…');
    if(d.key===undefined)d.key=await detectKey(d.buffer);if(o.key===undefined)o.key=await detectKey(o.buffer);
    if(!d.key||!o.key)throw new Error('KEY: no clear key in one of the songs.');
    const rel=k=>(k.root+(k.scale==='minor'?3:0))%12; // a minor key and its relative major share their notes
    let s=((rel(o.key)-rel(d.key))%12+12)%12;if(s>6)s-=12;
    if(Math.abs(s)>3)throw new Error(`KEY: ${NOTES[d.key.root]} ${d.key.scale} and ${NOTES[o.key.root]} ${o.key.scale} are ${Math.abs(s)} semitones apart, too far to match without changing the song too much.`);
    d.keyShift=true;this.detune(n,s*100+o.detune);
    this.notify(`KEY: deck ${n} ${s===0?'is already in key':`moved ${s>0?'up':'down'} ${Math.abs(s)} semitone${Math.abs(s)>1?'s':''}`} to match ${NOTES[o.key.root]} ${o.key.scale} (the speed changes with it).`);
  }
  // REVERSE (held): the record plays backwards; on release it carries on where it would have been (slip) or from where it stopped
  reverseDown(n){
    const d=this.decks[n];if(!d.buffer||!d.playing)throw new Error('Play a file on this deck to reverse it.');if(d.reversing)return;
    if(!d.rbuf){const b=d.buffer,r=this.engine.ctx.createBuffer(b.numberOfChannels,b.length,b.sampleRate);for(let c=0;c<b.numberOfChannels;c++){const src=b.getChannelData(c),dst=r.getChannelData(c);for(let i=0,L=src.length;i<L;i++)dst[i]=src[L-1-i];}d.rbuf=r;}
    const p=this.position(n),now=this.engine.ctx.currentTime;
    if(d.source){d.source.onended=null;d.source.stop();d.source.disconnect();d.source=null;}
    const s=this.engine.ctx.createBufferSource();s.buffer=d.rbuf;s.playbackRate.value=d.rate;s.detune.value=d.detune;s.connect(d.input);s.start(0,Math.max(0,d.buffer.duration-p));
    Object.assign(d,{rsource:s,reversing:true,rev0:{p,time:now}});
  }
  reverseUp(n){
    const d=this.decks[n];if(!d.reversing)return;
    const now=this.engine.ctx.currentTime,held=now-d.rev0.time,back=clamp(d.rev0.p-held*this.speed(d),0,d.buffer.duration);
    d.rsource.stop();d.rsource.disconnect();d.rsource=null;d.reversing=false;
    d.offset=d.slip?clamp(d.rev0.p+held*this.speed(d),0,d.buffer.duration):back;d.playing=false;this.play(n);
  }
  // MIC: the computer's microphone into the mix, with level, echo and a two-band EQ
  async micToggle(){
    await this.ready();
    if(this.mic){this.mic.stream.getTracks().forEach(x=>x.stop());this.mic.src.disconnect();this.mic=null;this.notify('MIC off.');return;}
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('This browser has no microphone access.');
    let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:false}});}catch(e){throw new Error('MIC: the browser did not allow the microphone.');}
    const c=this.engine.ctx,src=c.createMediaStreamSource(stream),g=c.createGain(),lo=c.createBiquadFilter(),hi=c.createBiquadFilter(),send=c.createGain(),delay=c.createDelay(2),fb=c.createGain();
    lo.type='lowshelf';lo.frequency.value=200;hi.type='highshelf';hi.frequency.value=4000;delay.delayTime.value=.32;fb.gain.value=.35;
    src.connect(lo).connect(hi).connect(g).connect(this.output);g.connect(send).connect(delay).connect(fb).connect(delay);delay.connect(this.output);
    this.mic={stream,src,g,lo,hi,send};this.applyMic();
    this.notify('MIC on. Use headphones or keep the mic away from the speakers, or it will howl. MIC LEVEL, MIC ECHO, HI and LOW shape it.');
  }
  applyMic(){const m=this.mic;if(!m)return;const t=this.engine.ctx.currentTime,v=this.values;m.g.gain.setTargetAtTime(v.mic1*v.mic1*2,t,.03);m.send.gain.setTargetAtTime(v.mic2*.8,t,.03);m.hi.gain.setTargetAtTime((v['mic-hi']-.5)*24,t,.03);m.lo.gain.setTargetAtTime((v['mic-low']-.5)*24,t,.03);}
  snapshot(){return {values:{...this.values},auto:this.auto,colour:this.colour,effect:this.effect,fxOn:this.fxOn,decks:Object.fromEntries(Object.entries(this.decks).map(([n,d])=>[n,{title:d.title,loaded:!!d.buffer,playing:d.playing,position:this.position(n),duration:d.buffer?.duration||0,bpm:d.bpm,rate:d.rate,loop:d.loop,mode:d.mode,page:d.page,cues:[...d.cues]}]))};}
}
