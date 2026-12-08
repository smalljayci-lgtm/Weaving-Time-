/* Soft, independently breathing fireflies. No animation frame loop needed. */
(()=>{
 const layers=document.querySelectorAll('.launch-fireflies');if(!layers.length)return;
 let seed=1907;const random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
 for(const layer of layers){
 const fragment=document.createDocumentFragment();
 for(let i=0;i<48;i++){
  const mote=document.createElement('i'),light=document.createElement('span');
  let x=random()*100,y=8+random()*84;
  if(x>30&&x<70&&y>22&&y<78&&random()<.8)x=x<50?8+random()*20:72+random()*20;
  const big=i%9===0,size=big?18+random()*12:5+random()*7;
  mote.style.cssText=`left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;--glow-size:${size.toFixed(1)}px;--glow-color:${i%3===0?'239,222,164':'204,235,185'};--glow-drift-x:${(-18+random()*36).toFixed(1)}px;--glow-drift-y:${(-18-random()*40).toFixed(1)}px;--glow-float:${(12+random()*16).toFixed(2)}s;--glow-blink:${(3.2+random()*5.5).toFixed(2)}s;--glow-delay:${(-random()*30).toFixed(2)}s;`;
  if(big)mote.className='glow-large';mote.append(light);fragment.append(mote);
 }
 layer.append(fragment);
 const visibility=()=>layer.classList.toggle('glow-paused',document.hidden);
 document.addEventListener('visibilitychange',visibility);visibility();
 }
})();
