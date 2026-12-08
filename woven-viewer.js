/* Spring-driven silk interaction, shared by mouse and tracked fingertips. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id),lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  const at=(s,t)=>lerp(lerp(s.a,s.c,t),lerp(s.c,s.b,t),t);
  const SilkInteraction=window.SilkInteraction;
  const panel=$('woven-viewer'),canvas=$('viewer-canvas'),ctx=canvas.getContext('2d');
  let active=false,scene=null,source=[],camera={x:0,y:0,scale:1},raf=0,last=0,control,hands=[],savedFocus,savedScroll={x:0,y:0},ownsFullscreen=false,openSession=0;
  const handHistory=new Map(),swipeTrails=[];
  function resize(){
    if(!active)return;
    const w=panel.clientWidth,h=panel.clientHeight,dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    const all=source.flatMap(t=>[t.a,t.b,t.c]),minX=Math.min(...all.map(p=>p.x)),maxX=Math.max(...all.map(p=>p.x)),minY=Math.min(...all.map(p=>p.y)),maxY=Math.max(...all.map(p=>p.y));
    const scale=Math.min(Math.max(100,w-50)/(maxX-minX||1),Math.max(100,h-190)/(maxY-minY||1));
    camera={x:w/2-(minX+maxX)*scale/2,y:(h-30)/2-(minY+maxY)*scale/2,scale};scene.scale=scale;scene.clear();handHistory.clear();
  }
  const logical=p=>({x:(p.x-camera.x)/camera.scale,y:(p.y-camera.y)/camera.scale});
  const handPoint=t=>logical({x:t.point.x*panel.clientWidth,y:t.point.y*panel.clientHeight});
  function waveHands(tracks){
    hands=tracks;if(!active)return;const now=performance.now(),present=new Set();
    for(const track of tracks){
      present.add(track.id);const point=handPoint(track),previous=handHistory.get(track.id);
      if(previous){
        const dt=(now-previous.time)/1000,pixels=Math.hypot(point.x-previous.point.x,point.y-previous.point.y)*camera.scale;
        if(dt>0&&dt<=.22&&pixels<Math.max(panel.clientWidth,panel.clientHeight)*.4){
          scene.sweep(previous.point,point,dt,track.id);
          if(pixels>5)swipeTrails.push({a:previous.point,b:point,time:now,broken:false});
        }else scene.end('wave:'+track.id);
      }
      handHistory.set(track.id,{point,time:now});
    }
    for(const id of handHistory.keys())if(!present.has(id)){handHistory.delete(id);scene.end('wave:'+id);}
    control.hint(tracks.length?'无需捏合，触碰后带动蛛丝，拉远才断':'让手进入画面，触碰蛛网后缓慢拉动');
  }
  function ensureControl(){
    if(control)return;
    control=new HandController({
      isInteractive:()=>active,modeChanged:()=>{},hands:waveHands,
      cancelAll:()=>{hands=[];handHistory.clear();swipeTrails.length=0;scene?.clear();}
    });
  }
  function frame(now){
    if(!active)return;raf=requestAnimationFrame(frame);const dt=last?Math.min(.035,(now-last)/1000):0;last=now;
    if(!document.hidden)scene.step(dt);else{scene.clear();handHistory.clear();}
    ctx.clearRect(0,0,panel.clientWidth,panel.clientHeight);ctx.save();ctx.translate(camera.x,camera.y);ctx.scale(camera.scale,camera.scale);scene.draw(ctx);ctx.restore();
    for(let i=swipeTrails.length-1;i>=0;i--){const trail=swipeTrails[i],alpha=1-(now-trail.time)/350;if(alpha<=0){swipeTrails.splice(i,1);continue;}ctx.strokeStyle=trail.broken?`rgba(238,211,159,${alpha*.7})`:`rgba(196,216,196,${alpha*.35})`;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(camera.x+trail.a.x*camera.scale,camera.y+trail.a.y*camera.scale);ctx.lineTo(camera.x+trail.b.x*camera.scale,camera.y+trail.b.y*camera.scale);ctx.stroke();}
    for(const hand of hands){const x=hand.point.x*panel.clientWidth,y=hand.point.y*panel.clientHeight;ctx.strokeStyle='#e8d59f';ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.stroke();}
    const label='断丝 '+scene.broken;if($('viewer-damage').textContent!==label){$('viewer-damage').textContent=label;if(scene.broken)$('viewer-hint').textContent='拉伸超过弹性范围，丝线断开；连在网上的部分会回弹。';}
  }
  async function open(threads){
    if(active||!threads.length)return;
    const session=++openSession;source=threads;scene=new SilkInteraction(source);active=true;savedFocus=document.activeElement;savedScroll={x:scrollX,y:scrollY};
    panel.hidden=false;document.body.classList.add('is-viewing');for(const el of document.querySelectorAll('body>main,body>header,body>footer'))el.inert=true;
    ensureControl();resize();last=0;raf=requestAnimationFrame(frame);$('viewer-close').focus();
    try{if(panel.requestFullscreen){await panel.requestFullscreen();if(session!==openSession||!active){if(document.fullscreenElement===panel)await document.exitFullscreen();return;}ownsFullscreen=true;resize();}}
    catch{/* A full-window view remains available when browser fullscreen is blocked. */}
  }
  function close(){
    if(!active)return;++openSession;active=false;cancelAnimationFrame(raf);control?.stop();hands=[];scene?.clear();panel.hidden=true;document.body.classList.remove('is-viewing');
    for(const el of document.querySelectorAll('body>main,body>header,body>footer'))el.inert=false;
    if(document.fullscreenElement===panel)document.exitFullscreen().catch(()=>{});ownsFullscreen=false;
    savedFocus?.focus({preventScroll:true});window.scrollTo(savedScroll.x,savedScroll.y);
  }
  $('viewer-close').addEventListener('click',close);
  $('viewer-restore').addEventListener('click',()=>{if(active){scene=new SilkInteraction(source);scene.scale=camera.scale;handHistory.clear();swipeTrails.length=0;$('viewer-hint').textContent='蛛网已恢复。食指碰到丝线后带动它，拉远才断，无需捏合。';}});
  document.addEventListener('fullscreenchange',()=>{if(active&&ownsFullscreen&&document.fullscreenElement!==panel)close();else if(active)resize();});
  document.addEventListener('keydown',e=>{if(!active)return;if(e.key==='Escape'){e.preventDefault();close();}else if(e.key==='Tab'){
    const controls=[...panel.querySelectorAll('button,canvas[tabindex]')].filter(el=>!el.disabled&&el.getClientRects().length),i=controls.indexOf(document.activeElement);
    if(e.shiftKey&&i<=0){e.preventDefault();controls.at(-1)?.focus();}else if(!e.shiftKey&&(i<0||i===controls.length-1)){e.preventDefault();controls[0]?.focus();}
  }});
  window.addEventListener('resize',resize);window.addEventListener('pagehide',close);
  const mousePoint=e=>{const rect=canvas.getBoundingClientRect();return logical({x:e.clientX-rect.left,y:e.clientY-rect.top});};
  canvas.addEventListener('pointerdown',e=>{if(!active||e.button!==0)return;canvas.setPointerCapture(e.pointerId);if(!scene.start('mouse',mousePoint(e)))$('viewer-hint').textContent='靠近一根丝线按住拖动，轻拉拨动，拉远扯断。';});
  canvas.addEventListener('pointermove',e=>{if(active)scene.move('mouse',mousePoint(e));});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>scene?.end('mouse'));
  window.wovenViewer={open,close,get active(){return active;},get scene(){return scene;},get camera(){return {...camera};},get controller(){return control;}};
  window.SilkInteraction=SilkInteraction;
})();
