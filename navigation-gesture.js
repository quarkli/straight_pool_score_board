export const pageOrder=['score','practice','rules','stats','history'];
export function swipePage({route='score',dx,dy,elapsed,width=360}){
 if(elapsed>700||Math.abs(dx)<Math.max(60,width*.18)||Math.abs(dx)<Math.abs(dy)*2)return null;
 const index=pageOrder.indexOf(route),next=index+(dx<0?1:-1);
 return index>=0&&next>=0&&next<pageOrder.length?pageOrder[next]:null;
}
export function installPageGestures(root=document){
 let start=null;
 const blocked=target=>target.closest('button,a,input,select,textarea,summary,dialog,.ball-row,[contenteditable="true"],.scroll-table,.chart-wrap');
 root.addEventListener('touchstart',e=>{start=null;if(e.touches.length!==1||root.querySelector('dialog[open]')||blocked(e.target))return;const t=e.touches[0];if(t.clientX<24||t.clientX>innerWidth-24)return;start={x:t.clientX,y:t.clientY,time:Date.now()};},{passive:true});
 root.addEventListener('touchmove',e=>{if(e.touches.length!==1)start=null;},{passive:true});
 root.addEventListener('touchcancel',()=>{start=null;},{passive:true});
 root.addEventListener('touchend',e=>{const from=start;start=null;if(!from||e.touches.length||root.querySelector('dialog[open]'))return;const t=e.changedTouches[0];if(!t)return;const next=swipePage({route:location.hash.slice(1)||'score',dx:t.clientX-from.x,dy:t.clientY-from.y,elapsed:Date.now()-from.time,width:innerWidth});if(next)location.hash=next;},{passive:true});
}
