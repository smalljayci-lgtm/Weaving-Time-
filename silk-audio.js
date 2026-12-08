/* Local procedural score: no remote audio downloads. */
(()=>{'use strict';
 let ctx,master,noise,enabled=true,started=false,lastNote=0,lastWeave=0,lastWind=0,beat=0,nextBeat=0;
 const cooldown=new Map();
 let performanceMode='spider';
 try{if(localStorage.getItem('silk-performance-mode')==='touch')performanceMode='touch';}catch{}
 function setPerformanceMode(mode){if(mode!=='spider'&&mode!=='touch')return;performanceMode=mode;cooldown.clear();touchHistory.clear();if(window.__weaving)spiderPositions.delete(window.__weaving.web);lastWeave=0;lastNote=0;for(const [id,value] of [['sound-mode-spider','spider'],['sound-mode-touch','touch']])document.getElementById(id)?.setAttribute('aria-pressed',String(mode===value));try{localStorage.setItem('silk-performance-mode',mode);}catch{}}
 let ambience;
 const seasonalBeds={
  HOME:{body:650,q:.55,level:.018,breath:.055,detail:2900,detailQ:.7,detailLevel:0,pulse:.055},
  SPRING:{body:750,q:.6,level:.022,breath:.14,detail:2900,detailQ:.7,detailLevel:.006,pulse:.6},
  SUMMER:{body:1700,q:1.8,level:.025,breath:.22,detail:4200,detailQ:4,detailLevel:.014,pulse:32},
  AUTUMN:{body:260,q:.6,level:.026,breath:.08,detail:850,detailQ:.5,detailLevel:.012,pulse:.27},
  WINTER:{body:140,q:.8,level:.018,breath:.035,detail:5600,detailQ:1.7,detailLevel:.009,pulse:.065}
 };
 function atmosphere(active){
  if(!ctx)return;
  if(!ambience){
   const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),breath=ctx.createGain(),lfo=ctx.createOscillator(),depth=ctx.createGain(),detail=ctx.createBiquadFilter(),texture=ctx.createGain(),pulse=ctx.createOscillator(),pulseDepth=ctx.createGain();
   source.buffer=noise;source.loop=true;filter.type='bandpass';detail.type='bandpass';gain.gain.value=0;breath.gain.value=0;texture.gain.value=0;depth.gain.value=.003;
   source.connect(filter);filter.connect(breath);breath.connect(gain);source.connect(detail);detail.connect(texture);texture.connect(gain);gain.connect(master);
   lfo.connect(depth);depth.connect(breath.gain);pulse.connect(pulseDepth);pulseDepth.connect(texture.gain);source.start();lfo.start();pulse.start();
   ambience={filter,gain,breath,lfo,detail,texture,pulse,pulseDepth,duckUntil:0,season:null};
  }
  const season=window.__weaving&&!document.body.classList.contains('is-launch')?(window.__weaving.debris?.season?.en||'SPRING'):'HOME';
  if(ambience.season!==season){const p=seasonalBeds[season]||seasonalBeds.SPRING,t=ctx.currentTime,ramp=1;
   ambience.filter.frequency.setTargetAtTime(p.body,t,ramp);ambience.filter.Q.setTargetAtTime(p.q,t,ramp);ambience.breath.gain.setTargetAtTime(p.level,t,ramp);ambience.lfo.frequency.setTargetAtTime(p.breath,t,ramp);
   ambience.detail.frequency.setTargetAtTime(p.detail,t,ramp);ambience.detail.Q.setTargetAtTime(p.detailQ,t,ramp);ambience.texture.gain.setTargetAtTime(p.detailLevel,t,ramp);ambience.pulse.frequency.setTargetAtTime(p.pulse,t,ramp);ambience.pulseDepth.gain.setTargetAtTime(p.detailLevel*.7,t,ramp);ambience.season=season;
  }
  ambience.gain.gain.setTargetAtTime(active?(ctx.currentTime<ambience.duckUntil?.28:.7):0,ctx.currentTime,active?.9:.2);
 }
 function duckAtmosphere(){if(ambience)ambience.duckUntil=ctx.currentTime+.8;}
 let rack=false;
 async function connectRack(){const r=await fetch('http://127.0.0.1:8787/health',{signal:AbortSignal.timeout(1500)});if(!r.ok)throw Error('Rack bridge is unavailable');const data=await r.json();if(!data.bridge)throw Error('Invalid bridge');if(data.rackListening===false)throw Error('RACK_NOT_LISTENING');rack=true;showAudioSource();return {bridge:true,rackConfirmed:!!data.rackConfirmed};}
 function showAudioSource(detail=''){const b=document.getElementById('rack-connect');if(!b)return;b.textContent=rack?'Rack 音效 · 断开':'网页音效 · 连接 Rack';b.setAttribute('aria-pressed',String(rack));b.title=rack?'交互乐器和断裂音来自 Rack；背景氛围和细微拉扯声仍由网页播放。':detail||'当前使用网页内置音效。先双击网站文件夹中的“启动Rack音效.cmd”，再点击连接。';}
 function disconnectRack(){rack=false;showAudioSource();}
 function rackEvent(type,values,timbre=0){if(!rack||!enabled||document.hidden)return false;duckAtmosphere();fetch('http://127.0.0.1:8787/event',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,values,timbre}),signal:AbortSignal.timeout(1000)}).then(r=>{if(!r.ok)disconnectRack();}).catch(()=>disconnectRack());return true;}
 const profiles={SPRING:{root:60,scale:[0,2,4,7,9],pace:.72,type:'sine'},SUMMER:{root:57,scale:[0,4,7,9,12],pace:.48,type:'triangle'},AUTUMN:{root:53,scale:[0,3,5,7,10],pace:1.05,type:'triangle'},WINTER:{root:62,scale:[0,2,5,7,9],pace:1.45,type:'sine'}};
 const hz=n=>440*2**((n-69)/12);
 // Damped low-mid resonances replace the old bright two-tone beeps.
 function silkVoice(frequency,force=.5,pan=0,short=false){if(!ctx||!enabled||document.hidden)return;const t=ctx.currentTime,duration=short?.11:.9;for(const [ratio,level,decay] of [[1,.065,1],[2.01,.021,.55],[3.98,.007,.25]]){const o=ctx.createOscillator(),g=ctx.createGain(),p=ctx.createStereoPanner();o.type='sine';o.frequency.setValueAtTime(frequency*ratio*(1+force*.012),t);o.frequency.exponentialRampToValueAtTime(frequency*ratio,t+.08);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level*(.3+force*.7),t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+duration*decay);p.pan.value=Math.max(-1,Math.min(1,pan));o.connect(g);g.connect(p);p.connect(master);o.start(t);o.stop(t+duration+.02);o.onended=()=>{o.disconnect();g.disconnect();p.disconnect();};}}
 function init(){if(!ctx){ctx=new(window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=.45;const limiter=ctx.createDynamicsCompressor();master.connect(limiter);limiter.connect(ctx.destination);noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}ctx.resume().catch(()=>{});started=true;}
 function tone(n,amp=.1,duration=1,type='sine',pan=0){if(!ctx||!enabled||document.hidden)return;const t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain(),p=ctx.createStereoPanner();o.type=type;o.frequency.setValueAtTime(hz(n),t);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+duration);p.pan.value=Math.max(-1,Math.min(1,pan));o.connect(g);g.connect(p);p.connect(master);o.start(t);o.stop(t+duration+.02);o.onended=()=>{o.disconnect();g.disconnect();p.disconnect();};}
 function air(strength=1,tear=false){if(!ctx||!enabled||document.hidden)return;if(!tear&&rackEvent('wind',[Math.min(strength,1)*10]))return;const t=ctx.currentTime,s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=noise;f.type='bandpass';f.frequency.setValueAtTime(tear?1100:350,t);f.frequency.exponentialRampToValueAtTime(tear?180:900,t+.18);f.Q.value=tear?.7:.5;const duration=tear?.2:1.7;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(Math.min(strength,1.5)*(tear?.085:.21),t+(tear?.012:.2));g.gain.exponentialRampToValueAtTime(.0001,t+duration);s.connect(f);f.connect(g);g.connect(master);s.start(t);s.stop(t+duration);s.onended=()=>{s.disconnect();f.disconnect();g.disconnect();};}
 function pluck(id=0,length=70,x=.5,force=.5,y=.5){if(!ctx||!enabled)return;const t=ctx.currentTime,key=String(id);if(t-(cooldown.get(key)||-10)<.25||t-lastNote<.065)return;cooldown.set(key,t);lastNote=t;if(cooldown.size>3000)cooldown.clear();const zone=(x>=.5?1:0)+(y>=.5?2:0),p=profile(),n=p.root+p.scale[Math.abs(Number(id)||Math.round(length))%5]-Math.min(12,Math.floor(length/90)*5);if(rackEvent('pluck',[(n-60)/12,Math.max(.1,Math.min(force,1))*10,Math.max(0,Math.min(x,1))*10],zone))return;duckAtmosphere();if(zone===0)silkVoice(hz(n),Math.min(force,1),x*2-1);if(zone===1){tone(n+12,.035,.95,'sine',x*2-1);tone(n+31,.008,.45,'sine',x*2-1);}if(zone===2)silkVoice(hz(n)/2,force,x*2-1,true);if(zone===3){silkVoice(hz(n),force,x*2-1);silkVoice(hz(n)*2.73,force*.3,x*2-1);}}
 let lastStretch=0;
 const touchHistory=new Map();
 function stretch(force=.5){if(!ctx||!enabled||document.hidden||ctx.currentTime-lastStretch<.15)return;lastStretch=ctx.currentTime;duckAtmosphere();air(Math.min(1,force)*.35,true);}
 function touch(web,x,y,force=.5,key='pointer'){const previous=touchHistory.get(key);touchHistory.set(key,{x,y});if(previous&&Math.hypot(x-previous.x,y-previous.y)<2)return;let closest=null,best=12;for(const e of web.edges){if(!e.active)continue;const dx=e.b.x-e.a.x,dy=e.b.y-e.a.y,t=Math.max(0,Math.min(1,((x-e.a.x)*dx+(y-e.a.y)*dy)/(dx*dx+dy*dy||1))),distance=Math.hypot(x-e.a.x-t*dx,y-e.a.y-t*dy);if(distance<best){best=distance;closest=e;}}if(closest){const e=closest;if(performanceMode==='touch')pluck(e.id,e.rest,(e.a.x+e.b.x)/2/web.w,force,(e.a.y+e.b.y)/2/web.h);if(previous&&(key!=='pointer'||window.__weaving?.drag))stretch(force);}}
 function profile(){return profiles[window.__weaving?.debris?.season?.en]||profiles.SPRING;}
 function weave(x=.5,y=.5,id=0,length=70){if(ctx&&ctx.currentTime-lastWeave>.42){lastWeave=ctx.currentTime;pluck(id,length,x,.35,y);}}
 function tear(){if(ctx&&ctx.currentTime-lastWind>.14){lastWind=ctx.currentTime;if(rackEvent('tear',[6]))return;air(.8,true);}}
 const button=document.createElement('button');button.id='sound-toggle';button.type='button';button.textContent='声音：开';button.setAttribute('aria-pressed','true');button.style.cssText='position:fixed;right:24px;bottom:18px;z-index:150;min-height:38px;height:auto;padding:7px 12px;background:#183039e8;border:1px solid #c5cbb455;border-radius:4px;color:#d8dccb;font:14px sans-serif;cursor:pointer';document.body.append(button);
 button.onclick=()=>{init();enabled=!enabled;master.gain.setTargetAtTime(enabled?.45:0,ctx.currentTime,.08);button.textContent=enabled?'声音：开':'声音：关';button.setAttribute('aria-pressed',String(enabled));};
 const rackButton=document.createElement('button');rackButton.id='rack-connect';rackButton.type='button';rackButton.textContent='连接 Rack';rackButton.style.cssText=button.style.cssText+'right:135px;';rackButton.title='连接本机桥接；Rack 内仍需配置 OSC 模块及音频输出';rackButton.setAttribute('aria-pressed','false');document.body.append(rackButton);
 showAudioSource();
 rackButton.onclick=async()=>{init();if(rack){disconnectRack();return;}rackButton.disabled=true;rackButton.textContent='连接中…';try{await connectRack();}catch(e){rack=false;showAudioSource(e.message==='RACK_NOT_LISTENING'?'桥接已启动，但 Rack 未监听 7000 端口。请打开 weaving-time-sound.vcv。':'桥接未启动或浏览器阻止本机访问。请双击“启动Rack音效.cmd”，并允许浏览器访问本地网络。');let note=document.getElementById('rack-source-note');if(!note){note=document.createElement('p');note.id='rack-source-note';note.setAttribute('role','status');note.style.cssText='position:fixed;right:24px;bottom:66px;max-width:min(380px,88vw);padding:14px;background:#183039f5;color:#eee6ce;z-index:151;font:14px/1.8 sans-serif;border:1px solid #c5cbb455;border-radius:5px';document.body.append(note);}note.textContent=rackButton.title+' 当前播放的是网页内置音效。';setTimeout(()=>note.remove(),12000);}finally{rackButton.disabled=false;}};
 setInterval(async()=>{if(!rack)return;try{const r=await fetch('http://127.0.0.1:8787/health',{signal:AbortSignal.timeout(1500)});const data=await r.json();if(!r.ok||!data.bridge||data.rackListening===false)disconnectRack();}catch{disconnectRack();}},3000);
 function beginPageAudio(){if(!enabled)return;if(!ctx||ctx.state!=='running')init();try{sessionStorage.setItem('silk-page-audio','on');}catch{}}
 document.addEventListener('pointerdown',beginPageAudio);
 document.addEventListener('keydown',beginPageAudio);
 // A same-origin page navigation can retain the browser's autoplay grant.
 try{if(sessionStorage.getItem('silk-page-audio')==='on')init();}catch{}
 let lastOptionSound=-1;
 function optionSound(event){const option=event.target.closest?.('.entry-card,.sound-modes button,.editor-actions button');if(!option||option.disabled||option.contains(event.relatedTarget))return;if(!ctx||ctx.state!=='running'||!enabled||document.hidden)return;const t=ctx.currentTime;if(t-lastOptionSound<.18)return;lastOptionSound=t;const pitch=option.id==='future-entry'||option.id==='sound-mode-touch'?76:71;tone(pitch,.024,.18,'sine',0);}
 document.addEventListener('pointerover',optionSound);
 document.addEventListener('focusin',optionSound);
 let lastBroken=0,lastScene=null,lastFirst=null,lastGust=0;
 const spiderPositions=new WeakMap();
 function movingSpider(source,x,y,width,height,id,length){const previous=spiderPositions.get(source);spiderPositions.set(source,{x,y});if(window.__weaving&&performanceMode!=='spider')return;if(previous&&Math.hypot(x-previous.x,y-previous.y)>.15)weave(x/width,y/height,id,length);}
 setInterval(()=>{if(!ctx)return;const w=window.__weaving,typing=window.__wovenType,v=window.wovenViewer,active=enabled&&!document.hidden&&(w?!document.body.classList.contains('is-launch')&&!w.paused:!!typing);atmosphere(enabled&&!document.hidden);
 if(!active){if(w)spiderPositions.delete(w.web);if(typing)spiderPositions.delete(typing);return;}
 if(w){if(lastFirst!==w.web){lastFirst=w.web;lastGust=0;touchHistory.clear();}if(w.web.gust>lastGust+.08)air(w.web.gust);lastGust=w.web.gust;const nearby=w.web.nearest(w.spider.x,w.spider.y,Infinity),edge=w.spider.target||nearby?.adj?.find(e=>e.active);movingSpider(w.web,w.spider.x,w.spider.y,w.web.w,w.web.h,edge?.id||0,edge?.rest||70);}
 if(typing&&!typing.done&&!v?.active){const s=typing.soundState;if(s?.moving)movingSpider(typing,s.x*1000,s.y*450,1000,450,s.id,s.length);else spiderPositions.delete(typing);}else if(typing)spiderPositions.delete(typing);
 if(v?.active){if(lastScene!==v.scene){lastScene=v.scene;lastBroken=v.scene.broken;touchHistory.clear();}if(v.scene.broken>lastBroken)tear();lastBroken=v.scene.broken;for(const [key,g] of v.scene.grabs){const previous=touchHistory.get(key);touchHistory.set(key,{x:g.point.x,y:g.point.y});if(previous&&Math.hypot(g.point.x-previous.x,g.point.y-previous.y)*v.camera.scale>2)stretch(Math.min(1,.2+Math.hypot(g.point.x-g.origin.x,g.point.y-g.origin.y)*v.camera.scale/150));}}
 },60);
 for(const [id,mode] of [['sound-mode-spider','spider'],['sound-mode-touch','touch']])document.getElementById(id)?.addEventListener('click',()=>{init();setPerformanceMode(mode);});
 setPerformanceMode(performanceMode);
 document.addEventListener('pointermove',e=>{const w=window.__weaving;if(!w||document.body.classList.contains('is-launch')||w.paused||(performanceMode==='spider'&&!w.drag)||e.target.tagName!=='CANVAS')return;touch(w.web,e.clientX,e.clientY,Math.min(1,.3+Math.hypot(e.movementX,e.movementY)/45));});
 window.SilkAudio={pluck,touch,weave,tear,wind:air,connectRack,disconnectRack,setPerformanceMode,get performanceMode(){return performanceMode;},get rackConnected(){return rack;},get context(){return ctx;}};
})();
