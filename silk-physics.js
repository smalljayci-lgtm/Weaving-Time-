/* A tension-only particle network. Forces propagate through shared junctions. */
(() => {
  const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  const curve=(s,t)=>mix(mix(s.a,s.c,t),mix(s.c,s.b,t),t);
  class SilkInteraction{
    constructor(threads){
      this.nodes=[];this.links=[];this.states=[];this.bindings=[];this.grabs=new Map();this.scale=1;this.accumulator=0;this.time=0;this.cooldowns=new Map();this.attachmentsDirty=false;this.nextBreak=0;
      const junctionParameters=new Map();
      for(const t of threads)if(t.hostThread&&Number.isFinite(t.hostT)){if(!junctionParameters.has(t.hostThread))junctionParameters.set(t.hostThread,[]);junctionParameters.get(t.hostThread).push(t.hostT);}
      const cells=new Map(),cell=2;
      const node=p=>{
        const gx=Math.floor(p.x/cell),gy=Math.floor(p.y/cell);let chosen=null,best=1.0;
        for(let x=gx-1;x<=gx+1;x++)for(let y=gy-1;y<=gy+1;y++)for(const n of cells.get(x+':'+y)||[]){const d=Math.hypot(n.x-p.x,n.y-p.y);if(d<best){best=d;chosen=n;}}
        if(chosen)return chosen;
        const n={x:p.x,y:p.y,ox:p.x,oy:p.y,px:p.x,py:p.y,dx:0,dy:0,vx:0,vy:0,fixed:false,degree:0};this.nodes.push(n);
        const key=gx+':'+gy;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(n);return n;
      };
      for(const original of threads){
        const state={...original,a:{...original.a},b:{...original.b},c:{...original.c},particles:[],links:[],broken:false,tension:0,x:0,y:0};
        const count=Math.max(2,Math.min(40,Math.ceil((Math.hypot(original.c.x-original.a.x,original.c.y-original.a.y)+Math.hypot(original.b.x-original.c.x,original.b.y-original.c.y))/8)));
        const parameters=[...new Set([...Array.from({length:count+1},(_,j)=>j/count),...(junctionParameters.get(original)||[])])].sort((a,b)=>a-b);
        for(const t of parameters){
          const n=node(curve(original,t));if(state.particles.at(-1)!==n)state.particles.push(n);
          if(['anchor','radial','ring'].includes(original.kind))n.mesh=true;
        }
        if(original.kind==='anchor')state.particles[0].fixed=true;
        for(let i=1;i<state.particles.length;i++){
          const a=state.particles[i-1],b=state.particles[i],rest=Math.hypot(b.x-a.x,b.y-a.y);if(rest<.05)continue;
          const link={a,b,rest,owner:state,index:i-1,active:true,strain:0};a.degree++;b.degree++;this.links.push(link);state.links.push(link);
        }
        state.na=state.particles[0];state.nb=state.particles.at(-1);this.states.push(state);
      }
      // Glyph islands are sewn to nearby mesh nodes, never pinned in space.
      // Two separated attachments let their position and orientation follow
      // the deforming web while still transmitting pull back into the mesh.
      const neighbors=new Map(this.nodes.map(n=>[n,[]]));for(const l of this.links){neighbors.get(l.a).push(l.b);neighbors.get(l.b).push(l.a);}
      const components=[],seen=new Set();for(const n of this.nodes){if(seen.has(n))continue;const component=[n];seen.add(n);for(let i=0;i<component.length;i++)for(const next of neighbors.get(component[i]))if(!seen.has(next)){seen.add(next);component.push(next);}components.push(component);}
      const mesh=components.filter(c=>c.some(n=>n.fixed)).flatMap(c=>c.filter(n=>n.mesh));
      for(const component of components){
        if(component.some(n=>n.fixed)||!mesh.length)continue;
        const first=component[0],second=component.reduce((best,n)=>Math.hypot(n.x-first.x,n.y-first.y)>Math.hypot(best.x-first.x,best.y-first.y)?n:best,first);
        const chosen=new Set();
        for(const n of first===second?[first]:[first,second]){
          let host=null,distance=Infinity;for(const m of mesh){if(chosen.has(m))continue;const d=Math.hypot(m.x-n.x,m.y-n.y);if(d<distance){distance=d;host=m;}}
          if(host){chosen.add(host);this.bindings.push({node:n,host,x:n.ox-host.ox,y:n.oy-host.oy});}
        }
      }
    }
    get broken(){return this.states.filter(s=>s.broken).length;}
    nearest(point,radius){
      let best=null,distance=radius;
      for(const s of this.states)for(const link of s.links){if(!link.active||link.a.detached||link.b.detached)continue;
        const {a,b}=link,dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy||1)));
        const p=mix(a,b,t),d=Math.hypot(p.x-point.x,p.y-point.y);
        if(d<distance){const n=t<.5?a:b;if(n.fixed)continue;best={state:s,node:n,t,point:p};distance=d;}
      }return best;
    }
    start(id,point){this.end(id);const hit=this.nearest(point,26/this.scale);if(!hit)return false;this.grabs.set(id,{state:hit.state,node:hit.node,start:{...point},point:{...point},origin:{x:hit.node.x,y:hit.node.y},target:{x:hit.node.x,y:hit.node.y}});return true;}
    move(id,point){const g=this.grabs.get(id);if(g)g.point={...point};}
    end(id){if(this.grabs.delete(id)&&this.broken)this.attachmentsDirty=true;}
    clear(){if(this.grabs.size&&this.broken)this.attachmentsDirty=true;this.grabs.clear();}
    sweep(from,to,dt,id='finger'){
      const key='wave:'+id;
      if(dt<=0||dt>.22){this.end(key);return 0;}
      let grab=this.grabs.get(key);
      if(grab&&grab.state.broken){this.end(key);this.cooldowns.set(key,this.time+.25);grab=null;}
      if(grab){grab.point={...to};grab.lastSeen=this.time;return 0;}
      const distance=Math.hypot(to.x-from.x,to.y-from.y)*this.scale;
      if(distance<2.5||this.time<(this.cooldowns.get(key)||0))return 0;
      // Sweep to find first contact, then retain an elastic sticky contact.
      // Movement alone never cuts a strand; the constraint solver decides.
      const steps=Math.min(50,Math.max(1,Math.ceil(distance/7)));
      for(let i=0;i<=steps;i++){
        const point=mix(from,to,i/steps),hit=this.nearest(point,11/this.scale);
        if(!hit)continue;
        grab={state:hit.state,node:hit.node,start:point,point:{...to},origin:{x:hit.node.x,y:hit.node.y},target:{x:hit.node.x,y:hit.node.y},adhesive:true,lastSeen:this.time};
        this.grabs.set(key,grab);break;
      }
      return 0;
    }
    updateAttachments(){
      const adjacent=new Map(this.nodes.map(n=>[n,[]]));
      for(const link of this.links)if(link.active){adjacent.get(link.a).push(link.b);adjacent.get(link.b).push(link.a);}
      for(const b of this.bindings){adjacent.get(b.node).push(b.host);adjacent.get(b.host).push(b.node);}
      const seen=new Set(),queue=[];
      for(const n of this.nodes)if(n.fixed){seen.add(n);queue.push(n);}
      for(const g of this.grabs.values())if(!seen.has(g.node)){seen.add(g.node);queue.push(g.node);}
      for(let i=0;i<queue.length;i++)for(const next of adjacent.get(queue[i]))if(!seen.has(next)){seen.add(next);queue.push(next);}
      for(const n of this.nodes){const detached=!seen.has(n);if(detached&&!n.detached)n.fadeAge=0;n.detached=detached;}
      this.attachmentsDirty=false;
    }
    cut(link,t=.5){
      if(!link.active||link.owner.broken)return;
      t=Math.max(.12,Math.min(.88,t));
      const owner=link.owner,{a,b}=link,dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)||1,ux=dx/length,uy=dy/length;
      const point=mix(a,b,t),kick=Math.min(.9/this.scale,Math.max(.16/this.scale,(length-link.rest)*.08));
      // Split the touched segment into two strands with distinct free tips.
      // Existing junctions stay attached to the rest of the web; only the new
      // tips recoil, so the break is never a disappearing whole segment.
      const tip=side=>{
        const x=point.x+side*ux*.25/this.scale,y=point.y+side*uy*.25/this.scale;
        const vx=side*ux*kick-uy*kick*.24,vy=side*uy*kick+ux*kick*.24;
        const node={x,y,ox:x,oy:y,px:x-vx,py:y-vy,dx:0,dy:0,vx:0,vy:0,fixed:false,degree:1,tip:true};this.nodes.push(node);return node;
      };
      const left=tip(-1),right=tip(1);
      const first={a,b:left,rest:Math.max(.02,link.rest*t),owner,index:link.index,active:true,strain:0};
      const second={a:right,b,rest:Math.max(.02,link.rest*(1-t)),owner,index:link.index,active:true,strain:0};
      link.active=false;owner.broken=true;owner.cutIndex=link.index;owner.cutAge=0;owner.fractureEnds=[left,right];
      const index=owner.links.indexOf(link);owner.links.splice(index,1,first,link,second);this.links.push(first,second);
      this.attachmentsDirty=true;this.nextBreak=this.time+.18;
      for(const [id,g] of this.grabs)if(g.adhesive&&Math.hypot(g.node.x-point.x,g.node.y-point.y)*this.scale<100){this.grabs.delete(id);this.cooldowns.set(id,this.time+.3);}
    }
    step(dt){
      this.time+=Math.max(0,Math.min(dt,1/30));
      for(const [id,g] of this.grabs)if(g.adhesive&&this.time-g.lastSeen>.24)this.end(id);
      if(this.attachmentsDirty)this.updateAttachments();
      this.accumulator+=Math.max(0,Math.min(dt,1/30));const h=1/120;
      while(this.accumulator>=h){this.accumulator-=h;
        for(const n of this.nodes){
          if(n.fixed){n.x=n.ox;n.y=n.oy;n.px=n.x;n.py=n.y;continue;}
          const damping=n.detached?.95:n.tip?.94:.982;
          const vx=(n.x-n.px)*damping,vy=(n.y-n.py)*damping;n.px=n.x;n.py=n.y;
          // The generated sag is the initial equilibrium shape. Adding a
          // constant gravity term here would make slack lettering sink before
          // any interaction, because no matching pretension was calibrated.
          // Preserve that equilibrium; only touch impulses and stored tension
          // introduce motion, which damping gradually dissipates.
          n.x+=vx;n.y+=vy+(n.detached?360*h*h/this.scale:0);
        }
        for(const g of this.grabs.values()){
          // Input sensitivity is separate from the material model. Only the
          // touched particle is pulled; no distance field moves unrelated silk.
          const gain=g.adhesive?1.65:2.2;
          const x=g.origin.x+(g.point.x-g.start.x)*gain,y=g.origin.y+(g.point.y-g.start.y)*gain;
          g.target.x+=(x-g.target.x)*.18;g.target.y+=(y-g.target.y)*.18;
        }
        for(let pass=0;pass<7;pass++){
          for(const link of this.links){if(!link.active)continue;
            const {a,b,rest}=link,dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)||.0001;
            // Silk can go slack; it resists extension, not compression.
            if(length<=rest)continue;
            const strain=length/rest-1;
            const stiff=link.owner.kind==='radial'||link.owner.kind==='anchor'?.75:.48;
            const wa=a.fixed?0:1/(1+a.degree*.12),wb=b.fixed?0:1/(1+b.degree*.12),sum=wa+wb;if(!sum)continue;
            const correction=(length-rest)/length*Math.min(.95,stiff+strain*.12);
            a.x+=dx*correction*wa/sum;a.y+=dy*correction*wa/sum;b.x-=dx*correction*wb/sum;b.y-=dy*correction*wb/sum;
          }
          for(const binding of this.bindings){
            const {node,host}=binding,dx=node.x-host.x-binding.x,dy=node.y-host.y-binding.y;
            const wn=node.fixed?0:1,wh=host.fixed?0:.35,sum=wn+wh;if(!sum)continue;
            node.x-=dx*.55*wn/sum;node.y-=dy*.55*wn/sum;host.x+=dx*.55*wh/sum;host.y+=dy*.55*wh/sum;
          }
          for(const g of this.grabs.values())if(!g.node.fixed){g.node.x+=(g.target.x-g.node.x)*.45;g.node.y+=(g.target.y-g.node.y)*.45;}
        }
        for(const s of this.states){
          let length=0,rest=0,worst=null,maxStrain=0;
          for(const link of s.links){if(!link.active)continue;const current=Math.hypot(link.b.x-link.a.x,link.b.y-link.a.y);length+=current;rest+=link.rest;link.strain=Math.max(0,current/link.rest-1);if(link.strain>maxStrain){maxStrain=link.strain;worst=link;}}
          const extension=Math.max(0,length/Math.max(rest,.01)-1);s.tension=Math.min(1,extension*3);
          // Break from measured extension, regardless of cursor travel. Short
          // endpoint noise cannot snap a whole strand without net extension.
          const threshold=s.kind==='radial'||s.kind==='anchor'?.52:.38;
          if(!s.broken&&worst&&this.time>=this.nextBreak&&extension>threshold&&maxStrain>.65)this.cut(worst);
        }
      }
      for(const n of this.nodes){n.dx=n.x-n.ox;n.dy=n.y-n.oy;n.vx=(n.x-n.px)/h;n.vy=(n.y-n.py)/h;if(n.detached)n.fadeAge=(n.fadeAge||0)+dt;}
      for(const s of this.states){const n=s.particles[Math.floor(s.particles.length/2)];s.x=n.dx;s.y=n.dy;if(s.broken)s.cutAge+=dt;}
    }
    draw(ctx){
      const paint=points=>{
        if(points.length<2)return;
        const detached=points.every(p=>p.detached),fade=detached?Math.max(0,1-Math.min(...points.map(p=>p.fadeAge||0))/.32):1;
        if(fade<=0)return;ctx.save();ctx.globalAlpha*=fade;ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
        for(let i=0;i<points.length-1;i++){
          const before=points[Math.max(0,i-1)],a=points[i],b=points[i+1],after=points[Math.min(points.length-1,i+2)];
          ctx.bezierCurveTo(a.x+(b.x-before.x)/6,a.y+(b.y-before.y)/6,b.x-(after.x-a.x)/6,b.y-(after.y-a.y)/6,b.x,b.y);
        }
        ctx.stroke();ctx.restore();
      };
      for(const s of this.states){
        const flash=s.broken?Math.max(0,1-s.cutAge/.16)*.24:0;
        ctx.strokeStyle=`rgba(232,220,192,${Math.min(1,s.alpha+s.tension*.22+flash)})`;ctx.lineWidth=s.weight*(1-.2*s.tension);ctx.lineCap='round';
        ctx.beginPath();let points=[];
        for(const link of s.links){
          if(!link.active){paint(points);points=[];continue;}
          if(points.at(-1)!==link.a){paint(points);points=[link.a];}
          points.push(link.b);
        }paint(points);
      }
    }
  }
  window.SilkInteraction=SilkInteraction;
})();
