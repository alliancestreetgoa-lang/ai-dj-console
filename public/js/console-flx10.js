import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ControllerAudio, clamp } from './controller-audio.js';
import { AISet } from './controller-ai.js';

// Millimetre-like scene units. The camera is orthographic and never orbits.
// Physical geometry and printed legends are separate; HTML hit targets provide keyboard access.
const JOG_DOTS=48;

export async function create({mount,engine,ui,slot,app,STYLES,PAD_ROWS=[],MOVES=[]}) {
  const W=1600,H=760, controls=[],knobs=[],faders=[],lamps=[],jogs={},meters=[];
  mount.classList.add('ddj-stage');
  const canvas=mount.querySelector('canvas'); canvas.setAttribute('aria-label','AIDJ-X4 3D controller, fixed overhead view');
  const hint=mount.querySelector('.hint3d');hint.hidden=true;
  const panel=document.createElement('div');panel.className='ddj-panel';panel.id='ddj-controller';
  panel.innerHTML='<div class="ddj-toolbar"><strong>AIDJ-X4 <span>4-CHANNEL PERFORMANCE CONTROLLER</span></strong><div><button data-action="demo">Load demo tracks</button><button data-action="auto">Auto DJ: off</button><button data-action="stop">Stop decks</button><button data-action="help">Controls & support</button></div></div><div class="ddj-trackbar"></div><p class="ddj-status" role="status" aria-live="polite">Load music into any of the four decks, or try the demo tracks. The top Play button runs your existing AI set.</p><div class="ddj-help" hidden></div>';
  mount.before(panel);
  const notify=text=>panel.querySelector('.ddj-status').textContent=text;
  const audio=new ControllerAudio(engine,ui,notify);
  const selected={A:'A',B:'B'};
  // the AI set (famous songs / AI music) lives on channels 1 and 2; a channel's INPUT switches its deck to your files
  const dj=window.__dj||{};
  const ai=new AISet({engine,app,fam:dj.fam,moves:dj.moves,ui,STYLES:STYLES||{},notify});
  audio.hooks.voice=v=>{if(dj.moves)dj.moves.voiceLevel=v;};
  const input={A:'ai',B:'ai'};
  const chAI=k=>(k==='A'||k==='B')&&input[k]==='ai';
  const onAI=n=>chAI(selected[n]);
  const PADFX_AI=['chop','build','cutfill','roll','reload','brk'];
  const DECK_ACTIONS=new Set(['play','cue','in','out','loop','exit','call','jump','sync','tempo','pad','release','deletecue']);
  // a deck button on the AI set; false = the file deck handles it (e.g. sampler pads)
  function runAI(action,n,value){
    const d=audio.decks[selected[n]];
    switch(action){
      case 'play':ai.play();return true;
      case 'cue':ai.cue();return true;
      case 'in':ai.loopIn();return true;
      case 'out':ai.loopOut();return true;
      case 'loop':case 'exit':ai.reloop();return true;
      case 'call':ai.call(value);return true;
      case 'jump':ai.jump(value);return true;
      case 'sync':case 'tempo':audio.values[`${selected[n]}-tempo`]=.5;ai.sync();return true;
      case 'pad':
        if(d.mode==='hotcue'){ai.hotCue(value,d.page);return true;}
        if(d.mode==='beatjump'){ai.jump([-1,1,-2,2,-4,4,-8,8][value]*2**d.page);return true;}
        if(d.mode==='padfx'){value<6?ai.move(PADFX_AI[value]):ui.padDown(value===6?'riser':'sweep');return true;}
        return false;
      case 'release':
        if(d.mode==='padfx'){if(value>=6)ui.padUp(value===6?'riser':'sweep');return true;}
        return d.mode!=='sampler';
      case 'deletecue':if(d.mode==='hotcue'){ai.clearHot(value,d.page);return true;}return false;
    }
    return false;
  }
  const controlKey=key=>/^[AB]-(tempo|feel)$/.test(key)?`${selected[key[0]]}-${key.split('-')[1]}`:key;
  const run=(action,n='A',value)=>{
    try{
      if(DECK_ACTIONS.has(action)&&(n==='A'||n==='B')&&onAI(n)&&runAI(action,n,value))return Promise.resolve();
      if(action==='set'){
        const key=controlKey(value.key),[ch,k]=key.split('-');
        if(k==='tempo'&&chAI(ch)){audio.values[key]=clamp(+value.value);ai.tempo(audio.values[key],audio.decks[ch].range);return Promise.resolve();}
        if(k==='color'&&audio.colour==='pitch'&&chAI(ch))ai.bend(+value.value);
      }
    }catch(e){notify(e.message);return Promise.resolve({error:e.message});}
    return audio.command(action,['set','bpm','fxChannel','assign','iso','listen','input'].includes(action)?n:(selected[n]||n),action==='set'?{...value,key:controlKey(value.key)}:value).catch(e=>{notify(e.message);return {error:e.message};});
  };
  window.__dj.controller={command:(...args)=>audio.command(...args),state:()=>audio.snapshot(),subscribe:fn=>{audio.listeners.add(fn);return()=>audio.listeners.delete(fn);},load:(n,file)=>audio.load(n,file)};
  const help=panel.querySelector('.ddj-help');
  help.innerHTML='<b>Two kinds of music</b> — channels 1 and 2 start on the <b>AI set</b> (the top Play button: famous songs or AI music); press <b>AI / FILES</b> above a channel to switch its deck to a file you LOAD. Channels 3 and 4 (the 1 / 3 and 2 / 4 buttons) are always files.<br><b>On the AI set</b> — PLAY starts or stops it; CUE saves a cue point, then jumps back to it; IN / OUT / RELOOP make real loops in a famous song; ◀ ▶ CUE / LOOP CALL halve or double a loop, or go to your saved cues; 4 BEAT JUMP and the BEAT JUMP pads jump through the song; HOT CUE pads save and recall moments; PAD FX pads are the AI DJ moves; SAMPLER pads are the DJ sounds; the jog wheel scratches and moves the song; TEMPO and SYNC set its speed; the mix-point ◀ ▶ moves when the AI mixes into the next song, LINK mixes now; DRUMS / INST bring in the AI drum machine and lead synth, VOCAL is the AI DJ voice; KEY turns on the live instruments (they play in the key); REVERSE is the rewind sound. YouTube only lets a page change a famous song\'s volume, speed and place, so EQ, filters and effects shape the AI\'s own sounds there and the full sound of your files.<br><b>On files</b> — loops, cues, hot cues, beat jumps, jog, tempo, SYNC, KEY (matches the other deck\'s key), REVERSE (held; with SLIP it carries on where it would have been), DRUMS / VOCAL / INST and PART ISO (split by frequency), EQ, filters, all colour and beat effects and FX PART SELECT.<br><b>Mixer</b> — channel CUE puts that channel up front and the others at the MIXING level (a browser has one output); master CUE clears it. MIC turns on your microphone (use headphones), with MIC LEVEL, MIC ECHO, HI and LOW. VOICE LEVEL is the AI DJ\'s voice. All commands: <code>window.__dj.controller.command(action, deck, value)</code>.';
  panel.querySelector('[data-action="help"]').onclick=()=>help.hidden=!help.hidden;
  panel.querySelector('[data-action="demo"]').onclick=async()=>{try{await audio.demo();input.A=input.B='files';for(const [n,input] of Object.entries(files)){input.parentElement.querySelector('span').textContent=audio.decks[n].title;input.parentElement.querySelector('[type=number]').value=audio.decks[n].bpm;}notify('Four demo loops loaded. Press PLAY on either deck; use 1 / 3 and 2 / 4 to switch layers.');}catch(e){notify(e.message);}};
  panel.querySelector('[data-action="auto"]').onclick=()=>run('auto');
  panel.querySelector('[data-action="stop"]').onclick=()=>run('stop');
  const files={};
  for(const n of ['A','B','C','D']){
    const row=document.createElement('label');row.className='ddj-track';row.innerHTML=`<b>${({A:1,B:2,C:3,D:4})[n]}</b><span>Load a local track</span><input type="file" accept="audio/*" aria-label="Load deck ${n}"><small>BPM</small><input class="ddj-bpm" type="number" min="40" max="240" value="124" aria-label="Deck ${n} track BPM">`;
    panel.querySelector('.ddj-trackbar').append(row);files[n]=row.querySelector('[type=file]');
    files[n].onchange=async()=>{const f=files[n].files[0];if(!f)return;try{await audio.load(n,f);if(n in input)input[n]='files';row.querySelector('span').textContent=f.name;}catch(e){notify(`Could not load audio: ${e.message}`);}};
    row.querySelector('[type=number]').onchange=e=>run('bpm',n,+e.target.value);
  }
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.setClearColor(0x101112);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.35;
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-W/2,W/2,H/2,-H/2,1,4000);
  camera.position.set(0,1800,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);
  scene.add(new THREE.HemisphereLight(0xe7edf5,0x313239,2));
  const light=new THREE.DirectionalLight(0xfff2dc,3.3);light.position.set(-450,1000,-500);light.castShadow=true;light.shadow.mapSize.set(2048,2048);Object.assign(light.shadow.camera,{left:-850,right:850,top:500,bottom:-500,near:1,far:2200});light.shadow.bias=-.0003;scene.add(light);
  const fill=new THREE.DirectionalLight(0xc7d9ff,.9);fill.position.set(700,800,300);scene.add(fill);
  const mat=(color,metalness=.4,roughness=.45)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
  const rubber=mat(0x101113,.05,.75),black=mat(0x121315,.45,.35),chrome=mat(0x899096,.92,.22),silver=mat(0xc6c5bf,.8,.3);
  const mesh=(geo,m,x,y,z)=>{const o=new THREE.Mesh(geo,m);o.position.set(x-W/2,y,z-H/2);o.castShadow=true;o.receiveShadow=true;scene.add(o);return o;};
  const box=(x,z,w,h,y=20,depth=6,m=black,r=2)=>mesh(new RoundedBoxGeometry(w,depth,h,2,r),m,x,y,z);
  const cyl=(x,z,r,y=25,h=10,m=black)=>mesh(new THREE.CylinderGeometry(r,r,h,80),m,x,y,z);
  const ring=(x,z,r,t,y,m)=>{const o=mesh(new THREE.TorusGeometry(r,t,10,100),m,x,y,z);o.rotation.x=Math.PI/2;return o;};
  box(800,380,1630,795,-28,12,mat(0x080909,.1,.9),12);
  box(800,380,1580,740,-2,34,mat(0x202225,.6,.38),10);
  box(800,380,1574,734,13,4,black,5);
  for(const x of [477,1123])box(x,380,1,722,16,1,chrome,.1);
  const print=document.createElement('canvas');print.width=W*3;print.height=H*3;
  const ctx=print.getContext('2d');ctx.scale(3,3);
  const texture=new THREE.CanvasTexture(print);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
  const plate=mesh(new THREE.PlaneGeometry(W,H),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}),800,16,380);plate.rotation.x=-Math.PI/2;plate.castShadow=false;
  const text=(s,x,z,size=8,color='#e6e8e8',align='center')=>{size=Math.max(8.5,size*1.25);ctx.fillStyle=color;ctx.font=`700 ${size}px Arial,sans-serif`;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s,x,z);};
  const line=(x,z,x2,z2,color='#777b7c')=>{ctx.strokeStyle=color;ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(x,z);ctx.lineTo(x2,z2);ctx.stroke();};
  const overlay=document.createElement('div');overlay.className='ddj-hit-layer';mount.append(overlay);
  function target(x,z,w,h,label,fn,options={}){
    const e=document.createElement(options.range?'input':'button');
    e.className='ddj-hit';e.setAttribute('aria-label',label);e.title=label;
    Object.assign(e.style,{left:`${x/W*100}%`,top:`${z/H*100}%`,width:`${w/W*100}%`,height:`${h/H*100}%`});
    if(options.range){e.type='range';e.min=0;e.max=1;e.step=.001;e.value=options.initial??.5;e.oninput=()=>fn(+e.value);e.ondblclick=()=>{e.value=options.initial??.5;fn(+e.value);};let drag=null;e.onpointerdown=ev=>{ev.preventDefault();e.focus();e.setPointerCapture(ev.pointerId);drag={x:ev.clientX,y:ev.clientY,v:+e.value};};e.onpointermove=ev=>{if(!drag)return;e.value=clamp(drag.v+(options.horizontal?ev.clientX-drag.x:drag.y-ev.clientY)/150);fn(+e.value);};const end=()=>drag=null;e.onpointerup=end;e.onpointercancel=end;e.onlostpointercapture=end;}
    else if(options.hold){e.onpointerdown=ev=>{ev.preventDefault();e.focus();e.setPointerCapture(ev.pointerId);fn(ev);};e.onpointerup=options.release;e.onpointercancel=options.release;e.onlostpointercapture=options.release;e.onkeydown=ev=>{if((ev.key===' '||ev.key==='Enter')&&!ev.repeat){ev.preventDefault();fn(ev);}};e.onkeyup=ev=>{if(ev.key===' '||ev.key==='Enter'){ev.preventDefault();options.release();}};e.onblur=options.release;}
    else e.onclick=fn;
    if(options.unavailable){e.oninput=null;e.onpointerdown=null;e.onpointermove=null;e.ondblclick=null;e.dataset.unavailable='true';e.setAttribute('aria-disabled','true');e.onclick=()=>notify(`${label}: ${options.unavailable}`);}
    overlay.append(e);controls.push({label,e});return e;
  }
  function legend(pw,ph,dark){
    const cw=512,chh=Math.max(64,Math.round(512*ph/pw)),c=document.createElement('canvas');c.width=cw;c.height=chh;
    const q=c.getContext('2d'),t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();
    let last=null;
    const draw=label=>{
      if(label===last)return;last=label;q.clearRect(0,0,cw,chh);
      let lines=String(label||'').split('\n').filter(Boolean);
      if(lines.length){
        const fit=ls=>{let sz=chh*.78/ls.length;q.font=`bold ${sz}px Arial`;const wd=Math.max(...ls.map(l=>q.measureText(l).width));return wd>cw*.92?sz*cw*.92/wd:sz;};
        let size=fit(lines);
        if(lines.length===1&&lines[0].includes(' ')&&size<chh*.45){const ws=lines[0].split(' '),m=Math.ceil(ws.length/2),two=[ws.slice(0,m).join(' '),ws.slice(m).join(' ')];const s2=fit(two);if(s2>size){lines=two;size=s2;}}
        q.font=`bold ${size}px Arial`;q.textAlign='center';q.textBaseline='middle';q.lineJoin='round';q.lineWidth=size*.16;q.strokeStyle=dark?'rgba(255,255,255,.55)':'rgba(0,0,0,.7)';q.fillStyle=dark?'#0b1015':'#f6f7f8';
        lines.forEach((l,i)=>{const y=chh/2+(i-(lines.length-1)/2)*size*1.04;q.strokeText(l,cw/2,y);q.fillText(l,cw/2,y);});
      }
      t.needsUpdate=true;
    };
    return {t,draw};
  }
  function button(x,z,w,h,label,color,fn,opts={}){
    box(x,z,w+4,h+4,19,4,rubber);
    const material=mat(color||0x222326,.15,.38);if(color){material.emissive=new THREE.Color(color);material.emissiveIntensity=.45;}
    const cap=opts.round?cyl(x,z,w/2,23,7,material):box(x,z,w,h,23,7,material,Math.min(3,h/4));
    if(opts.round)ring(x,z,w/2+2,1,24,chrome);
    // the button's name, as big as fits, on a plane above the 3D cap (so the cap cannot hide it)
    const pw=opts.round?w*.82:w*.94, ph=opts.round?h*.6:h*.88;
    const lum=color?((color>>16&255)*.3+(color>>8&255)*.59+(color&255)*.11)/255:0,lg=legend(pw,ph,lum>.55);lg.draw(label);
    const lp=mesh(new THREE.PlaneGeometry(pw,ph),new THREE.MeshBasicMaterial({map:lg.t,transparent:true,depthWrite:false}),x,27.1,z);lp.rotation.x=-Math.PI/2;lp.castShadow=false;
    cap.userData.label=lg.draw;
    const el=target(x,z,w+9,h+9,opts.aria||label,fn,opts);el.addEventListener('pointerdown',()=>{cap.position.y=21;material.emissiveIntensity=.9;});const up=()=>cap.position.y=23;el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);el.addEventListener('lostpointercapture',up);lamps.push({cap,material,el,color,active:opts.active,pad:opts.pad,role:opts.role,deck:opts.deck});return cap;
  }
  function knob(x,z,label,key,{r=15,silverCap=false,initial=.5,unavailable}={}){
    text(label,x,z-r-13,8);cyl(x,z,r+3,19,5,rubber);const cap=cyl(x,z,r,27,13,silverCap?silver:black);
    for(let j=0;j<32;j++){const a=j/32*Math.PI*2;const tooth=box(x+Math.sin(a)*r,z+Math.cos(a)*r,1.2,3,27,10,black,.3);tooth.rotation.y=-a;}
    ring(x,z,r-2, .7,34,silverCap?chrome:mat(0x54585b));
    const indicator=box(x,z-r*.55,2,r*.55,34,1,mat(0xe8e8e4,.1,.4),.3);scene.remove(indicator);cap.add(indicator);indicator.position.set(0,7,-r*.55);
    for(let j=0;j<11;j++){const a=(-.75+j/10*1.5)*Math.PI;line(x+Math.sin(a)*(r+5),z-Math.cos(a)*(r+5),x+Math.sin(a)*(r+8),z-Math.cos(a)*(r+8));}
    const el=target(x,z,r*2+15,r*2+15,`${key.startsWith('A-')?'Deck A ':key.startsWith('B-')?'Deck B ':key.startsWith('C-')?'Deck C ':key.startsWith('D-')?'Deck D ':''}${label||'Sampler level'}`,v=>run('set','A',{key,value:v}),{range:true,initial,unavailable});knobs.push({cap,key,el,initial});return cap;
  }
  function fader(x,z,h,key,label,horizontal=false,initial=.5){
    const w=horizontal?h:6, d=horizontal?6:h;box(x,z,w+4,d+4,18,3,rubber);box(x,z,w,d,20,2,mat(0x030304));
    for(let j=0;j<15;j++){const p=-h/2+j*h/14;if(horizontal){line(x+p,z-15,x+p,z-8);line(x+p,z+8,x+p,z+15);}else{line(x-18,z+p,x-8,z+p);line(x+8,z+p,x+18,z+p);}}
    const cap=box(x,z,horizontal?12:32,horizontal?32:12,27,12,black,2);const stripe=box(x,z,horizontal?2:28,horizontal?28:2,34,1,silver,.2);scene.remove(stripe);cap.add(stripe);stripe.position.set(0,7,0);
    const el=target(x,z,horizontal?h+20:42,horizontal?42:h+20,label,v=>run('set','A',{key,value:v}),{range:true,horizontal,initial});faders.push({cap,key,el,x,z,h,horizontal,initial});
  }
  function jog(x,z,n){
    cyl(x,z,151,21,12,rubber);const col=new THREE.Color(n==='A'?0x48cfdf:0xb35cef);const rgb=new THREE.MeshBasicMaterial({color:col.clone()});ring(x,z,149,2,29,rgb);
    // ring of LEDs on the jog edge: they chase round once a bar and flash on the beat
    const dots=[];for(let i=0;i<JOG_DOTS;i++){const a=i/JOG_DOTS*Math.PI*2,m=new THREE.MeshBasicMaterial({color:col.clone()});const o=mesh(new THREE.SphereGeometry(2.6,10,8),m,x+Math.sin(a)*149,31,z-Math.cos(a)*149);o.castShadow=false;dots.push(m);}ring(x,z,146,2,28,chrome);cyl(x,z,143,28,18,black);
    for(let i=0;i<64;i++){const a=i*Math.PI/32;cyl(x+Math.sin(a)*140,z+Math.cos(a)*140,4.5,35,7,rubber);}
    const c=document.createElement('canvas');c.width=c.height=1024;const q=c.getContext('2d');
    q.fillStyle='#323438';q.fillRect(0,0,1024,1024);
    for(let i=0;i<1440;i++){const a=i/1440*Math.PI*2;const b=80+40*Math.sin(a*2)+24*Math.cos(a*6);q.strokeStyle=`rgb(${b},${b+1},${b+3})`;q.lineWidth=2;q.beginPath();q.moveTo(512,512);q.lineTo(512+510*Math.cos(a),512+510*Math.sin(a));q.stroke();}
    for(let r=180;r<510;r+=2){q.strokeStyle='rgba(210,215,220,.04)';q.beginPath();q.arc(512,512,r,0,Math.PI*2);q.stroke();}
    // a white cue mark on the platter, so a turning disc is easy to see
    q.fillStyle='rgba(240,242,240,.85)';q.fillRect(500,8,24,150);q.fillStyle='rgba(240,242,240,.25)';q.fillRect(500,866,24,150);
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
    const platter=cyl(x,z,130,38,5,mat(0x8b8d90,.7,.35));const disk=mesh(new THREE.CircleGeometry(129,120),new THREE.MeshStandardMaterial({map:t,metalness:.65,roughness:.38}),x,41,z);disk.rotation.x=-Math.PI/2;
    ring(x,z,126,.6,42,chrome);cyl(x,z,57,43,4,rubber);ring(x,z,55,1,46,chrome);
    const display=document.createElement('canvas');display.width=display.height=512;const dt=new THREE.CanvasTexture(display);dt.colorSpace=THREE.SRGBColorSpace;
    const dm=mesh(new THREE.CircleGeometry(52,96),new THREE.MeshBasicMaterial({map:dt}),x,46,z);dm.rotation.x=-Math.PI/2;dm.castShadow=false;
    jogs[n]={c:display,t:dt,disk,platter,rgb,dots,col,angle:0,vel:0,src:null,srcV:0};
    let start=null;
    const el=target(x,z,282,282,`Deck ${n} jog wheel — drag to seek`,()=>{},{});el.style.borderRadius='50%';
    el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);start={x:e.clientX,p:audio.position(selected[n]),ai:onAI(n)};if(start.ai)ai.scratch(true);};el.onpointermove=e=>{if(start){const feel=audio.values[`${n}-feel`]??.5;notify(`Deck ${n} jog: ${(start.p+(e.clientX-start.x)/(5+feel*25)).toFixed(1)} seconds`);}};
    el.onpointerup=e=>{if(start){const dx=(e.clientX-start.x)/(5+(audio.values[`${n}-feel`]??.5)*25);if(start.ai){ai.scratch(false);ai.nudge(dx);}else run('seek',n,start.p+dx);start=null;}};el.onpointercancel=()=>{if(start&&start.ai)ai.scratch(false);start=null;};el.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();run('jump',n,e.key==='ArrowLeft'?-1:1);}};jogs[n].el=el;
  }
  const padLabel={A:[],B:[]};
  const PADNAME=Object.fromEntries(PAD_ROWS.flatMap(r=>r[1]).map(p=>[p[0],p[1]]));
  const MOVENAME=Object.fromEntries(MOVES.map(m=>[m[0],m[1]]));
  const mmss=v=>`${Math.floor(v/60)}:${String(Math.floor(v%60)).padStart(2,'0')}`;
  // what each pad does right now, printed on it
  function padNames(n){
    const d=audio.decks[selected[n]],a=onAI(n),base=d.page*8;
    if(d.mode==='hotcue')return [...Array(8)].map((_,i)=>{const t=a?ai.hotAt(i,d.page):d.cues[base+i]!=null?mmss(d.cues[base+i]):null;return t?`CUE ${base+i+1}\n${t}`:`SET\nCUE ${base+i+1}`;});
    if(d.mode==='beatjump')return [-1,1,-2,2,-4,4,-8,8].map(b=>{const v=b*2**d.page;return `${v<0?'◀':'▶'} ${Math.abs(v)}\nBEAT${Math.abs(v)>1?'S':''}`;});
    if(d.mode==='padfx'&&a)return [...PADFX_AI.map(id=>MOVENAME[id]||id),'Riser','Sweep down'];
    return audio.padBank(d).map(id=>PADNAME[id]||id);
  }
  for(const [n,offset] of [['A',20],['B',1120]]){
    const X=v=>offset+v, deck=()=>audio.decks[selected[n]];
    text(n==='A'?'DECK 1 / 3':'DECK 2 / 4',X(65),34,10,'#fff');text('PERFORMANCE DECK',X(220),32,8,'#83888c');
    button(X(35),75,24,24,'IN',0xffb735,()=>deck().loop?run('call',n,-1):run('in',n),{round:true,aria:`Deck ${n} loop IN`});text('IN / 4 BEAT',X(35),53,7);
    button(X(85),75,24,24,'OUT',0xffb735,()=>deck().loop?run('call',n,1):run('out',n),{round:true,aria:`Deck ${n} loop OUT`});
    button(X(135),75,22,22,'↻',0xe7a521,()=>deck().loop?run('exit',n):run('loop',n,4),{round:true,aria:`Deck ${n} reloop / exit`,active:()=>deck().loop});text('RELOOP / EXIT',X(135),53,7);
    button(X(213),74,50,17,'QUANTIZE',0xcc2343,()=>run('quantize',n),{aria:`Deck ${n} quantize`,active:()=>engine.quantize!==false});
    for(const [v,a] of [[260,-1],[288,1]])button(X(v),75,18,18,a<0?'◀':'▶',null,()=>run('call',n,a),{round:true,aria:`Deck ${n} cue / loop ${a<0?'previous':'next'}`});text('CUE / LOOP CALL',X(274),52,7);
    button(X(400),75,35,35,'LOAD',null,()=>files[selected[n]].click(),{round:true,aria:`Load selected deck ${n} audio file`});text('BROWSE',X(400),44,7);
    button(X(345),75,28,14,'BACK',null,()=>panel.scrollIntoView({behavior:'smooth'}),{aria:`Deck ${n} back to library`});
    for(const [i,label,color] of [[0,'DRUMS',0x258bd6],[1,'VOCAL',0x3bb9a3],[2,'INST',0xc657a5]]){const id=label.toLowerCase();button(X(37+i*66),139,55,25,label,color,()=>onAI(n)?ai.part(id):run('part',n,id),{aria:`Deck ${n} ${label} part on / off`,active:()=>onAI(n)?ai.partOn(id):deck().parts[id]});}
    text('ACTIVE PART',X(103),112,8);
    let revHeld=false;button(X(40),189,42,16,'REVERSE',0x7c2531,()=>{revHeld=true;onAI(n)?ai.reverse(true):run('reverse',n,true);},{aria:`Deck ${n} reverse (hold)`,hold:true,release:()=>{if(!revHeld)return;revHeld=false;onAI(n)?ai.reverse(false):run('reverse',n,false);},active:()=>!!deck().reversing});
    button(X(40),220,32,18,n==='A'?'1 / 3':'2 / 4',0x4f9eac,()=>{selected[n]=selected[n]===n?(n==='A'?'C':'D'):n;notify(`Physical deck ${n}: controlling channel ${({A:1,B:2,C:3,D:4})[selected[n]]}`);},{aria:`Deck ${n} select layer ${n==='A'?'1 or 3':'2 or 4'}`});
    button(X(286),139,25,18,'◀',null,()=>onAI(n)?ai.mixPoint(-1):run('call',n,-1),{aria:`Deck ${n} mix point earlier`});
    button(X(317),139,25,18,'▶',null,()=>onAI(n)?ai.mixPoint(1):run('call',n,1),{aria:`Deck ${n} mix point later`});
    button(X(356),139,34,18,'LINK',0x578c83,()=>onAI(n)?ai.mixNow():run('auto'),{aria:`Deck ${n} mix now (files: Auto DJ)`,active:()=>audio.auto});
    text('MIX POINT',X(317),118,7);
    knob(X(402),198,'JOG FEEL',`${n}-feel`,{r:16});
    jog(X(202),355,n);
    button(X(40),487,35,18,'SHIFT',null,()=>{deck().shift=!deck().shift;notify(`Deck ${n} shift ${deck().shift?'on':'off'}`);},{aria:`Deck ${n} shift`,active:()=>deck().shift});
    button(X(365),342,32,32,'SYNC',0x338fc9,()=>run('sync',n),{round:true,aria:`Deck ${n} beat sync`});
    button(X(412),342,30,30,'KEY',0x8a7fd0,()=>onAI(n)?ai.key():run('key',n),{round:true,aria:`Deck ${n} key sync`,active:()=>onAI(n)?!!engine.hy.on:!!deck().keyShift});
    button(X(387),405,38,17,'RESET',null,()=>deck().shift?run('range',n):run('tempo',n,.5),{aria:`Deck ${n} tempo reset (Shift: range)`});
    button(X(387),448,38,17,'SLIP',0x37649b,()=>run('slip',n),{aria:`Deck ${n} slip`,active:()=>deck().slip});
    fader(X(390),598,190,`${n}-tempo`,`Deck ${n} tempo`,false,.5);text('TEMPO',X(390),716,8);text('+',X(419),690,10);text('−',X(419),506,12);
    for(const [v,sign] of [[22,-1],[57,1]])button(X(v),538,20,20,sign<0?'◀◀':'▶▶',null,()=>run('jump',n,sign*(deck().shift?16:4)),{round:true,aria:`Deck ${n} search ${sign<0?'back':'forward'}`});text('4 BEAT JUMP',X(39),516,7);
    button(X(40),600,53,53,'CUE',0xb39331,()=>run('cue',n),{round:true,aria:`Deck ${n} cue`,role:'cue',deck:n});
    button(X(40),675,53,53,'▶ / Ⅱ',0x8baf44,()=>run('play',n),{round:true,aria:`Deck ${n} play / pause`,active:()=>deck().playing,role:'play',deck:n});
    const modes=[['HOT CUE','hotcue'],['PAD FX 1','padfx'],['BEAT JUMP','beatjump'],['SAMPLER','sampler']];
    modes.forEach(([label,id],i)=>button(X(111+i*65),534,55,17,label,0x9b79bd,()=>run('mode',n,id),{aria:`Deck ${n} ${label} mode`,active:()=>deck().mode===id}));
    text('PAD MODE',X(210),513,7);
    const colors=[0x387bc4,0x84c657,0x9861c7,0x4dc2df,0x4dc2df,0x9861c7,0x4dc2df,0x387bc4];
    for(let i=0;i<8;i++){
      let held=false;
      padLabel[n][i]=button(X(111+i%4*65),588+Math.floor(i/4)*66,55,53,'',colors[i],e=>{held=true;if(e.shiftKey||deck().shift){run('deletecue',n,i);deck().shift=false;}else run('pad',n,i);},{aria:`Deck ${n} performance pad ${i+1}`,pad:i,deck:n,hold:true,release:()=>{if(held){held=false;run('release',n,i);}}});text(String(i+1),X(111+i%4*65),691,6,'#888d92');
    }
    button(X(306),719,22,13,'◀',0xb2253d,()=>run('page',n,-1),{aria:`Deck ${n} previous pad page`});button(X(336),719,22,13,'▶',0xb2253d,()=>run('page',n,1),{aria:`Deck ${n} next pad page`});text('PAGE',X(270),719,7);
  }
  // Centre mixer: four channels, hardware order 3 / 1 / 2 / 4.
  text('AI DJ',800,34,22,'#ddd');text('AIDJ-X4',800,61,13,'#bfc4c8');
  for(const [n,x,num] of [['C',627,3],['A',739,1],['B',851,2],['D',963,4]]){
    text(String(num),x,100,13,'#fff');
    if(n==='A'||n==='B')button(x,127,62,19,'AI / FILES',null,()=>{input[n]=input[n]==='ai'?'files':'ai';notify(`Channel ${num}: the deck now controls ${input[n]==='ai'?'the AI set (top Play button)':'your file (LOAD a file into deck '+num+')'}.`);},{aria:`Channel ${num} input: AI set or your file`});
    else button(x,127,62,19,'INPUT',null,()=>run('input',n),{aria:`Channel ${num} input on / off`});
    knob(x,185,'TRIM',`${n}-trim`,{r:17,silverCap:true});
    for(const [key,z,label] of [['hi',264,'HI'],['mid',342,'MID'],['low',420,'LOW']])knob(x,z,label,`${n}-${key}`,{r:19});
    button(x,476,56,18,'PART ISO',null,()=>chAI(n)?ai.iso():run('iso',n),{aria:`Channel ${num} part isolation`});
    knob(x,526,'COLOR',`${n}-color`,{r:21});
    button(x,573,43,18,'CUE',0xc58b25,()=>run('listen',n),{aria:`Channel ${num} headphone cue (pre-listen)`,active:()=>audio.cued.has(n)});
    fader(x,630,90,`${n}-fader`,`Channel ${num} volume`,false,1);
    button(x,697,64,16,'A / THRU / B',null,()=>{const options=['A','THRU','B'],d=audio.decks[n];const next=options[(options.indexOf(d.assign||(['A','C'].includes(n)?'A':'B'))+1)%3];run('assign',n,next);notify(`Channel ${num}: crossfader ${next}`);},{aria:`Channel ${num} crossfader assignment`});
    for(let i=0;i<15;i++){const col=i>12?0xe84232:i>9?0xf5a731:0xabc548;const m=mat(col,.05,.5);m.emissive=new THREE.Color(col);m.emissiveIntensity=.02;box(x+38,430-i*12,4,7,19,2,m,1);meters.push({n,i,m});}
  }
  fader(795,730,230,'xf','Crossfader',true,.5);text('CROSSFADER',795,751,6);
  line(570,92,570,725);line(1013,92,1013,725);
  text('SOUND COLOR FX',527,55,8);
  for(const [label,id,x,z] of [['SPACE','space',507,89],['DUB ECHO','echo',547,89],['CRUSH','crush',507,130],['PITCH','pitch',547,130],['NOISE','noise',507,171],['FILTER','filter',547,171]])button(x,z,32,23,label,0xaeb5bd,()=>{run('colorType','A',id);notify(`Colour FX: ${label}. Turn a channel's COLOR knob.`);},{aria:`Sound Color FX ${label}`,active:()=>audio.colour===id});
  knob(527,234,'PARAMETER','depth',{r:17,initial:.35});
  text('MIC',527,277,9);button(527,302,48,18,'OFF / ON',0xd94a4a,()=>run('mic'),{aria:'Microphone on / off',active:()=>!!audio.mic});
  knob(527,350,'MIC LEVEL','mic1',{r:14,initial:.6});knob(527,409,'MIC ECHO','mic2',{r:14,initial:.2});knob(527,464,'HI','mic-hi',{r:12});knob(527,517,'LOW','mic-low',{r:12});
  knob(527,582,'SAMPLER','pads',{r:17,initial:.625});knob(527,649,'MIXING','headphones-mix',{r:14});knob(527,711,'LEVEL','headphones-level',{r:14});text('HEADPHONES',527,744,7);
  knob(1067,88,'MASTER LEVEL','master',{r:20,initial:.85});button(1067,139,36,17,'CUE',0xc58b25,()=>run('cueclear'),{aria:'Master cue: clear every channel cue',active:()=>audio.cued.size>0});knob(1067,191,'VOICE LEVEL','booth',{r:17,initial:1});
  box(1067,264,77,54,19,4,mat(0x030607));text('BEAT FX',1067,225,10);
  button(1047,309,25,16,'◀',null,()=>run('set','A',{key:'beat',value:clamp((audio.values.beat??.5)-1/6)}),{aria:'Beat FX shorter timing'});button(1087,309,25,16,'▶',null,()=>run('set','A',{key:'beat',value:clamp((audio.values.beat??.5)+1/6)}),{aria:'Beat FX longer timing'});
  for(const [i,label,col] of [[0,'DRUM',0x328bc5],[1,'VOCAL',0x3dbb9b],[2,'INST',0xa04a9e]]){const id=label==='DRUM'?'drums':label.toLowerCase();button(1038+i*29,359,24,20,label,col,()=>run('fxpart','A',id),{aria:`Beat FX only on ${label}`,active:()=>audio.fxParts.has(id)});}text('FX PART SELECT',1067,337,7);
  button(1067,422,40,32,'FX',null,()=>{const fx=['echo','reverb','filter'];const next=fx[(fx.indexOf(audio.effect)+1)%3];run('effect','A',next);notify(`Beat FX: ${next}`);},{round:true,aria:'Select Beat FX: echo, reverb, filter'});text('FX SELECT',1067,393,7);
  button(1067,494,38,32,'CH',null,()=>{const ids=['C','A','B','D'];const next=ids[(ids.indexOf(audio.fxChannel)+1)%4];run('fxChannel',next);notify(`Beat FX: channel ${({A:1,B:2,C:3,D:4})[next]}`);},{round:true,aria:'Beat FX channel select'});text('3    1    2    4',1067,467,7);
  knob(1067,578,'LEVEL / DEPTH','depth',{r:23,initial:.35});
  button(1067,678,50,50,'ON/OFF',0x42acd8,()=>run('fx'),{round:true,aria:'Beat FX on / off',active:()=>audio.fxOn});
  // Recessed chassis screws, all on the same flat surface.
  for(const x of [27,465,1135,1573])for(const z of [24,736]){cyl(x,z,3,18,2,chrome);box(x,z,4,.6,19,1,black,.1);}
  texture.needsUpdate=true;
  const fxCanvas=document.createElement('canvas');fxCanvas.width=256;fxCanvas.height=160;const fxTexture=new THREE.CanvasTexture(fxCanvas);fxTexture.colorSpace=THREE.SRGBColorSpace;const fxDisplay=mesh(new THREE.PlaneGeometry(73,50),new THREE.MeshBasicMaterial({map:fxTexture}),1067,22,264);fxDisplay.rotation.x=-Math.PI/2;
  function resize(){const r=mount.getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.updateProjectionMatrix();}
  const ro=new ResizeObserver(resize);ro.observe(mount);
  let running=false,raf=0,last=0,lastT=0,beatPhase=0,lastBeat=-1;
  const $=q=>document.querySelector(q);
  // the main AI set (famous songs or AI music) is shown on the hidden classic console: read it from there
  const mainDeck=n=>{const el=$('#deck-'+n),pl=$('#pl-'+n),em=$('#pg-'+n+' em');return {on:!!el&&el.classList.contains('on'),live:!!el&&el.classList.contains('live'),title:($('#dt-'+n)||{}).textContent||'',level:(parseFloat(($('#lv-'+n)||{style:{}}).style.width)||0)/100,angle:parseFloat((/rotate\(([-\d.e]+)deg/.exec((pl&&pl.style.transform)||'')||[])[1])||0,head:em?(parseFloat(em.style.left)||0)/100:-1};};
  const RPM_DEG=360*(100/3)/60; // 33⅓ turns a minute, in degrees a second
  let live={},cueSig='';
  function draw(t){if(!running)return;raf=requestAnimationFrame(draw);
    const dt=Math.min(.1,Math.max(0,(t-(lastT||t))/1000));lastT=t;
    const heavy=t-last>=40;if(heavy){last=t;audio.tick();}
    ai.tick();
    if(heavy&&dj.fam&&dj.fam.active){
      // YouTube songs: the live deck's channel fader, the crossfader and the headphone CUE set the song's volume
      const Ln=dj.fam.deck==='B'?'B':'A',v=audio.values,fv=v[`${Ln}-fader`]??1,side=audio.decks[Ln].assign||Ln,x=v.xf??.5;
      const xg=side==='THRU'?1:side==='A'?clamp((1-x)*2):clamp(x*2);
      dj.fam.setUser(fv*fv*xg*Math.min(1,audio.cueGain(Ln)));
    }
    if(heavy){const sig=[...audio.cued].join()+audio.values['headphones-mix']+audio.values['headphones-level'];if(sig!==cueSig){cueSig=sig;for(const k of ['A','B'])engine.userSet(`${k}-fader`,(audio.values[`${k}-fader`]??1)*Math.sqrt(Math.min(1,audio.cueGain(k))));}}
    // beat clock: a playing local deck, else the console's beat lights, else the DJ type's tempo
    const mainOn=/Stop/.test(($('#btn-play')||{}).textContent||'');
    const localN=['A','B'].map(n=>selected[n]).find(k=>audio.decks[k].playing);
    const bpmText=($('#pill-bpm')||{}).textContent||'';
    const pillBpm=parseFloat((/(\d+(\.\d+)?)\s*BPM/.exec(bpmText)||[])[1])||0;
    const style=(STYLES&&STYLES[(app&&app.style)||'house'])||{};
    if(localN){const d=audio.decks[localN];beatPhase=audio.position(localN)*d.bpm/60;lastBeat=-1;}
    else{
      const bpm=pillBpm||(Array.isArray(style.bpm)?(style.bpm[0]+style.bpm[1])/2:124);
      const lit=[...document.querySelectorAll('#beats i')].findIndex(i=>i.classList.contains('on'));
      if(lit>=0&&lit!==lastBeat){let b=Math.floor(beatPhase/4)*4+lit;if(b<beatPhase-2)b+=4;beatPhase=b;}else if(mainOn)beatPhase+=dt*bpm/60;
      lastBeat=lit;
    }
    const onBeat=Math.pow(1-(((beatPhase%1)+1)%1),6), breathe=.5+.5*Math.sin(t/320);
    // per physical deck: spin the disc and work out what its lights show
    for(const n of ['A','B']){
      const d=audio.decks[selected[n]],M=mainDeck(n),j=jogs[n];
      const localPlay=!!d.playing, mainLive=mainOn&&M.live;
      const active=onAI(n)?mainLive:localPlay, cued=!active&&(onAI(n)?mainOn&&M.on:!!d.buffer);
      live[n]={d,M,active,cued,localPlay,mainLive};
      // follow the source's own turning (so seeks, scratches and the DJ's pull-backs show), without jumps when it changes
      const src=!onAI(n)?(d.buffer?['L'+selected[n],audio.position(selected[n])*RPM_DEG]:null):mainOn?['M',M.angle]:null;
      if(src&&j.src===src[0]){let dl=src[1]-j.srcV;if(Math.abs(dl)>720)dl=0;j.angle+=dl;if(dt>0)j.vel=dl/dt;}
      else if(!src&&j.vel){j.angle+=j.vel*dt;j.vel*=Math.exp(-dt*2.2);if(Math.abs(j.vel)<4)j.vel=0;} // the platter runs down when the music stops
      j.src=src&&src[0];j.srcV=src?src[1]:0;
      j.disk.rotation.z=-j.angle*Math.PI/180;
      // jog ring: chases round once a bar and flashes on the beat; the next deck breathes; idle is dim
      const pos=(((beatPhase/4)%1)+1)%1*JOG_DOTS;
      j.dots.forEach((m,i)=>{let k;
        if(active){const back=(pos-i+JOG_DOTS)%JOG_DOTS;k=Math.max(back<12?Math.pow(1-back/12,1.6)*1.9:0,.18+.55*onBeat);}
        else k=cued?.12+.4*breathe:.07;
        m.color.copy(j.col).multiplyScalar(k);});
      j.rgb.color.copy(j.col).multiplyScalar(active?.45+1.4*onBeat:cued?.3+.35*breathe:.22);
    }
    const padStep=Math.floor(beatPhase)%8;
    for(const l of lamps){if(!l.color)continue;const pressed=l.cap.position.y<23;
      let on=l.active?l.active():true,k=pressed?.9:on?.4:.02;
      const L=l.deck&&live[l.deck];
      if(L&&l.pad!=null){on=true;k=pressed?.9:L.active?(l.pad===((padStep+8)%8)?.35+.7*onBeat:.1+.08*onBeat):.25;}
      else if(L&&l.role==='play'&&L.active){on=true;k=.4+.6*onBeat;}
      else if(L&&l.role==='play'&&L.cued){on=breathe>.5;k=on?.9:.05;}
      else if(L&&l.role==='cue'&&L.cued){on=Math.sin(t/180)>0;k=on?1.1:.05;}
      l.material.emissiveIntensity=k;l.material.color.set(l.color).multiplyScalar(on?1:.62);if(l.active)l.el.setAttribute('aria-pressed',String(!!(l.active())));}
    for(const [n,d] of Object.entries(audio.decks)){
      if(d.analyser)d.analyser.getByteTimeDomainData(d.data);
      const rms=d.data&&d.playing?Math.sqrt(d.data.reduce((sum,v)=>sum+((v-128)/128)**2,0)/d.data.length):0;
      const fallback=mainOn&&(n==='A'||n==='B')?mainDeck(n).level*(.72+.28*onBeat):0;
      for(const m of meters.filter(m=>m.n===n)){const on=m.i<Math.min(15,Math.max(rms*35,fallback*15));m.m.emissiveIntensity=on?1.5:.02;m.m.color.set(m.i>12?0xe84232:m.i>9?0xf5a731:0xabc548).multiplyScalar(on?1:.12);}
    }
    if(!heavy){renderer.render(scene,camera);return;}
    for(const n of ['A','B']){const names=padNames(n);padLabel[n].forEach((c,i)=>c&&c.userData.label(names[i]));}
    for(const k of knobs){const v=audio.values[controlKey(k.key)]??k.initial;k.cap.rotation.y=(.5-v)*Math.PI*1.5;k.el.value=String(v);}
    for(const f of faders){const v=audio.values[controlKey(f.key)]??f.initial;f.el.value=String(v);f.cap.position.set(f.x-W/2+(f.horizontal?(v-.5)*f.h:0),27,f.z-H/2+(f.horizontal?0:(.5-v)*f.h));}
    for(const n of ['A','B']){
      const L=live[n],d=L.d,M=L.M,j=jogs[n],x=j.c.getContext('2d'),p=audio.position(selected[n]),fromMain=onAI(n);
      x.fillStyle='#030609';x.fillRect(0,0,512,512);x.strokeStyle=L.active?'#e0bd68':'#657078';x.lineWidth=5;x.beginPath();x.arc(256,256,240,0,Math.PI*2);x.stroke();
      x.save();x.translate(256,256);x.rotate(j.angle*Math.PI/180);x.fillStyle='#e8e9e3';x.fillRect(-5,-237,10,70);x.restore();
      x.fillStyle='#6ac9df';x.textAlign='center';x.font='bold 27px Arial';
      const num=({A:1,B:2,C:3,D:4})[selected[n]];
      if(fromMain){
        x.fillText(`DECK ${num}  •  ${!mainOn?'AI SET':M.live?'ON AIR':M.on?'NEXT':'WAITING'}`,256,145);
        x.fillStyle='#f3f5f5';x.font='54px Arial';x.fillText(pillBpm?pillBpm.toFixed(1):'YT',256,212);x.font='20px Arial';x.fillText(pillBpm?'BPM':'YOUTUBE',256,242);
        x.fillStyle='#dca561';x.font='23px monospace';x.fillText(!mainOn?'PRESS PLAY':ai.looping()&&M.live?`LOOP ${ai.beats()}`:M.live?'● LIVE':'CUED',256,293);
        x.fillStyle='#94a4b5';x.font='20px Arial';const tt=M.title||'';x.fillText(tt.length>24?tt.slice(0,23)+'…':tt,256,334);x.fillText(`AI SET · ${d.mode.toUpperCase()} ${d.page+1}`,256,367);
        x.fillStyle='#263b46';x.fillRect(106,393,300,7);x.fillStyle='#65bfdb';x.fillRect(106,393,300*Math.max(0,M.head),7);
      }else{
        const bpm=d.bpm*d.rate;
        x.fillText(`DECK ${num}  •  ${d.playing?'PLAY':'READY'}`,256,145);
        x.fillStyle='#f3f5f5';x.font='54px Arial';x.fillText(bpm.toFixed(1),256,212);x.font='20px Arial';x.fillText('BPM',256,242);
        x.fillStyle='#dca561';x.font='23px monospace';x.fillText(`${Math.floor(p/60).toString().padStart(2,'0')}:${Math.floor(p%60).toString().padStart(2,'0')}`,256,293);
        x.fillStyle='#94a4b5';x.font='20px Arial';x.fillText(d.buffer?d.title.slice(0,22):'LOAD TRACK',256,334);x.fillText(`${d.mode.toUpperCase()}  ${d.page+1}`,256,367);
        x.fillStyle='#263b46';x.fillRect(106,393,300,7);x.fillStyle='#65bfdb';x.fillRect(106,393,300*(p/(d.buffer?.duration||1)),7);
      }
      j.t.needsUpdate=true;
    }
    const f=fxCanvas.getContext('2d');f.fillStyle='#02070b';f.fillRect(0,0,256,160);f.fillStyle='#c7e4e9';f.textAlign='center';f.font='bold 27px Arial';f.fillText(audio.effect.toUpperCase(),128,45);f.font='24px monospace';f.fillText(`CH ${audio.fxChannel}`,128,88);f.fillStyle=audio.fxOn?'#60dfff':'#61717a';f.fillText(audio.fxOn?'ON':'OFF',128,128);fxTexture.needsUpdate=true;
    panel.querySelector('[data-action="auto"]').textContent=`Auto DJ: ${audio.auto?'on':'off'}`;
    renderer.render(scene,camera);
  }
  return {start(){panel.hidden=false;running=true;resize();cancelAnimationFrame(raf);draw(performance.now());},stop(){running=false;panel.hidden=true;cancelAnimationFrame(raf);},debug:{scene,camera,renderer,controls,audio},dispose(){ro.disconnect();cancelAnimationFrame(raf);renderer.dispose();}};
}
