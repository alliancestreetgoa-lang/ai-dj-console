// One command surface for the hardware view, automation and future planner tools.
// Local files use independent Web Audio decks. Existing generated sets keep their engine.
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export class ControllerAudio {
  constructor(engine, ui, notify) {
    this.engine = engine; this.ui = ui; this.notify = notify;
    this.values = { master: .85, xf: .5, pads: .625, depth: .35, beat: .5 };
    this.decks = Object.fromEntries(['A','B','C','D'].map(n => [n, {name:n, title:'LOAD A LOCAL TRACK', buffer:null, playing:false, offset:0, started:0, rate:1, bpm:124, cue:0, cues:[], memory:[], memoryIndex:0, mode:'sampler', page:0, loop:false, loopIn:0, loopOut:0, slip:false, vinyl:true, range:8}]));
    this.colour = 'filter'; this.effect = 'echo'; this.fxChannel = 'A'; this.fxOn = false;
    this.listeners = new Set(); this.auto = false;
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
      d.trim=gain(); d.low=eq('lowshelf',150); d.mid=eq('peaking',1000); d.hi=eq('highshelf',5000);
      d.hp=eq('highpass',20); d.lp=eq('lowpass',20000); d.fader=gain(); d.xf=gain(); d.analyser=c.createAnalyser(); d.analyser.fftSize=256;
      d.trim.connect(d.low).connect(d.mid).connect(d.hi).connect(d.hp).connect(d.lp).connect(d.fader).connect(d.xf).connect(d.analyser).connect(this.output);
      d.send=gain(); d.send.gain.value=0; d.delay=c.createDelay(4); d.delay.delayTime.value=.24; d.feedback=gain(); d.feedback.gain.value=.35;
      d.lp.connect(d.send).connect(d.delay).connect(d.feedback).connect(d.delay); d.delay.connect(d.fader);
      d.rev=gain(); d.rev.gain.value=0; d.lp.connect(d.rev).connect(this.engine.reverb);
      d.data=new Uint8Array(256);
    }
  }
  position(n) {
    const d=this.decks[n]; if (!d.buffer) return 0;
    let p=d.offset+(d.playing?(this.engine.ctx.currentTime-d.started)*d.rate:0);
    if (d.loop && p>=d.loopOut) p=d.loopIn+(p-d.loopIn)%(d.loopOut-d.loopIn);
    return clamp(p,0,d.buffer.duration);
  }
  async load(n,file) {
    if(!this.decks[n])throw new Error('Deck must be A, B, C or D.');
    await this.ready(); const buffer=await this.engine.ctx.decodeAudioData(await file.arrayBuffer());
    if (!buffer.duration) throw new Error('This file has no audio.');
    this.pause(n); Object.assign(this.decks[n],{buffer,title:file.name,offset:0,cue:0,cues:[],memory:[],loop:false});
    this.notify(`Deck ${n}: ${file.name}. Set the track BPM in the deck panel for accurate beat loops.`);
    this.emit('load',n);
  }
  play(n) {
    const d=this.decks[n]; if (!d.buffer) throw new Error(`Load an audio file into deck ${n} first. The top Play button controls the existing AI set.`);
    if (d.playing) return;
    if (d.offset>=d.buffer.duration) d.offset=0;
    const s=this.engine.ctx.createBufferSource(); s.buffer=d.buffer; s.playbackRate.value=d.rate;
    s.loop=d.loop; s.loopStart=d.loopIn; s.loopEnd=d.loopOut; s.connect(d.trim);
    d.source=s; d.started=this.engine.ctx.currentTime; d.playing=true;
    s.onended=()=>{if(d.source===s){d.offset=d.buffer.duration;d.playing=false;d.source=null;}};
    s.start(0,d.offset);
  }
  pause(n) {const d=this.decks[n]; d.offset=this.position(n); d.playing=false; if(d.source){d.source.onended=null;d.source.stop();d.source.disconnect();d.source=null;}}
  seek(n,p) {const d=this.decks[n], on=d.playing;this.pause(n);d.offset=clamp(p,0,d.buffer?.duration||0);if(on)this.play(n);}
  rate(n,r) {const d=this.decks[n],p=this.position(n);d.offset=p;d.started=this.engine.ctx.currentTime;d.rate=clamp(r,.5,2);if(d.source)d.source.playbackRate.setTargetAtTime(d.rate,this.engine.ctx.currentTime,.02);}
  loop(n,beats) {
    const d=this.decks[n]; if(!d.buffer) throw new Error('Load a local track for looping.');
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
      case 'seek': if(!d.buffer)throw new Error('Jog seeking requires a local track.');this.seek(n,Number(value));break;
      case 'jump': if(!d.buffer)throw new Error('Beat jump requires a local track.');this.seek(n,this.position(n)+Number(value)*60/d.bpm);break;
      case 'loop': this.loop(n,Number(value)||4);break;
      case 'in': if(!d.buffer)throw new Error('Loop points require a local track.');d.loopIn=this.position(n);break;
      case 'out': if(!d.buffer)throw new Error('Loop points require a local track.');d.loopOut=this.position(n);if(d.loopOut<=d.loopIn+.01)throw new Error('Set OUT after IN.');d.loop=true;if(d.source){d.source.loopStart=d.loopIn;d.source.loopEnd=d.loopOut;d.source.loop=true;}break;
      case 'exit': if(d.loopOut<=d.loopIn)throw new Error('Set a loop first.');d.loop=!d.loop;if(d.source)d.source.loop=d.loop;break;
      case 'memory': d.memory.push(this.position(n)); d.memory.sort((a,b)=>a-b);this.notify(`Deck ${n}: memory cue saved`);break;
      case 'delete': d.memory.splice(d.memoryIndex,1);break;
      case 'call': if(d.loop){const span=(d.loopOut-d.loopIn)*(value>0?2:.5);d.loopOut=Math.min(d.buffer.duration,d.loopIn+span);if(d.source)d.source.loopEnd=d.loopOut;}else if(d.memory.length){d.memoryIndex=(d.memoryIndex+Number(value)+d.memory.length)%d.memory.length;this.seek(n,d.memory[d.memoryIndex]);}else throw new Error('No memory cues saved.');break;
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
        if(d.mode==='hotcue') {if(!d.buffer)throw new Error('Load a track to use hot cues.');const k=d.page*8+i;if(d.cues[k]==null)d.cues[k]=this.position(n);else {if(d.slip)d.slipReturn={time:this.engine.ctx.currentTime,position:this.position(n),playing:d.playing};this.seek(n,d.cues[k]);this.play(n);}}
        if(d.mode==='beatjump') await this.command('jump',n,[-1,1,-2,2,-4,4,-8,8][i]*2**d.page);
        if(d.mode==='sampler'||d.mode==='padfx'){const id=this.padBank(d)[i];if(id)this.ui.padDown(id);}
        break;
      }
      case 'release': {
        if(d.mode==='sampler'||d.mode==='padfx'){const id=this.padBank(d)[Number(value)];if(id)this.ui.padUp(id);}
        if(d.slipReturn){const r=d.slipReturn;this.seek(n,r.position+(this.engine.ctx.currentTime-r.time)*d.rate);if(!r.playing)this.pause(n);d.slipReturn=null;}break;
      }
      case 'deletecue': delete d.cues[d.page*8+Number(value)]; break;
      case 'colorType': if(!['filter','echo','noise','crush'].includes(value))throw new Error('Unknown color effect.');this.colour=value;this.engine.setColour(value);for(const deck of Object.values(this.decks)){deck.hp.frequency.setTargetAtTime(20,this.engine.ctx.currentTime,.03);deck.lp.frequency.setTargetAtTime(20000,this.engine.ctx.currentTime,.03);deck.send.gain.setTargetAtTime(0,this.engine.ctx.currentTime,.03);}break;
      case 'effect': if(!['echo','reverb','filter'].includes(value))throw new Error('Unsupported effect');this.effect=value;this.applyFx();break;
      case 'assign': if(!['A','B','THRU'].includes(value))throw new Error('Invalid crossfader assignment.');d.assign=value;this.set('xf',this.values.xf);break;
      case 'fxChannel': this.fxChannel=n;this.applyFx();break;
      case 'fx': this.fxOn=!this.fxOn;this.applyFx();break;
      case 'auto': if(!this.auto&&Object.values(this.decks).filter(x=>x.playing).length>1)throw new Error('Auto DJ needs one playing deck and its paired deck loaded but paused.');this.auto=!this.auto;this.notify(`Local-deck Auto DJ ${this.auto?'on':'off'}. Load both decks; it crossfades over up to eight bars, with a smooth equal-power fade.`);break;
      case 'set': this.set(value.key,value.value);break;
      case 'stop': for(const name of Object.keys(this.decks))this.pause(name);this.ui.stopPads();this.auto=false;break;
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
        else {this.engine.userSet('color',v);this.notify('Noise / crush Color FX act on the generated engine bus.');}
      }
      if(k==='tempo')this.rate(n,1+(v-.5)*2*d.range/100);
      if(k==='color'){if(this.colour==='filter')this.engine.userSet(`${n}-filter`,v);else this.engine.userSet('color',v);}else if(k!=='feel'&&k!=='tempo')this.engine.userSet(key,v);
    }else if(key==='xf'){for(const deck of Object.values(this.decks)){const side=deck.assign||(['A','C'].includes(deck.name)?'A':'B');ramp(deck.xf.gain,side==='THRU'?1:(side==='A'?(v===1?0:Math.cos(v*Math.PI/2)):Math.sin(v*Math.PI/2)));}this.engine.userSet(key,v);}
    else if(key==='master'){this.engine.setVolume(v);const slider=document.querySelector('#vol');if(slider){slider.value=String(v);slider.dispatchEvent(new Event('input',{bubbles:true}));}}
    else if(key==='pads')this.engine.userSet('pads',v);
    else if(key==='depth'||key==='beat'){this.values[key]=v;this.applyFx();}
    else throw new Error(`Unsupported control: ${key}`);
    this.values[key]=v;
  }
  applyFx() {for(const d of Object.values(this.decks)){const on=this.fxOn&&d.name===this.fxChannel;d.send.gain.setTargetAtTime(on&&this.effect==='echo'?this.values.depth:0,this.engine.ctx.currentTime,.03);d.rev.gain.setTargetAtTime(on&&this.effect==='reverb'?this.values.depth:0,this.engine.ctx.currentTime,.03);d.delay.delayTime.setTargetAtTime(60/d.bpm*[.125,.25,.5,1,2,4][Math.min(5,Math.floor(this.values.beat*6))],this.engine.ctx.currentTime,.03);if(this.effect==='filter')d.lp.frequency.setTargetAtTime(on?200+this.values.depth*8000:20000,this.engine.ctx.currentTime,.03);}}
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
  snapshot(){return {values:{...this.values},auto:this.auto,colour:this.colour,effect:this.effect,fxOn:this.fxOn,decks:Object.fromEntries(Object.entries(this.decks).map(([n,d])=>[n,{title:d.title,loaded:!!d.buffer,playing:d.playing,position:this.position(n),duration:d.buffer?.duration||0,bpm:d.bpm,rate:d.rate,loop:d.loop,mode:d.mode,page:d.page,cues:[...d.cues]}]))};}
}
