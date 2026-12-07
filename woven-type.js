/* Woven lettering from sampled glyph contours; each visible thread is drawn by the spider. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id),input=$('type-input'),W=1000,H=450;
  const buffer=document.createElement('canvas');buffer.width=W*2;buffer.height=H*2;
  const ink=buffer.getContext('2d');ink.scale(2,2);
  let english,chinese,englishError=false,chineseError=false,pInstance,threads=[],legs=[],leg=0,distance=0,total=0,completed=0,position={x:500,y:225},timer,composing=false,done=false,lastLabel='',lastBuilt='';
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const random=(a,b,c)=>{const n=Math.sin(a*17.13+b*41.73+c*13.91)*14371.137;return n-Math.floor(n);};
  const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  const isChinese=c=>/[^\u0000-\u024f]/u.test(c);
  function status(message){if(message!==lastLabel){$('type-state').textContent=message;lastLabel=message;}}
  function curve(thread,t){return lerp(lerp(thread.a,thread.c,t),lerp(thread.c,thread.b,t),t);}
  function stroke(ctx,thread,t=1){
    ctx.strokeStyle=`rgba(232,220,192,${thread.alpha})`;ctx.lineWidth=thread.weight;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(thread.a.x,thread.a.y);
    const c=lerp(thread.a,thread.c,t),end=curve(thread,t);ctx.quadraticCurveTo(c.x,c.y,end.x,end.y);ctx.stroke();
  }
  function reset(){leg=0;distance=0;completed=0;done=false;ink.clearRect(0,0,W,H);position=legs[0]?.a||{x:500,y:225};$('type-progress').style.width='0%';}
  function finish(){
    if(!legs.length)return;
    for(let i=leg;i<legs.length;i++)if(legs[i].thread)stroke(ink,legs[i].thread);
    leg=legs.length;distance=0;completed=total;done=true;position=legs.at(-1).b;
    $('type-progress').style.width='100%';status('编织完成 · '+threads.length+' 根丝线');$('type-finish').disabled=true;
  }
  function build(){
    if(!pInstance||!english){status(englishError?'字体加载失败，请刷新后重试':'正在准备字体…');return;}
    const chars=Array.from(input.value).slice(0,40);input.value=chars.join('');$('type-count').textContent=chars.length+' / 40';
    if(chars.some(isChinese)&&!chinese){threads=[];legs=[];total=0;reset();status(chineseError?'中文字体加载失败，请刷新后重试':'正在准备中文字体，首次加载需要一点时间…');$('type-finish').disabled=true;$('type-replay').disabled=true;return;}
    lastBuilt=input.value;threads=[];legs=[];total=0;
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
    const points=[];
    lines.forEach((line,lineIndex)=>{
      let x=0;const rowPoints=[];
      for(const [charIndex,c] of Array.from(line).entries()){
        if(c!==' ')for(const pt of font(c).textToPoints(c,x,0,size,{sampleFactor:.1,simplifyThreshold:0}))rowPoints.push({x:pt.x,y:pt.y,id:charIndex,line:lineIndex});
        x+=advance(c,size);
      }
      if(!rowPoints.length)return;
      const minX=Math.min(...rowPoints.map(p=>p.x)),maxX=Math.max(...rowPoints.map(p=>p.x));
      const yOffset=H/2-(lines.length-1)*lineH/2+size*.32;
      for(const point of rowPoints)points.push({...point,x:point.x+(W-maxX+minX)/2-minX,y:point.y+yOffset+lineIndex*lineH});
    });
    for(let layer=0;layer<10;layer++){
      const rows=new Map(),height=size*(.05+layer*.01);
      for(const point of points){const k=point.line+':'+Math.floor(point.y/height);if(!rows.has(k))rows.set(k,[]);rows.get(k).push(point);}
      for(const row of rows.values()){
        row.sort((a,b)=>a.x-b.x);
        for(let i=0;i<row.length-1;){
          const a=row[i],span=random(a.x,a.y,layer+2)>.62?2:1,j=Math.min(row.length-1,i+span),b=row[j];
          if(Math.abs(a.id-b.id)<=1&&random(a.x,a.y,layer)>.1){
            const jitter=size*.0081;
            const shift=(p,s)=>({x:p.x+(random(p.x,p.y,s)-.5)*jitter*2,y:p.y+(random(p.y,p.x,s+3)-.5)*jitter*2});
            const start=shift(a,layer*17),end=shift(b,layer*17+5);
            const c={x:(start.x+end.x)/2+(random(a.x,b.y,layer+7)-.5)*jitter,y:(start.y+end.y)/2+size*.03*(.35+random(b.x,a.y,layer+8)*.65)+Math.abs(end.x-start.x)*.03};
            threads.push({a:start,b:end,c,line:a.line,char:Math.max(a.id,b.id),layer,weight:.28+random(a.x,a.y,layer+9)*.45,alpha:.37+random(b.x,b.y,layer+11)*.55});
          }
          i+=random(b.x,b.y,layer+4)>.7?2:1;
        }
      }
    }
    // Finish all layers of a character before moving on to the next one.
    // A bridge belongs to the later character, so it never reveals it early.
    threads.sort((a,b)=>a.line-b.line||a.char-b.char||a.layer-b.layer);
    let previous=threads[0]?.a||position;
    for(const thread of threads){
      const travel=Math.hypot(previous.x-thread.a.x,previous.y-thread.a.y);
      if(travel>.1)legs.push({a:previous,b:thread.a,length:travel,cost:travel/48});
      let length=0,last=thread.a;for(let i=1;i<=12;i++){const point=curve(thread,i/12);length+=Math.hypot(point.x-last.x,point.y-last.y);last=point;}
      if(length>.01)legs.push({a:thread.a,b:thread.b,thread,length,cost:length/38});previous=thread.b;
    }
    total=legs.reduce((sum,l)=>sum+l.cost,0);reset();$('type-replay').disabled=!legs.length;$('type-finish').disabled=!legs.length;
    status(legs.length?'小蜘蛛正在编织…':'这些字符暂时没有可编织的轮廓');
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
      const host=$('type-canvas');p.createCanvas(host.clientWidth,host.clientHeight).parent(host);p.pixelDensity(Math.min(devicePixelRatio||1,2));
      p.loadFont('vendor/fonts/SourceSerif4-Regular.ttf',f=>{english=f;build();},()=>{englishError=true;build();});
      p.loadFont('vendor/fonts/NotoSansSC-Bold.ttf',f=>{chinese=f;if(Array.from(input.value).some(isChinese))build();},()=>{chineseError=true;if(Array.from(input.value).some(isChinese))build();});
    };
    p.draw=()=>{
      if(document.hidden)return;
      // Match the first scene: 48 screen pixels/s walking, 38 weaving.
      // Compensate for the logical artboard scale, including mobile screens.
      const screenScale=Math.min(p.width/W,p.height/H);
      let budget=Math.min(p.deltaTime/1000,.05)/screenScale;
      while(budget>0&&leg<legs.length){
        const current=legs[leg],amount=Math.min(current.cost-distance,budget);distance+=amount;completed+=amount;budget-=amount;
        const t=Math.min(1,distance/current.cost);position=current.thread?curve(current.thread,t):lerp(current.a,current.b,t);
        if(t<1)break;
        if(current.thread)stroke(ink,current.thread);leg++;distance=0;
      }
      if(total&&!done){const percent=Math.min(100,Math.floor(completed/total*100));$('type-progress').style.width=percent+'%';status('小蜘蛛正在编织 · '+percent+'%');if(leg===legs.length){done=true;status('编织完成 · '+threads.length+' 根丝线');$('type-finish').disabled=true;}}
      p.clear();const ctx=p.drawingContext,scale=Math.min(p.width/W,p.height/H);
      ctx.save();ctx.translate((p.width-W*scale)/2,(p.height-H*scale)/2);ctx.scale(scale,scale);ctx.drawImage(buffer,0,0,W,H);
      const current=legs[leg];if(current?.thread)stroke(ctx,current.thread,distance/current.cost);
      if(legs.length)spider(ctx,position,p.millis()/1000);ctx.restore();
    };
    p.windowResized=()=>{const host=$('type-canvas');p.resizeCanvas(host.clientWidth,host.clientHeight);};
  });
  input.addEventListener('compositionstart',()=>{composing=true;clearTimeout(timer);});
  input.addEventListener('compositionend',()=>{composing=false;clearTimeout(timer);build();});
  input.addEventListener('input',()=>{if(composing)return;clearTimeout(timer);timer=setTimeout(build,280);});
  $('type-finish').addEventListener('click',()=>{clearTimeout(timer);if(input.value!==lastBuilt)build();finish();});
  $('type-replay').addEventListener('click',()=>{clearTimeout(timer);build();});
  window.__wovenType={get threads(){return threads;},get legs(){return legs;},get done(){return done;},get progress(){return total?completed/total:0;},build,finish};
})();
