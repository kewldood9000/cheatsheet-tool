import {layoutHit as hit,layoutOutside as outside} from '../geometry/rectangles.mjs'
import {layoutTypeChannels} from '../typography/points.mjs'
import {fixedGeometry,pinned,place} from './policy.mjs'
import {packMedia,packShapeJob} from './pack.mjs'

// Count an element once even when both its formula and its frame overflow.
export function overflowIds(warnings){
 return new Set(warnings.filter(([,m])=>/^(Content overflow|Formula overflow|Outside topic)/.test(m)).map(([id])=>id))
}
export function repairScaleFloor(project,e,s){
 if(e.frozenType||packMedia(e))return s.scale
 const allowed=scale=>layoutTypeChannels({o:e,s:{...s,scale},kind:'element'},project).every(ch=>ch.points>=project.style.minimum-.00001)
 if(!allowed(s.scale))return s.scale
 let lo=0.001,hi=s.scale
 if(allowed(lo))return lo
 for(let i=0;i<25;i++){const mid=(lo+hi)/2;if(allowed(mid))hi=mid;else lo=mid}
 return hi
}
export function createOverflowRepair(context){
 const {project,parent,safe,room,layoutPageObstacles,locked,layoutOf,style,measureOne,measureBatch}=context
function repairTopic(b,ids,session){
 const p=parent(b),a=safe(p),start=structuredClone(b),inner=room(b)
 const others=layoutPageObstacles(p,p.boxes.filter(t=>t!==b))
 const free=(t,items)=>!items.some(u=>hit(t,u))
 const canGrow=(h,w=b.w)=>!fixedGeometry(b)&&!locked(b)&&!outside({...b,h,w},a)&&free({...b,h,w},others)&&
   (project.mode!=='Manual'&&layoutOf(b).behavior!=='Strict'||Math.abs(w-start.w)<.001)&&
   (w===start.w||!b.elements.some(pinned)||measureOne(b,style(b),true,w-2*style(b).border).h===inner.extra-2*(style(b).padding+style(b).border))
 const measured=(e,s)=>{const r={o:e,w:e.w,s};for(const _ of measureBatch([r],session)){}return r}
 const changed=[]
 for(const e of b.elements){
 if(!ids.has(e.id)||locked(e)||fixedGeometry(e))continue
 const s=style(e),siblings=b.elements.filter(t=>t!==e)
 const floor=repairScaleFloor(project,e,s),media=packMedia(e)
 const widths=media?[e.w]:[Math.min(e.w,inner.w),inner.w-e.x,inner.w]
 for(const t of siblings)if(!media&&t.x>e.x)widths.push(t.x-e.x)
 const options=[...new Set(widths.filter(w=>w>0&&w<=inner.w))].sort((x,y)=>Math.abs(x-e.w)-Math.abs(y-e.w))
 function attempt(scale){
 const st={...s,scale}
 for(const w of options){
 const m=measured({...e,w},st)
 if(m.wide)continue
 const h=Math.max(m.h,media?e.h:Math.min(e.h,inner.h))
 const next={...e,w,h}
 if(!outside(next,inner)&&free(next,siblings))return next
 const loc=place({...next,h:media?h:m.h},inner,siblings,0)
 if(loc)return loc
 const needed=e.y+(media?h:m.h)+inner.extra
 if(e.x+w<=inner.w&&needed>b.h&&canGrow(needed)&&free({...next,h:media?h:m.h},siblings))return {...next,h:media?h:m.h}
 }
 }
 let scale=s.scale,candidate=attempt(scale)
 if(!candidate&&!media&&layoutOf(b).behavior!=='Strict'&&project.mode!=='Manual'&&canGrow(b.h)){
 let lo=0,hi=Math.floor(a.x+a.w-b.x)
 while(lo<hi){
 const mid=Math.ceil((lo+hi)/2)
 if(canGrow(b.h,b.w+mid))lo=mid;else hi=mid-1
 }
 const max=inner.w+lo-e.x
 if(max>e.w&&!measured({...e,w:max},s).wide){
 let left=Math.ceil(e.w),right=Math.floor(max)
 while(left<right){
 const mid=Math.floor((left+right)/2)
 if(measured({...e,w:mid},s).wide)left=mid+1;else right=mid
 }
 const w=Math.min(max,right+2),m=measured({...e,w},s)
 const growth=Math.max(0,e.x+w-inner.w)
 if(!m.wide&&free({...e,w,h:m.h},siblings)&&canGrow(Math.max(b.h,inner.extra+e.y+m.h),b.w+growth)){
 b.w+=growth;inner.w+=growth;candidate={...e,w,h:m.h}
 }
 }
 }
 if(!candidate&&floor<s.scale&&!media){
 let lo=floor,hi=s.scale
 candidate=attempt(lo)
 if(candidate){
 for(let j=0;j<7;j++){
 const mid=(lo+hi)/2,trial=attempt(mid)
 if(trial){candidate=trial;lo=mid}else hi=mid
 }
 scale=lo
 }
 }
 if(candidate){
 Object.assign(e,candidate)
 if(scale!==s.scale)e.style.scale=scale
 const needed=e.y+e.h+inner.extra
 if(needed>b.h){b.h=needed;inner.h=b.h-inner.extra}
 changed.push(e.id)
 }
 }
 // Try reflowing a crowded box if local repairs still leave content outside.
 if(!fixedGeometry(b)&&!b.elements.some(e=>e.locked||fixedGeometry(e))&&
 (ids.has(b.id)||b.elements.some(e=>ids.has(e.id)&&!changed.includes(e.id)))){
 // Use the same measured shape builder as Pack, but never redistribute
 // topics or change an authored media width/table percentage to repair one.
 const s=style(b),cfg=layoutOf(b),requests=[],jobs=[]
 for(const cols of cfg.inside?[cfg.inside]:b.w>=270?[1,2]:[1]){const job=packShapeJob(b,b.w,cols,s,requests);if(job)jobs.push(job)}
 for(const _ of measureBatch(requests,session)){}
 const best=jobs.map(f=>f()).filter(r=>r&&canGrow(r.h,r.w)).sort((a,b)=>a.h-b.h)[0]
 if(best)Object.assign(b,best,{x:start.x,y:start.y})
 }
}

 return repairTopic
}
