/* Woven lettering from sampled glyph contours; each visible thread is drawn by the spider. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id),input=$('type-input'),W=1000,H=450;
  const PAD=220;
  const buffer=document.createElement('canvas');buffer.width=(W+PAD*2)*3;buffer.height=(H+PAD*2)*3;
  const ink=buffer.getContext('2d');ink.scale(3,3);ink.translate(PAD,PAD);
  const glyphMask=document.createElement('canvas');glyphMask.width=W;glyphMask.height=H;
  const maskCtx=glyphMask.getContext('2d',{willReadFrequently:true});
  let english,chinese,englishError=false,chineseError=false,pInstance,threads=[],framework=[],legs=[],leg=0,distance=0,total=0,completed=0,position={x:500,y:225},timer,composing=false,done=false,lastLabel='',lastBuilt='';
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const initialPixelRatio=window.devicePixelRatio||1;
  function canvasSize(){
    const host=$('type-canvas');
    // Desktop page zoom changes DPR and the CSS viewport at the same time.
    // Restore the lost CSS area so fit-to-canvas does not undo that zoom.
    const zoom=(window.devicePixelRatio||1)/initialPixelRatio;
    document.body.style.minWidth='';
    host.style.height='';
    const width=Math.round(host.clientWidth*zoom),height=Math.round(host.clientHeight*zoom);
    // Grow the page with the artwork, rather than cropping an enlarged canvas
    // inside a smaller scrollable panel. Gutters use the CSS viewport width.
    document.body.style.minWidth=Math.ceil(Math.max(document.documentElement.clientWidth,width+innerWidth*.08))+'px';
    host.style.height=height+'px';
    return {width,height};
  }
  function centerCanvas(){
    requestAnimationFrame(()=>{
      const page=document.documentElement;
      window.scrollTo({left:Math.max(0,(page.scrollWidth-page.clientWidth)/2),top:window.scrollY,behavior:'instant'});
    });
  }
  let scrubbing=false;
  let textBounds={x:0,y:0,w:W,h:H};
  let frameBounds=null;
  function view(){
    const bounds=frameBounds||textBounds;
    const cx=textBounds.x+textBounds.w/2,cy=textBounds.y+textBounds.h/2;
    const halfW=Math.max(cx-bounds.x,bounds.x+bounds.w-cx),halfH=Math.max(cy-bounds.y,bounds.y+bounds.h-cy);
    // Let the whole web fill its display area instead of capping the glyph size.
    const scale=Math.min((pInstance.width-40)/(halfW*2),(pInstance.height-40)/(halfH*2));
    return {scale,x:pInstance.width/2-cx*scale,y:pInstance.height/2-cy*scale};
  }
  function buildFramework(){
    framework=[];frameBounds=null;if(!threads.length)return;
    const cx=textBounds.x+textBounds.w/2,cy=textBounds.y+textBounds.h/2;
    const rx=textBounds.w*.70+10,ry=textBounds.h*.80+10,spokes=18,rings=6;
    const center={x:cx+rx*.04,y:cy-ry*.06};
    const radial=Array.from({length:spokes},(_,j)=>{
      const angle=j*Math.PI*2/spokes-.48+(random(j,rx,3)-.5)*.13;
      return {angle,reach:.86+random(j,rx,6)*.14};
    });
    const nodeCache=new Map();
    const point=(j,r)=>{
      j=(j+spokes)%spokes;const key=j+':'+r.toFixed(4);if(nodeCache.has(key))return nodeCache.get(key);
      const base=radial[j],angle=base.angle+Math.sin(j*1.47+r*4.1)*.036*Math.min(r,1);
      const radius=Math.pow(r,1.08)*base.reach*(1+Math.sin(j*1.8+r*5)*.045);
      const node={x:center.x+Math.cos(angle)*rx*radius,y:center.y+Math.sin(angle)*ry*radius};nodeCache.set(key,node);return node;
    };
    const silk=(a,b,kind)=>{
      const span=Math.hypot(b.x-a.x,b.y-a.y),variation=random(a.x,b.y,9);
      const sag=kind==='ring'?Math.min(ry*.075,span*(.055+variation*.15)):span*(.006+variation*.022);
      const thread={a,b,c:{x:(a.x+b.x)/2+(variation-.5)*span*.045,y:(a.y+b.y)/2+sag},kind,weight:(kind==='ring'?.55:.65)*(.88+variation*.24),alpha:kind==='anchor'?.44:kind==='radial'?.38:kind==='tie'?.25+variation*.10:.30,frame:true};
      framework.push(thread);return thread;
    };
    // Anchor lines first, then load-bearing spokes, then concentric capture silk.
    for(let j=0;j<spokes;j+=3)silk(point(j,1.17),point(j,1),'anchor');
    for(let j=0;j<spokes;j++)silk(point(j,1),point(j+1,1),'ring');
    for(let j=0;j<spokes;j++)for(let r=1;r<=rings;r++)silk(r===1?center:point(j,(r-1)/rings),point(j,r/rings),'radial');
    for(let r=rings-1;r>=1;r--)for(let j=0;j<spokes;j++)silk(point(j,r/rings),point(j+1,r/rings),'ring');
    // Ties can latch onto ring segments as well as intersections.
    const attachmentSites=[];
    for(const thread of framework)if(thread.kind==='ring')for(const t of [0,.32,.68])attachmentSites.push({point:curve(thread,t),host:thread,t});
    const groups=new Map();for(const thread of threads){const key=thread.line+':'+thread.char;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(thread.a,thread.b);}
    for(const [key,candidates] of groups){
      const chosen=new Set(),targets=new Set();
      for(let sector=0;sector<8;sector++){
        const angle=sector*Math.PI/4+(random(candidates[0].x,sector,12)-.5)*.35,dx=Math.cos(angle),dy=Math.sin(angle);
        const ranked=candidates.slice().sort((a,b)=>(dx*b.x+dy*b.y)-(dx*a.x+dy*a.y));
        const shortlist=ranked.slice(0,Math.max(8,Math.ceil(ranked.length*.18)));
        const offset=Math.floor(random(sector,key.length,21)*shortlist.length);
        let p;
        for(let i=0;i<shortlist.length;i++){const q=shortlist[(i+offset)%shortlist.length],id=Math.round(q.x)+':'+Math.round(q.y);if(!chosen.has(id)){p=q;chosen.add(id);break;}}
        if(!p)continue;
        let near=null,best=Infinity;
        for(let i=0;i<attachmentSites.length;i++){
          const site=attachmentSites[i],node=site.point;if(targets.has(i)||dx*(node.x-p.x)+dy*(node.y-p.y)<1)continue;
          const d=Math.hypot(node.x-p.x,node.y-p.y),alignment=((node.x-p.x)*dx+(node.y-p.y)*dy)/Math.max(d,1);
          const cost=d*(1.4-alignment*.4)*(1+random(i,sector,4)*.2);
          if(d>3&&cost<best){best=cost;near={node,index:i,host:site.host,t:site.t};}
        }
        if(near){
          targets.add(near.index);const tie=silk(near.node,p,'tie');
          const [line,char]=key.split(':').map(Number);
          tie.line=line;tie.char=char;
          tie.hostThread=near.host;tie.hostT=near.t;
          // The attachment point is an actual glyph-thread endpoint. Build its
          // support only after that portion of this character has been woven.
          tie.afterThread=threads.find(thread=>thread.line===line&&thread.char===char&&(thread.a===p||thread.b===p));
        }
      }
    }
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const thread of framework)for(const p of [thread.a,thread.b,thread.c]){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);}
    frameBounds={x:x0,y:y0,w:x1-x0,h:y1-y0};
  }
  function measureArtwork(){
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    const include=p=>{x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);};
    for(const thread of threads){
      include(thread.a);include(thread.b);
      for(const axis of ['x','y']){
        const denominator=thread.a[axis]-2*thread.c[axis]+thread.b[axis];
        const t=denominator?(thread.a[axis]-thread.c[axis])/denominator:-1;
        if(t>0&&t<1)include(curve(thread,t));
      }
    }
    textBounds=threads.length?{x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0)}:{x:0,y:0,w:W,h:H};
  }
  const random=(a,b,c)=>{const n=Math.sin(a*17.13+b*41.73+c*13.91)*14371.137;return n-Math.floor(n);};
  const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  const isChinese=c=>/[^\u0000-\u024f]/u.test(c);
  function status(message){if(message!==lastLabel){$('type-state').textContent=message;lastLabel=message;}}
  function curve(thread,t){return lerp(lerp(thread.a,thread.c,t),lerp(thread.c,thread.b,t),t);}
  function stroke(ctx,thread,t=1){
    ctx.strokeStyle=`rgba(232,220,192,${thread.alpha})`;ctx.lineWidth=thread.weight;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(thread.a.x,thread.a.y);
    const c=lerp(thread.a,thread.c,t),end=curve(thread,t);ctx.quadraticCurveTo(c.x,c.y,end.x,end.y);ctx.stroke();
    if(thread.frame&&t===1){ctx.fillStyle='rgba(232,236,214,.48)';ctx.beginPath();ctx.arc(end.x,end.y,.65,0,Math.PI*2);ctx.fill();}
  }
  function updateProgress(){
    const percent=total?Math.min(100,completed/total*100):0,slider=$('type-progress');
    slider.value=String(Math.round(percent*10));slider.style.setProperty('--weave-progress',percent+'%');slider.disabled=!legs.length;
    $('type-watch').disabled=!done||!legs.length;
    slider.setAttribute('aria-valuetext',percent.toFixed(1)+'%');
  }
  function describeProgress(){
    if(!total)return;
    const percent=Math.min(100,Math.floor(completed/total*100));
    status(done?'编织完成 · '+threads.length+' 根文字丝线':(legs[leg]?.stage==='framework'?'正在拉起蛛网框架':'正在网上逐字编织')+' · '+percent+'%');
  }
  function reset(){leg=0;distance=0;completed=0;done=false;scrubbing=false;ink.clearRect(-PAD,-PAD,W+PAD*2,H+PAD*2);position=legs[0]?.a||{x:500,y:225};updateProgress();}
  function seek(fraction){
    if(!legs.length||!Number.isFinite(fraction))return;
    const target=Math.max(0,Math.min(1,fraction))*total;
    if(target<completed){ink.clearRect(-PAD,-PAD,W+PAD*2,H+PAD*2);leg=0;distance=0;completed=0;}
    let start=completed-distance;
    while(leg<legs.length&&(target>=total||start+legs[leg].cost<=target)){
      const current=legs[leg];if(current.thread)stroke(ink,current.thread);start+=current.cost;leg++;
    }
    completed=target;done=target>=total;distance=done?0:target-start;
    if(done){leg=legs.length;position=legs.at(-1).b;}
    else{const current=legs[leg],t=Math.min(1,distance/current.cost);position=current.thread?curve(current.thread,t):lerp(current.a,current.b,t);}
    $('type-finish').disabled=done;updateProgress();describeProgress();
  }
  function finish(){
    if(!legs.length)return;
    seek(1);
  }
  function build(){
    if(!pInstance||!english){status(englishError?'字体加载失败，请刷新后重试':'正在准备字体…');return;}
    const chars=Array.from(input.value).slice(0,40);input.value=chars.join('');$('type-count').textContent=chars.length+' / 40';
    if(chars.some(isChinese)&&!chinese){threads=[];framework=[];frameBounds=null;legs=[];total=0;reset();status(chineseError?'中文字体加载失败，请刷新后重试':'正在准备中文字体，首次加载需要一点时间…');$('type-finish').disabled=true;$('type-replay').disabled=true;return;}
    lastBuilt=input.value;threads=[];framework=[];frameBounds=null;legs=[];total=0;
    const text=input.value.trim();
    if(!text){reset();status('写下文字，开始新的编织');$('type-replay').disabled=true;$('type-finish').disabled=true;return;}
    const font=c=>isChinese(c)?chinese:english;
    const advance=(c,size)=>c===' '?size*.35:Math.max(size*.1,font(c).textBounds(c,0,0,size).w)+size*.065;
    const lines=[];let row='',width=0;
    const tokens=text.match(/[A-Za-z\u00c0-\u024f]+|[^A-Za-z\u00c0-\u024f]/gu)||[];
    for(const token of tokens){
      const tokenWidth=Array.from(token).reduce((sum,c)=>sum+advance(c,140),0);
      if(token==='\n'||(width+tokenWidth>850&&row)){lines.push(row.trimEnd());row='';width=0;if(token==='\n')continue;}
      if(token===' '&&!row)continue;
      row+=token;width+=tokenWidth;
    }
    if(row)lines.push(row);
    const widest=Math.max(...lines.map(line=>Array.from(line).reduce((sum,c)=>sum+advance(c,140),0)),1);
    const size=Math.min(140,330/Math.max(1,lines.length),140*850/widest),lineH=size*1.15;
    const points=[];maskCtx.clearRect(0,0,W,H);maskCtx.fillStyle='#fff';
    lines.forEach((line,lineIndex)=>{
      let x=0;const rowPoints=[],outlines=[];
      for(const [charIndex,c] of Array.from(line).entries()){
        if(c!==' '){
          for(const pt of font(c).textToPoints(c,x,0,size,{sampleFactor:.1,simplifyThreshold:0}))rowPoints.push({x:pt.x,y:pt.y,id:charIndex,line:lineIndex});
          outlines.push(font(c).font.getPath(c,x,0,size));
        }
        x+=advance(c,size);
      }
      if(!rowPoints.length)return;
      const minX=Math.min(...rowPoints.map(p=>p.x)),maxX=Math.max(...rowPoints.map(p=>p.x));
      const yOffset=H/2-(lines.length-1)*lineH/2+size*.32;
      maskCtx.save();maskCtx.translate((W-maxX+minX)/2-minX,yOffset+lineIndex*lineH);
      for(const outline of outlines){outline.fill='#fff';outline.draw(maskCtx);}maskCtx.restore();
      for(const point of rowPoints)points.push({...point,x:point.x+(W-maxX+minX)/2-minX,y:point.y+yOffset+lineIndex*lineH});
    });
    const mask=maskCtx.getImageData(0,0,W,H).data;
    function followsInk(a,b){
      let filled=0,gap=0,maxGap=0;const steps=Math.max(8,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/1.5));
      for(let k=0;k<=steps;k++){
        const x=Math.round(a.x+(b.x-a.x)*k/steps),y=Math.round(a.y+(b.y-a.y)*k/steps);
        if(x>=0&&x<W&&y>=0&&y<H&&mask[(y*W+x)*4+3]>60){filled++;gap=0;}else{gap++;maxGap=Math.max(maxGap,gap);}
      }
      return filled/(steps+1)>.54&&maxGap/steps*Math.hypot(b.x-a.x,b.y-a.y)<size*.12;
    }
    for(let layer=0;layer<7;layer++){
      const rows=new Map(),height=size*(.05+layer*.01);
      for(const point of points){const k=point.line+':'+Math.floor(point.y/height);if(!rows.has(k))rows.set(k,[]);rows.get(k).push(point);}
      for(const row of rows.values()){
        row.sort((a,b)=>a.x-b.x);
        for(let i=0;i<row.length-1;){
          const a=row[i],span=random(a.x,a.y,layer+2)>.62?2:1,j=Math.min(row.length-1,i+span),b=row[j];
          const sameChar=a.id===b.id;
          const adjacent=Math.abs(a.id-b.id)===1,spanLength=Math.hypot(b.x-a.x,b.y-a.y);
          const shortBridge=adjacent&&spanLength<size*.22&&random(a.x,b.y,layer)>.965;
          const longBridge=adjacent&&layer%3===0&&spanLength>=size*.22&&spanLength<size*1.25&&random(a.x,b.y,layer+23)>.82;
          const eligible=sameChar?followsInk(a,b):(shortBridge||longBridge);
          if(eligible&&random(a.x,a.y,layer)>.1){
            const jitter=size*.0081;
            const shift=(p,s)=>({x:p.x+(random(p.x,p.y,s)-.5)*jitter*2,y:p.y+(random(p.y,p.x,s+3)-.5)*jitter*2});
            const start=shift(a,layer*17),end=shift(b,layer*17+5);
            const c={x:(start.x+end.x)/2+(random(a.x,b.y,layer+7)-.5)*jitter,y:(start.y+end.y)/2+size*.03*(.35+random(b.x,a.y,layer+8)*.65)+Math.abs(end.x-start.x)*.03};
            threads.push({a:start,b:end,c,line:a.line,char:Math.max(a.id,b.id),layer,bridge:!sameChar,longBridge:!sameChar&&longBridge,weight:.25+random(a.x,a.y,layer+9)*.30,alpha:sameChar?.38+random(b.x,b.y,layer+11)*.38:longBridge?.32:.23});
          }
          i+=random(b.x,b.y,layer+4)>.7?2:1;
        }
      }
    }
    // Finish all layers of a character before moving on to the next one.
    // A bridge belongs to the later character, so it never reveals it early.
    threads.sort((a,b)=>a.line-b.line||a.char-b.char||a.layer-b.layer);
    measureArtwork();
    buildFramework();
    const supports=new Map();
    for(const tie of framework)if(tie.kind==='tie'&&tie.afterThread){
      if(!supports.has(tie.afterThread))supports.set(tie.afterThread,[]);
      supports.get(tie.afterThread).push(tie);
    }
    const sequence=framework.filter(thread=>thread.kind!=='tie');
    for(const thread of threads)sequence.push(thread,...(supports.get(thread)||[]));
    let previous=sequence[0]?.a||position;
    for(const thread of sequence){
      const travel=Math.hypot(previous.x-thread.a.x,previous.y-thread.a.y);
      const stage=thread.frame&&thread.kind!=='tie'?'framework':'letters';
      if(travel>.1)legs.push({a:previous,b:thread.a,length:travel,cost:travel/48,stage});
      let length=0,last=thread.a;for(let i=1;i<=12;i++){const point=curve(thread,i/12);length+=Math.hypot(point.x-last.x,point.y-last.y);last=point;}
      if(length>.01)legs.push({a:thread.a,b:thread.b,thread,length,cost:length/38,stage});previous=thread.b;
    }
    total=legs.reduce((sum,l)=>sum+l.cost,0);reset();$('type-replay').disabled=!legs.length;$('type-finish').disabled=!legs.length;
    status(legs.length?'小蜘蛛正在拉起蛛网框架…':'这些字符暂时没有可编织的轮廓');
    if(reduce)finish();
  }
  function spider(ctx,point,time){
    ctx.save();ctx.translate(point.x,point.y);ctx.strokeStyle='#e5dfc2';ctx.fillStyle='#d6d6bc';ctx.lineWidth=1;ctx.shadowColor='#d6d6bc';ctx.shadowBlur=4;
    for(const side of [-1,1])for(let i=0;i<4;i++){
      const walk=done?0:Math.sin(time*12+i*1.6+side)*1.2;
      ctx.beginPath();ctx.moveTo(side*2,-3+i*2);ctx.lineTo(side*(8+(i===1||i===2?2:0)),-10+i*6+walk);ctx.lineTo(side*13,-17+i*10+walk);ctx.stroke();
    }
    ctx.beginPath();ctx.ellipse(0,4,3.5,5.6,0,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(0,-3,2.2,2.8,0,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  new p5(p=>{
    pInstance=p;
    p.setup=()=>{
      const host=$('type-canvas'),size=canvasSize();p.createCanvas(size.width,size.height).parent(host);p.pixelDensity(Math.min(devicePixelRatio||1,2));centerCanvas();
      p.loadFont('https://res.cloudinary.com/x9shjvco/raw/upload/v1796708421/JosefinSlab-Regular.ttf',f=>{english=f;build();},()=>{englishError=true;build();});
      p.loadFont('https://res.cloudinary.com/x9shjvco/raw/upload/v1796706968/%E6%A3%92%E6%A3%92%E4%BD%93-6638.otf',f=>{chinese=f;if(Array.from(input.value).some(isChinese))build();},()=>{chineseError=true;if(Array.from(input.value).some(isChinese))build();});
    };
    p.draw=()=>{
      if(document.hidden||window.wovenViewer?.active)return;
      // Match the first scene: 48 screen pixels/s walking, 38 weaving.
      // Compensate for the logical artboard scale, including mobile screens.
      const camera=view(),screenScale=camera.scale;
      let budget=scrubbing?0:Math.min(p.deltaTime/1000,.05)/screenScale;
      while(budget>0&&leg<legs.length){
        const current=legs[leg],amount=Math.min(current.cost-distance,budget);distance+=amount;completed+=amount;budget-=amount;
        const t=Math.min(1,distance/current.cost);position=current.thread?curve(current.thread,t):lerp(current.a,current.b,t);
        if(t<1)break;
        if(current.thread)stroke(ink,current.thread);leg++;distance=0;
      }
      if(total&&!done){if(leg===legs.length){done=true;$('type-finish').disabled=true;}updateProgress();describeProgress();}
      p.clear();const ctx=p.drawingContext,scale=camera.scale;
      ctx.save();ctx.translate(camera.x,camera.y);ctx.scale(scale,scale);ctx.drawImage(buffer,-PAD,-PAD,W+PAD*2,H+PAD*2);
      const current=legs[leg];if(current?.thread)stroke(ctx,current.thread,distance/current.cost);
      ctx.restore();
      if(legs.length)spider(ctx,{x:camera.x+position.x*scale,y:camera.y+position.y*scale},p.millis()/1000);
    };
    p.windowResized=()=>{if(window.wovenViewer?.active)return;const size=canvasSize();p.pixelDensity(Math.min(devicePixelRatio||1,2));p.resizeCanvas(size.width,size.height);centerCanvas();};
  });
  input.addEventListener('compositionstart',()=>{composing=true;clearTimeout(timer);});
  input.addEventListener('compositionend',()=>{composing=false;clearTimeout(timer);build();});
  input.addEventListener('input',()=>{if(composing)return;clearTimeout(timer);timer=setTimeout(build,280);});
  $('type-finish').addEventListener('click',()=>{clearTimeout(timer);if(input.value!==lastBuilt)build();finish();});
  $('type-replay').addEventListener('click',()=>{clearTimeout(timer);build();});
  $('type-watch').addEventListener('click',()=>{if(done&&legs.length)window.wovenViewer.open([...framework,...threads]);});
  $('type-progress').addEventListener('pointerdown',()=>{scrubbing=true;});
  $('type-progress').addEventListener('input',event=>{const fraction=Number(event.target.value)/1000;clearTimeout(timer);if(input.value!==lastBuilt)build();seek(fraction);});
  for(const event of ['pointerup','pointercancel','blur'])window.addEventListener(event,()=>{scrubbing=false;});
  window.__wovenType={get threads(){return threads;},get framework(){return framework;},get stage(){return done?'complete':legs[leg]?.stage||'empty';},get legs(){return legs;},get done(){return done;},get progress(){return total?completed/total:0;},get soundState(){return {moving:!done&&!scrubbing&&!!legs[leg],weaving:!done&&!scrubbing&&!!legs[leg]?.thread,x:(position.x-textBounds.x)/Math.max(1,textBounds.w),y:(position.y-textBounds.y)/Math.max(1,textBounds.h),id:leg,length:legs[leg]?.length||70};},get view(){return {...view(),bounds:{...textBounds},frameBounds:frameBounds&&{...frameBounds}};},build,finish,seek};
})();
