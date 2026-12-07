/* Follow the actual calligraphy paths as the silk is drawn. */
(() => {
  const source=[...document.querySelectorAll('#silk-strokes path')],spider=document.getElementById('title-spider');
  if(!source.length||!spider)return;
  // Build a route with separate drawing and return legs. Nearby reverse
  // strokes use the exact existing segment instead of adding a parallel silk.
  const ns='http://www.w3.org/2000/svg',group=document.getElementById('silk-strokes');
  const grid=new Map(),cell=8,routes=[];
  const key=(x,y)=>`${Math.floor(x/cell)},${Math.floor(y/cell)}`;
  function remember(a,b){
    if(Math.hypot(b.x-a.x,b.y-a.y)<.05)return;
    const segment={a,b};
    for(let x=Math.floor(Math.min(a.x,b.x)/cell)-1;x<=Math.floor(Math.max(a.x,b.x)/cell)+1;x++)
      for(let y=Math.floor(Math.min(a.y,b.y)/cell)-1;y<=Math.floor(Math.max(a.y,b.y)/cell)+1;y++){
        const k=`${x},${y}`;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(segment);
      }
  }
  function existing(p,dx,dy){
    let best=null,distance=4.2*4.2;
    for(const {a,b} of grid.get(key(p.x,p.y))||[]){
      const vx=b.x-a.x,vy=b.y-a.y,l2=vx*vx+vy*vy;
      if((vx*dx+vy*dy)/Math.sqrt(l2*(dx*dx+dy*dy)||1)>-.5)continue;
      const t=Math.max(0,Math.min(1,((p.x-a.x)*vx+(p.y-a.y)*vy)/l2));
      const q={x:a.x+vx*t,y:a.y+vy*t},d=(p.x-q.x)**2+(p.y-q.y)**2;
      if(d<distance){distance=d;best=q;}
    }
    return best;
  }
  for(const original of source){
    const length=original.getTotalLength(),count=Math.ceil(length/1.25);
    let previous=original.getPointAtLength(0),rawPrevious=previous,run={returning:false,points:[previous],raw:[previous]};
    function finish(){
      if(run.points.length<2)return;
      const path=document.createElementNS(ns,'path');
      const extent=run.points.reduce((sum,p,i)=>sum+(i?Math.hypot(p.x-run.points[i-1].x,p.y-run.points[i-1].y):0),0);
      // A brief crossing is not a return trip. Preserve its original curve.
      if(run.returning&&extent<15){run.returning=false;run.points=run.raw;}
      const points=run.points.map((p,i,all)=>{
        if(run.returning||i===0||i===all.length-1)return p;
        const neighbors=all.slice(Math.max(0,i-3),Math.min(all.length,i+4));
        return {x:neighbors.reduce((s,q)=>s+q.x,0)/neighbors.length,y:neighbors.reduce((s,q)=>s+q.y,0)/neighbors.length};
      });
      path.setAttribute('d',points.map((p,i)=>`${i?'L':'M'}${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join(' '));
      if(run.returning){path.setAttribute('stroke','none');path.dataset.returning='true';}
      group.appendChild(path);
      if(path.getTotalLength()<.02){path.remove();return;}
      routes.push(path);
    }
    for(let i=1;i<=count;i++){
      const raw=original.getPointAtLength(length*i/count),hit=existing(raw,raw.x-rawPrevious.x,raw.y-rawPrevious.y);
      const returning=!!hit,p=hit||raw;
      if(returning!==run.returning){finish();run={returning,points:[previous],raw:[rawPrevious]};}
      run.points.push(p);run.raw.push(raw);
      if(!returning)remember(previous,p);
      previous=p;rawPrevious=raw;
    }
    finish();original.remove();
  }
  const paths=routes,lengths=paths.map(p=>p.getTotalLength());
  // Return legs are walked faster, without changing any already drawn silk.
  const durations=lengths.map((l,i)=>l/(paths[i].dataset.returning?1.65:1)),total=durations.reduce((a,b)=>a+b,0),reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let raf=0,start=0;
  function paint(fraction){
    let remaining=total*fraction,active=paths.length-1,point;
    paths.forEach((p,i)=>{const progress=fraction>=1?1:Math.max(0,Math.min(1,remaining/durations[i])),drawn=lengths[i]*progress;p.style.strokeDasharray=String(lengths[i]);p.style.strokeDashoffset=String(lengths[i]-drawn);if(remaining>=0||fraction>=1){active=i;point=p.getPointAtLength(drawn);spider.dataset.returning=String(!!p.dataset.returning);}remaining-=durations[i];});
    if(point){spider.setAttribute('transform',`translate(${point.x} ${point.y}) scale(.63)`);spider.style.opacity='1';}
  }
  function frame(now){
    if(!start)start=now;
    const t=Math.min(1,Math.max(0,(now-start-400)/10500));paint(t);
    if(t<1)raf=requestAnimationFrame(frame);
  }
  function replay(){cancelAnimationFrame(raf);start=0;if(!document.body.classList.contains('is-launch'))return;paint(reduce.matches?1:0);if(!reduce.matches)raf=requestAnimationFrame(frame);}
  new MutationObserver(replay).observe(document.body,{attributes:true,attributeFilter:['class']});
  reduce.addEventListener('change',replay);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelAnimationFrame(raf);else replay();});replay();
})();
