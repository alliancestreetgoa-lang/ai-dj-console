import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ControllerAudio, clamp } from './controller-audio.js';

// Millimetre-like scene units. The camera is orthographic and never orbits.
// Physical geometry and printed legends are separate; HTML hit targets provide keyboard access.
export async function create({mount,engine,ui,slot}) {
  const W=1600,H=760, controls=[],knobs=[],faders=[],lamps=[],jogs={},meters=[];
  mount.classList.add('ddj-stage');
  const canvas=mount.querySelector('canvas'); canvas.setAttribute('aria-label','DDJ-FLX10 inspired 3D controller, fixed overhead view');
  const hint=mount.querySelector('.hint3d');hint.hidden=true;
  const panel=document.createElement('div');panel.className='ddj-panel';panel.id='ddj-controller';
  panel.innerHTML='<div class="ddj-toolbar"><strong>DDJ-FLX10 <span>4-CHANNEL PERFORMANCE CONTROLLER</span></strong><div><button data-action="demo">Load demo tracks</button><button data-action="auto">Auto DJ: off</button><button data-action="stop">Stop decks</button><button data-action="help">Controls & support</button><a href="?console=original#console" title="Reload with the previous 3D booth">Original 3D</a></div></div><div class="ddj-trackbar"></div><p class="ddj-status" role="status" aria-live="polite">Load music into any of the four decks, or try the demo tracks. The top Play button runs your existing AI set.</p><div class="ddj-help" hidden></div>';
  mount.before(panel);
  const notify=text=>panel.querySelector('.ddj-status').textContent=text;
  const audio=new ControllerAudio(engine,ui,notify);
  const selected={A:'A',B:'B'};
  const controlKey=key=>/^[AB]-(tempo|feel)$/.test(key)?`${selected[key[0]]}-${key.split('-')[1]}`:key;
  const run=(action,n='A',value)=>audio.command(action,['set','bpm','fxChannel','assign'].includes(action)?n:(selected[n]||n),action==='set'?{...value,key:controlKey(value.key)}:value).catch(e=>{notify(e.message);return {error:e.message};});
  window.__dj.controller={command:(...args)=>audio.command(...args),state:()=>audio.snapshot(),subscribe:fn=>{audio.listeners.add(fn);return()=>audio.listeners.delete(fn);},load:(n,file)=>audio.load(n,file)};
  const help=panel.querySelector('.ddj-help');
  help.innerHTML='<b>Local decks</b> — LOAD your files, then use four independent audio decks with play/cue, jog seeking, loop IN/OUT/reloop, memory cues, beat jump, hot cues, tempo, sync, EQ, channel faders, crossfader and effects. Drag knobs vertically; double-click to reset. Pads respond while held. Tab and arrow keys also work. Set the track BPM beside its filename for beat timing.<br><b>Existing AI sets</b> — the top Play button keeps running the original player; mixer EQ, channel faders, crossfader and sampler controls also reach its audio engine. YouTube audio cannot pass through this mixer.<br><b>Hardware limits</b> — STEMS separation, DMX lighting output, mic/aux, physical input switching, independent booth/headphone routing, key lock, key sync and reverse DSP are not emulated. These controls are marked unavailable, rather than silently doing something different. PITCH Color FX is unavailable; FILTER, DUB ECHO and generated-bus NOISE work. Beat FX includes echo, reverb and filter.<br><b>Automation</b> — Auto DJ blends loaded local tracks near the end. All supported commands share <code>window.__dj.controller.command(action, deck, value)</code>; the existing model planner does not yet issue local-deck commands.';
  panel.querySelector('[data-action="help"]').onclick=()=>help.hidden=!help.hidden;
  panel.querySelector('[data-action="demo"]').onclick=async()=>{try{await audio.demo();for(const [n,input] of Object.entries(files)){input.parentElement.querySelector('span').textContent=audio.decks[n].title;input.parentElement.querySelector('[type=number]').value=audio.decks[n].bpm;}notify('Four demo loops loaded. Press PLAY on either deck; use 1 / 3 and 2 / 4 to switch layers.');}catch(e){notify(e.message);}};
  panel.querySelector('[data-action="auto"]').onclick=()=>run('auto');
  panel.querySelector('[data-action="stop"]').onclick=()=>run('stop');
  const files={};
  for(const n of ['A','B','C','D']){
    const row=document.createElement('label');row.className='ddj-track';row.innerHTML=`<b>${({A:1,B:2,C:3,D:4})[n]}</b><span>Load a local track</span><input type="file" accept="audio/*" aria-label="Load deck ${n}"><small>BPM</small><input class="ddj-bpm" type="number" min="40" max="240" value="124" aria-label="Deck ${n} track BPM">`;
    panel.querySelector('.ddj-trackbar').append(row);files[n]=row.querySelector('[type=file]');
    files[n].onchange=async()=>{const f=files[n].files[0];if(!f)return;try{await audio.load(n,f);row.querySelector('span').textContent=f.name;}catch(e){notify(`Could not load audio: ${e.message}`);}};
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
  const text=(s,x,z,size=8,color='#d2d4d4',align='center')=>{ctx.fillStyle=color;ctx.font=`600 ${size}px Arial,sans-serif`;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s,x,z);};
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
  function button(x,z,w,h,label,color,fn,opts={}){
    box(x,z,w+4,h+4,19,4,rubber);
    const material=mat(color||0x222326,.15,.38);if(color){material.emissive=new THREE.Color(color);material.emissiveIntensity=.45;}
    const cap=opts.round?cyl(x,z,w/2,23,7,material):box(x,z,w,h,23,7,material,Math.min(3,h/4));
    if(opts.round)ring(x,z,w/2+2,1,24,chrome);
    text(label,x,z,opts.size||7,color?'#101314':'#ebeded');
    // Button legends sit above the 3D cap, so they cannot be occluded by it.
    const lc=document.createElement('canvas');lc.width=256;lc.height=64;const lx=lc.getContext('2d');lx.fillStyle=color?'#0b1015':'#e3e5e7';lx.textAlign='center';lx.textBaseline='middle';lx.font=`bold ${Math.min(32,230/Math.max(1,label.length)*1.7)}px Arial`;lx.fillText(label,128,32);const lt=new THREE.CanvasTexture(lc);lt.colorSpace=THREE.SRGBColorSpace;
    const lp=mesh(new THREE.PlaneGeometry(w*.88,Math.min(h*.7,w*.25)),new THREE.MeshBasicMaterial({map:lt,transparent:true,depthWrite:false}),x,27.1,z);lp.rotation.x=-Math.PI/2;lp.castShadow=false;
    const el=target(x,z,w+9,h+9,opts.aria||label,fn,opts);el.addEventListener('pointerdown',()=>{cap.position.y=21;material.emissiveIntensity=1.2;});const up=()=>cap.position.y=23;el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);el.addEventListener('lostpointercapture',up);lamps.push({cap,material,el,color,active:opts.active});return cap;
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
    cyl(x,z,151,21,12,rubber);const rgb=new THREE.MeshBasicMaterial({color:n==='A'?0x48cfdf:0xb35cef});ring(x,z,149,2,29,rgb);ring(x,z,146,2,28,chrome);cyl(x,z,143,28,18,black);
    for(let i=0;i<64;i++){const a=i*Math.PI/32;cyl(x+Math.sin(a)*140,z+Math.cos(a)*140,4.5,35,7,rubber);}
    const c=document.createElement('canvas');c.width=c.height=1024;const q=c.getContext('2d');
    q.fillStyle='#323438';q.fillRect(0,0,1024,1024);
    for(let i=0;i<1440;i++){const a=i/1440*Math.PI*2;const b=80+40*Math.sin(a*2)+24*Math.cos(a*6);q.strokeStyle=`rgb(${b},${b+1},${b+3})`;q.lineWidth=2;q.beginPath();q.moveTo(512,512);q.lineTo(512+510*Math.cos(a),512+510*Math.sin(a));q.stroke();}
    for(let r=180;r<510;r+=2){q.strokeStyle='rgba(210,215,220,.04)';q.beginPath();q.arc(512,512,r,0,Math.PI*2);q.stroke();}
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
    const platter=cyl(x,z,130,38,5,mat(0x8b8d90,.7,.35));const disk=mesh(new THREE.CircleGeometry(129,120),new THREE.MeshStandardMaterial({map:t,metalness:.65,roughness:.38}),x,41,z);disk.rotation.x=-Math.PI/2;
    ring(x,z,126,.6,42,chrome);cyl(x,z,57,43,4,rubber);ring(x,z,55,1,46,chrome);
    const display=document.createElement('canvas');display.width=display.height=512;const dt=new THREE.CanvasTexture(display);dt.colorSpace=THREE.SRGBColorSpace;
    const dm=mesh(new THREE.CircleGeometry(52,96),new THREE.MeshBasicMaterial({map:dt}),x,46,z);dm.rotation.x=-Math.PI/2;dm.castShadow=false;
    jogs[n]={c:display,t:dt,disk,platter};
    let start=null;
    const el=target(x,z,282,282,`Deck ${n} jog wheel — drag to seek`,()=>{},{});el.style.borderRadius='50%';
    el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);start={x:e.clientX,p:audio.position(selected[n])};};el.onpointermove=e=>{if(start){const feel=audio.values[`${n}-feel`]??.5;notify(`Deck ${n} jog: ${(start.p+(e.clientX-start.x)/(5+feel*25)).toFixed(1)} seconds`);}};
    el.onpointerup=e=>{if(start){run('seek',n,start.p+(e.clientX-start.x)/(5+(audio.values[`${n}-feel`]??.5)*25));start=null;}};el.onpointercancel=()=>start=null;el.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();run('jump',n,e.key==='ArrowLeft'?-1:1);}};
  }
  const unavailable='This hardware function is not available in the browser controller.';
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
    for(const [i,label,color] of [[0,'DRUMS',0x258bd6],[1,'VOCAL',0x3bb9a3],[2,'INST',0xc657a5]])button(X(37+i*66),139,55,25,label,color,()=>{}, {aria:`Deck ${n} ${label} stem`,unavailable:'Real-time stem separation requires a stem-processing engine and is not yet connected.'});
    text('ACTIVE PART',X(103),112,8);
    button(X(40),189,42,16,'REVERSE',0x7c2531,()=>{}, {aria:`Deck ${n} slip reverse`,unavailable});
    button(X(40),220,32,18,n==='A'?'1 / 3':'2 / 4',0x4f9eac,()=>{selected[n]=selected[n]===n?(n==='A'?'C':'D'):n;notify(`Physical deck ${n}: controlling channel ${({A:1,B:2,C:3,D:4})[selected[n]]}`);},{aria:`Deck ${n} select layer ${n==='A'?'1 or 3':'2 or 4'}`});
    button(X(286),139,25,18,'◀',null,()=>{}, {aria:`Deck ${n} Mix Point select previous`,unavailable:'Mix Point Link analysis is not available. Use Auto DJ for an end-of-track crossfade.'});
    button(X(317),139,25,18,'▶',null,()=>{}, {aria:`Deck ${n} Mix Point select next`,unavailable});
    button(X(356),139,34,18,'LINK',0x578c83,()=>{}, {aria:`Deck ${n} Mix Point Link`,unavailable:'This is not rekordbox Mix Point Link. Use Auto DJ above for an end-of-track crossfade.'});
    knob(X(402),198,'JOG FEEL',`${n}-feel`,{r:16});
    jog(X(202),355,n);
    button(X(40),487,35,18,'SHIFT',null,()=>{deck().shift=!deck().shift;notify(`Deck ${n} shift ${deck().shift?'on':'off'}`);},{aria:`Deck ${n} shift`,active:()=>deck().shift});
    button(X(365),342,32,32,'SYNC',0x338fc9,()=>run('sync',n),{round:true,aria:`Deck ${n} beat sync`});
    button(X(412),342,30,30,'KEY',null,()=>{}, {round:true,aria:`Deck ${n} key sync`,unavailable});
    button(X(387),405,38,17,'RESET',null,()=>deck().shift?run('range',n):run('tempo',n,.5),{aria:`Deck ${n} tempo reset (Shift: range)`});
    button(X(387),448,38,17,'SLIP',0x37649b,()=>run('slip',n),{aria:`Deck ${n} slip`,active:()=>deck().slip});
    fader(X(390),598,190,`${n}-tempo`,`Deck ${n} tempo`,false,.5);text('TEMPO',X(390),716,8);text('+',X(419),690,10);text('−',X(419),506,12);
    for(const [v,sign] of [[22,-1],[57,1]])button(X(v),538,20,20,sign<0?'◀◀':'▶▶',null,()=>run('jump',n,sign*(deck().shift?16:4)),{round:true,aria:`Deck ${n} search ${sign<0?'back':'forward'}`});text('4 BEAT JUMP',X(39),516,7);
    button(X(40),600,53,53,'CUE',0xb39331,()=>run('cue',n),{round:true,aria:`Deck ${n} cue`});
    button(X(40),675,53,53,'▶ / Ⅱ',0x8baf44,()=>run('play',n),{round:true,aria:`Deck ${n} play / pause`,active:()=>deck().playing});
    const modes=[['HOT CUE','hotcue'],['PAD FX 1','padfx'],['BEAT JUMP','beatjump'],['SAMPLER','sampler']];
    modes.forEach(([label,id],i)=>button(X(111+i*65),534,55,17,label,0x9b79bd,()=>run('mode',n,id),{aria:`Deck ${n} ${label} mode`,active:()=>deck().mode===id}));
    text('PAD MODE',X(210),513,7);
    const colors=[0x387bc4,0x84c657,0x9861c7,0x4dc2df,0x4dc2df,0x9861c7,0x4dc2df,0x387bc4];
    for(let i=0;i<8;i++){
      let held=false;
      button(X(111+i%4*65),588+Math.floor(i/4)*66,55,53,'',colors[i],e=>{held=true;if(e.shiftKey||deck().shift){run('deletecue',n,i);deck().shift=false;}else run('pad',n,i);},{aria:`Deck ${n} performance pad ${i+1}`,hold:true,release:()=>{if(held){held=false;run('release',n,i);}}});text(String(i+1),X(111+i%4*65),691,6,'#888d92');
    }
    button(X(306),719,22,13,'◀',0xb2253d,()=>run('page',n,-1),{aria:`Deck ${n} previous pad page`});button(X(336),719,22,13,'▶',0xb2253d,()=>run('page',n,1),{aria:`Deck ${n} next pad page`});text('PAGE',X(270),719,7);
  }
  // FLX10 center: four channels, hardware order 3 / 1 / 2 / 4.
  text('Pioneer DJ',800,34,22,'#ddd');text('DDJ-FLX10',800,61,13,'#bfc4c8');
  for(const [n,x,num] of [['C',627,3],['A',739,1],['B',851,2],['D',963,4]]){
    text(String(num),x,100,13,'#fff');
    button(x,127,50,16,'USB A / B',null,()=>{}, {aria:`Channel ${num} input selector`,unavailable:'Physical USB / LINE / PHONO switching requires hardware. LOAD selects local tracks.'});
    knob(x,185,'TRIM',`${n}-trim`,{r:17,silverCap:true});
    for(const [key,z,label] of [['hi',264,'HI'],['mid',342,'MID'],['low',420,'LOW']])knob(x,z,label,`${n}-${key}`,{r:19});
    button(x,476,42,16,'PART ISO',null,()=>{}, {aria:`Channel ${num} Part ISO`,unavailable:'Stem isolation requires separated vocal, instrument and drum audio.'});
    knob(x,526,'COLOR',`${n}-color`,{r:21});
    button(x,573,43,18,'CUE',0xc58b25,()=>{}, {aria:`Channel ${num} headphone cue`,unavailable:'Separate headphone monitoring is not connected.'});
    fader(x,630,90,`${n}-fader`,`Channel ${num} volume`,false,1);
    button(x,697,52,13,'A / THRU / B',null,()=>{const options=['A','THRU','B'],d=audio.decks[n];const next=options[(options.indexOf(d.assign||(['A','C'].includes(n)?'A':'B'))+1)%3];run('assign',n,next);notify(`Channel ${num}: crossfader ${next}`);},{aria:`Channel ${num} crossfader assignment`});
    for(let i=0;i<15;i++){const col=i>12?0xe84232:i>9?0xf5a731:0xabc548;const m=mat(col,.05,.5);m.emissive=new THREE.Color(col);m.emissiveIntensity=.02;box(x+38,430-i*12,4,7,19,2,m,1);meters.push({n,i,m});}
  }
  fader(795,730,230,'xf','Crossfader',true,.5);text('MAGVEL FADER',795,751,6);
  line(570,92,570,725);line(1013,92,1013,725);
  text('SOUND COLOR FX',527,55,8);
  for(const [label,id,x,z] of [['SPACE','space',507,89],['DUB ECHO','echo',547,89],['CRUSH','crush',507,130],['PITCH','pitch',547,130],['NOISE','noise',507,171],['FILTER','filter',547,171]])button(x,z,32,23,label,0xaeb5bd,()=>run('colorType','A',id),{aria:`Sound Color FX ${label}`,unavailable:['space','pitch'].includes(id)?unavailable:undefined,active:()=>audio.colour===id});
  knob(527,234,'PARAMETER','depth',{r:17,initial:.35});
  text('MIC',527,277,9);button(527,302,39,16,'OFF / ON',null,()=>{}, {aria:'Microphone input',unavailable});
  knob(527,350,'MIC 1','mic1',{r:14,unavailable});knob(527,409,'MIC 2','mic2',{r:14,unavailable});knob(527,464,'HI','mic-hi',{r:12,unavailable});knob(527,517,'LOW','mic-low',{r:12,unavailable});
  knob(527,582,'SAMPLER','pads',{r:17,initial:.625});knob(527,649,'MIXING','headphones-mix',{r:14,unavailable});knob(527,711,'LEVEL','headphones-level',{r:14,unavailable});text('HEADPHONES',527,744,7);
  knob(1067,88,'MASTER LEVEL','master',{r:20,initial:.85});button(1067,139,36,17,'CUE',0xc58b25,()=>{}, {aria:'Master headphone cue',unavailable});knob(1067,191,'BOOTH LEVEL','booth',{r:17,unavailable});
  box(1067,264,77,54,19,4,mat(0x030607));text('BEAT FX',1067,225,10);
  button(1047,309,25,16,'◀',null,()=>run('set','A',{key:'beat',value:clamp((audio.values.beat??.5)-1/6)}),{aria:'Beat FX shorter timing'});button(1087,309,25,16,'▶',null,()=>run('set','A',{key:'beat',value:clamp((audio.values.beat??.5)+1/6)}),{aria:'Beat FX longer timing'});
  for(const [i,label,col] of [[0,'DRUM',0x328bc5],[1,'VOCAL',0x3dbb9b],[2,'INST',0xa04a9e]])button(1038+i*29,359,24,20,label,col,()=>{}, {aria:`FX part select ${label}`,unavailable:'Stem-specific effects need separated stems.'});text('FX PART SELECT',1067,337,7);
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
  let running=false,raf=0,last=0;
  function draw(t){if(!running)return;raf=requestAnimationFrame(draw);if(t-last<40)return;last=t;audio.tick();
    for(const k of knobs){const v=audio.values[controlKey(k.key)]??k.initial;k.cap.rotation.y=(.5-v)*Math.PI*1.5;k.el.value=String(v);}
    for(const f of faders){const v=audio.values[controlKey(f.key)]??f.initial;f.el.value=String(v);f.cap.position.set(f.x-W/2+(f.horizontal?(v-.5)*f.h:0),27,f.z-H/2+(f.horizontal?0:(.5-v)*f.h));}
    for(const l of lamps){if(l.color){const on=l.active?l.active():true;l.material.emissiveIntensity=l.cap.position.y<23?1.4:on?.45:.02;l.material.color.set(l.color).multiplyScalar(on?1:.4);if(l.active)l.el.setAttribute('aria-pressed',String(!!on));}}
    for(const n of ['A','B']){
      const d=audio.decks[selected[n]],j=jogs[n],x=j.c.getContext('2d'),p=audio.position(selected[n]),bpm=d.bpm*d.rate;
      x.fillStyle='#030609';x.fillRect(0,0,512,512);x.strokeStyle=d.playing?'#e0bd68':'#657078';x.lineWidth=5;x.beginPath();x.arc(256,256,240,0,Math.PI*2);x.stroke();
      x.save();x.translate(256,256);x.rotate(p*Math.PI*.75);x.fillStyle='#e8e9e3';x.fillRect(-5,-237,10,70);x.restore();
      x.fillStyle='#6ac9df';x.textAlign='center';x.font='bold 27px Arial';x.fillText(`DECK ${({A:1,B:2,C:3,D:4})[selected[n]]}  •  ${d.playing?'PLAY':'READY'}`,256,145);
      x.fillStyle='#f3f5f5';x.font='54px Arial';x.fillText(bpm.toFixed(1),256,212);x.font='20px Arial';x.fillText('BPM',256,242);
      x.fillStyle='#dca561';x.font='23px monospace';x.fillText(`${Math.floor(p/60).toString().padStart(2,'0')}:${Math.floor(p%60).toString().padStart(2,'0')}`,256,293);
      x.fillStyle='#94a4b5';x.font='20px Arial';x.fillText(d.buffer?d.title.slice(0,22):'LOAD TRACK',256,334);x.fillText(`${d.mode.toUpperCase()}  ${d.page+1}`,256,367);
      x.fillStyle='#263b46';x.fillRect(106,393,300,7);x.fillStyle='#65bfdb';x.fillRect(106,393,300*(p/(d.buffer?.duration||1)),7);j.t.needsUpdate=true;
    }
    for(const [n,d] of Object.entries(audio.decks)){
      if(d.analyser)d.analyser.getByteTimeDomainData(d.data);
      const rms=d.data?Math.sqrt(d.data.reduce((sum,v)=>sum+((v-128)/128)**2,0)/d.data.length):0;
      const fallback=parseFloat(document.querySelector(`#lv-${n}`)?.style.width||'0')/100;
      for(const m of meters.filter(m=>m.n===n)){const on=m.i<Math.min(15,(d.buffer?rms*35:fallback*15));m.m.emissiveIntensity=on?1.5:.02;m.m.color.set(m.i>12?0xe84232:m.i>9?0xf5a731:0xabc548).multiplyScalar(on?1:.12);}
    }
    const f=fxCanvas.getContext('2d');f.fillStyle='#02070b';f.fillRect(0,0,256,160);f.fillStyle='#c7e4e9';f.textAlign='center';f.font='bold 27px Arial';f.fillText(audio.effect.toUpperCase(),128,45);f.font='24px monospace';f.fillText(`CH ${audio.fxChannel}`,128,88);f.fillStyle=audio.fxOn?'#60dfff':'#61717a';f.fillText(audio.fxOn?'ON':'OFF',128,128);fxTexture.needsUpdate=true;
    panel.querySelector('[data-action="auto"]').textContent=`Auto DJ: ${audio.auto?'on':'off'}`;
    renderer.render(scene,camera);
  }
  return {start(){panel.hidden=false;running=true;resize();cancelAnimationFrame(raf);draw(performance.now());},stop(){running=false;panel.hidden=true;cancelAnimationFrame(raf);},debug:{scene,camera,renderer,controls,audio},dispose(){ro.disconnect();cancelAnimationFrame(raf);renderer.dispose();}};
}
