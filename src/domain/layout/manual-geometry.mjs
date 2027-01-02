import {parent,safe,style,siblings} from '../document/queries.mjs'
import {hierarchyIndex} from '../document/hierarchy.mjs'
import {guard} from '../shared/diagnostics.mjs'
const check=guard('layout.branch-transform')

// Measured manual geometry policy; all coordinates are document pixels.
// The geometry port supplies the same engine and measurement facts as automatic layout.
export function createManualGeometry(geometry){
// Page-local branch envelopes share a translation and scale. The existing
// smart resize policy measures each box; no nonmember may be displaced.
function transformBranch(project,id,{dx=0,dy=0,sx=1,sy=1}){
 const index=hierarchyIndex(project),topics=index.topics(id)
 check(index.records.get(id)?.kind==='group'&&topics.length,'INVALID_SELECTION','Select a nonempty academic branch.')
 check([dx,dy,sx,sy].every(Number.isFinite)&&sx>0&&sy>0,'INVALID_INPUT','Enter finite positive resize percentages and valid offsets.')
 const resize=sx!==1||sy!==1
 const members=new Set(topics.map(r=>r.object.id))
 for(const {object:b} of topics){
  check(!index.effectiveLock(b.id)&&!b.manual&&!b.positionLock&&(!resize||!b.sizeLock)&&!b.elements.some(e=>e.locked||e.manual||e.positionLock||resize&&e.sizeLock),'LOCKED_TARGET','Unlock all protected branch contents before transforming the branch.',{targetIds:[b.id]})
 }
 for(const p of project.pages){
  const boxes=p.boxes.filter(b=>members.has(b.id));if(!boxes.length)continue
  const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y)),bounds=safe(project,p)
  const before=new Map(boxes.map(b=>[b.id,structuredClone(b)]))
  const obstacles=geometry.layoutPageObstacles(p,p.boxes.filter(b=>!members.has(b.id)),project)
  for(const b of boxes){
   const old=before.get(b.id),target={...old,x:x+(old.x-x)*sx+dx,y:y+(old.y-y)*sy+dy,w:old.w*sx,h:old.h*sy}
   check(!geometry.outside(target,bounds),'LAYOUT_CONSTRAINT','The requested branch transform exceeds the page bounds.',{targetIds:[b.id]})
   if(resize)constrainTopic(b,{...old,x:target.x,y:target.y},target.w,target.h,project)
   else Object.assign(b,{x:target.x,y:target.y})
   check(['x','y','w','h'].every(k=>Math.abs(b[k]-target[k])<=.05),'LAYOUT_CONSTRAINT','A branch box cannot fit at its requested size. Try a smaller change.',{targetIds:[b.id]})
  }
  for(const b of boxes){
   check(!obstacles.some(t=>geometry.hit(b,t)&&!(b.overlap&&t.overlap&&geometry.hit(before.get(b.id),t)))&&!boxes.some(t=>t!==b&&geometry.hit(b,t)&&!(b.overlap&&t.overlap&&geometry.hit(before.get(b.id),before.get(t.id)))),'LAYOUT_CONSTRAINT','The branch transform would create a collision. Other content stays unchanged.',{targetIds:[b.id]})
  }
 }
}
function constrainTopic(b,start,w,h,project){

 const a=safe(project,parent(project,b)),maxW=a.x+a.w-start.x,maxH=a.y+a.h-start.y
 const initial=structuredClone(start),s=style(project,b)
 function trial(width,compress){
 Object.assign(b,structuredClone(initial))
 b.w=width;b.h=Math.min(h,maxH)
 if(compress)b.style.spacing=0
 if(geometry.room(b,project).w<4)return false
 if(b.resize==='Scale'&&!compress&&!b.elements.some(geometry.fixedGeometry)){
 const from=geometry.room(initial,project),to=geometry.room(b,project),factor=Math.min(to.w/from.w,to.h/from.h)
 if(factor<=0)return false
 for(const e of b.elements)if(!e.locked){
 const size=(e.data.type==='formula'?style(project,e).formula:style(project,e).body)
 if(factor*style(project,e).scale*size<s.minimum)return false
 e.x*=factor;e.y*=factor;e.w*=factor;e.style.scale=style(project,e).scale*factor;e.h=geometry.measure(e,style(project,e),project).h
 }
 }
 let r=geometry.room(b,project)
 if(compress||['Reflow','Repack'].includes(b.resize)||b.elements.some(e=>geometry.outside(e,r))){
 try{geometry.fit(b,b.resize==='Reflow'&&!compress?'reflow':'pack',false,undefined,undefined,project)}catch{return false}
 }
 b.x=start.x;b.y=start.y
 r=geometry.room(b,project)
 const minH=r.extra+Math.max(3,...b.elements.map(e=>e.y+e.h))
 if(minH>Math.min(maxH,Math.max(start.h,h))+.01)return false
 b.h=Math.min(maxH,Math.max(minH,h))
 r=geometry.room(b,project)
 return b.elements.every((e,i)=>{
 const m=geometry.measure(e,style(project,e),project)
 if(e.data.type==='table'&&e.w<Math.min(start.elements[i].w,24*Math.max(1,e.data.headers.length,e.data.rows[0]?.length||0)))return false
 return !geometry.outside(e,r)&&!m.wide&&m.h<=e.h+1&&!b.elements.slice(0,i).some(t=>!t.overlap&&!e.overlap&&geometry.hit(t,e))
 })
 }
 function attempt(width){
 const ok=trial(width,false)
 if(ok&&b.h<=h+.01)return true
 const normal=ok?structuredClone(b):null
 if(trial(width,true)&&(!normal||b.h<normal.h-.01))return true
 if(normal)Object.assign(b,normal)
 return !!normal
 }
 w=Math.max(2*(s.padding+s.border)+5,Math.min(maxW,w))
 h=Math.max(1,Math.min(h,maxH))
 if(w<=maxW&&attempt(w))return
 let low=w,high=Math.min(start.w,maxW),best=initial
 if(high>=low&&attempt(high))best=structuredClone(b)
 for(let i=0;i<10&&high-low>1;i++){
 const mid=(high+low)/2
 if(attempt(mid)){best=structuredClone(b);high=mid}else low=mid
 }
 Object.assign(b,best)
}
function pushPlan(page,anchors,project){

 const bounds=safe(project,page),active=new Set(anchors.map(b=>b.id))
 const neighbors=page.boxes.filter(b=>!active.has(b.id)&&!b.overlap)
 const immovable=geometry.layoutPageObstacles(page,neighbors.filter(b=>b.locked||b.positionLock||b.manual),project)
 const mobile=neighbors.filter(b=>!immovable.includes(b))
 const fixed=anchors.filter(b=>!b.overlap)
 if(fixed.some(b=>geometry.outside(b,bounds)||immovable.some(t=>geometry.hit(t,b))))return null
 let budget=180
 function solve(front,placed,remaining,plan){
 if(--budget<0)return null
 const b=remaining.find(o=>front.some(a=>geometry.hit(o,a)))
 if(!b)return plan
 if(plan.size>90)return null
 const rest=remaining.filter(t=>t!==b)
 const options=[]
 for(const a of front.filter(t=>geometry.hit(t,b))){
 for(const [k,size] of [['x','w'],['y','h']]){
 for(const edge of [a[k]+a[size],a[k]-b[size]]){
 const next={...b,[k]:edge}
 if(geometry.outside(next,bounds)||placed.some(t=>geometry.hit(t,next)))continue
 options.push({next,distance:Math.abs(edge-b[k])})
 }
 }
 }
 function attempt(next){
 const updated=new Map(plan);updated.set(b,{x:next.x,y:next.y})
 return solve([...front,next],[...placed,next],rest,updated)
 }
 for(const {next} of options.sort((a,b)=>a.distance-b.distance)){
 const answer=attempt(next)
 if(answer)return answer
 if(budget<0)return null
 }
 // A blocked chain can also use a nearby vacant region, including the vacated slot.
 const occupied=[...placed,...rest]
 const xs=new Set([bounds.x,b.x]),ys=new Set([bounds.y,b.y])
 for(const t of occupied){xs.add(t.x+t.w);xs.add(t.x-b.w);ys.add(t.y+t.h);ys.add(t.y-b.h)}
 const nearest=(s,v)=>[...s].sort((a,b)=>Math.abs(a-v)-Math.abs(b-v)).slice(0,24)
 let best,dist=1/0
 for(const x of nearest(xs,b.x))for(const y of nearest(ys,b.y)){
 const d=Math.hypot(x-b.x,y-b.y)
 if(d>=dist)continue
 const r={...b,x,y}
 if(!geometry.outside(r,bounds)&&!occupied.some(t=>geometry.hit(t,r))){best=r;dist=d}
 }
 return best?attempt(best):null
 }
 return solve(fixed,[...fixed,...immovable],mobile,new Map())
}
function applyPush(plan){
 for(const [box,xy] of plan)Object.assign(box,xy)
}
function remeasure(o,project){

 const b=parent(project,o),s=style(project,b),before=o.h
 o.h=geometry.measure(o,style(project,o),project).h
 if(o.h<=before)return
 const moved=[o]
 for(let next of b.elements.filter(e=>e!==o&&!e.locked&&e.y>=o.y+before-.5).sort((a,b)=>a.y-b.y)){
 let y=next.y
 for(let prev of moved)if(prev.x<next.x+next.w&&next.x<prev.x+prev.w)y=Math.max(y,prev.y+prev.h+s.spacing)
 if(y>next.y){next.y=y;moved.push(next)}
 }
 const inner=geometry.room(b,project),needed=inner.extra+Math.max(...b.elements.map(e=>e.y+e.h))
 const p=parent(project,b),r=safe(project,p)
 if(needed>b.h&&b.y+needed<=r.y+r.h&&!geometry.layoutPageObstacles(p,p.boxes.filter(t=>t!==b),project).some(t=>geometry.hit({...b,h:needed},t)))b.h=needed
}
function alignGuide(o,k,v,project,{ids=[],zoom=1}={}){

 const size=k==='x'?'w':'h'
 const edge=geometry.area(o,project);for(const line of [edge[k],edge[k]+edge[size]-o[size]])if(Math.abs(v-line)<4/zoom)return {v:line,line}
 for(let t of siblings(project,o))if(!ids.includes(t.id))for(let f of [0,.5,1])for(let g of [0,1,.5]){
 let line=t[k]+f*t[size],x=line-g*o[size]
 if(Math.abs(v-x)<4/zoom)return {v:x,line}
 }}
function shapeImage(o,w,h,mode,project,natural){
 if(!o.originalSize){o.originalSize=[natural.w,natural.h]}
 o.w=w;o.data.ratio=w/h;o.imageMode=mode;o.data.crop=mode==='Crop'
 o.h=geometry.measure(o,style(project,o),project).h
}
function dragImage(o,start,dx,dy,project,dir,natural){
 const a=geometry.area(o,project),west=dir.includes('w'),north=dir.includes('n')
 const startH=start.w/start.data.ratio,extra=Math.max(0,start.h-startH)
 const maxW=west?start.x+start.w:a.w-start.x,maxH=Math.max(1,(north?start.y+start.h:a.h-start.y)-extra)
 let w=Math.min(maxW,Math.max(1,start.w+(west?-dx:dir.includes('e')?dx:0)))
 let h=Math.min(maxH,Math.max(1,startH+(north?-dy:dir.includes('s')?dy:0)))
 const ratio=natural.ratio
 if(dir.length===2){
 w=Math.min(maxW,maxH*ratio,Math.abs(dx)>=Math.abs(dy)?w:h*ratio);h=w/ratio
 }else if(start.aspectLocked){
 w=Math.min(maxW,maxH*ratio,dir==='w'||dir==='e'?w:h*ratio);h=w/ratio
 }
 h=Math.max(w/30,Math.min(w/.1,h))
 shapeImage(o,w,h,dir.length===2||start.aspectLocked?'Contain':'Stretch',project,natural)
 if(west)o.x=start.x+start.w-o.w
 if(north)o.y=Math.max(0,start.y+start.h-o.h)
}
function planMove(state,{snap,grid,zoom,ids,alt}){
 const project=state.draft
 const [b,start]=state.items[0],page=state.target
 if(!page)return {plan:null,best:null}
 const a=safe(project,page),dest={...state.location}
 for(const [key,size] of [['x','w'],['y','h']]){
 if(snap&&!alt){
 if(grid)dest[key]=Math.round(dest[key]/8)*8
 if(page===parent(project,b))dest[key]=alignGuide(b,key,dest[key],project,{ids,zoom})?.v??dest[key]
 }
 dest[key]=Math.max(a[key],Math.min(a[key]+a[size]-b[size],dest[key]))
 }
 const plan=pushPlan(page,[dest],project)
 if(plan)state.validMove={page,dest,plan}
 else if(page===parent(project,b)){
 const from=state.validMove?.page===page?state.validMove.dest:start
 let lo=0,hi=1
 for(let i=0;i<10;i++){
 const mid=(lo+hi)/2,trial={...dest,x:from.x+(dest.x-from.x)*mid,y:from.y+(dest.y-from.y)*mid}
 const partial=pushPlan(page,[trial],project)
 if(partial){lo=mid;state.validMove={page,dest:trial,plan:partial}}else hi=mid
 }
 }
 const best=state.validMove?.page===page?state.validMove:null
 return {plan,best}
}
function resizeWithPush(state,dx,dy){
 const project=state.draft
 const [b,start]=state.items[0],page=parent(project,b)
 const trySize=f=>{
 constrainTopic(b,start,start.w+dx*f,start.h+dy*f,project)
 const plan=pushPlan(page,[b],project)
 if(!plan)return false
 state.validSize={box:structuredClone(b),plan};return true
 }
 if(!trySize(1)){
 let lo=0,hi=1
 for(let i=0;i<8;i++){
 const mid=(lo+hi)/2
 if(trySize(mid))lo=mid;else hi=mid
 }
 }
 Object.assign(b,state.validSize?.box||structuredClone(start))
 return state.validSize?.plan
}

function columnWidths(px,index,delta,zoom){
 const total=px.reduce((a,b)=>a+b,0),both=px[index]+px[index+1],min=Math.min(both/3,12*zoom)
 const first=Math.max(min,Math.min(both-min,px[index]+delta)),widths=px.slice()
 widths.splice(index,2,first,both-first)
 return widths.map(n=>100*n/total)
}
function moveItems(state,dx,dy,{snap,grid,zoom,ids,alt}){
 const project=state.draft,items=state.items,guides=[]
 if(items.length>1&&!state.handle){
  for(const [o,old] of items){
   const a=geometry.area(o,project)
   dx=Math.max(a.x-old.x,Math.min(dx,a.x+a.w-old.x-old.w))
   dy=Math.max(a.y-old.y,Math.min(dy,a.y+a.h-old.y-old.h))
  }
 }
 for(const [o,old] of items){
  if(state.edge){dragImage(o,old,dx,dy,project,state.edge,state.natural);continue}
  for(const [k,d] of [['x',dx],['y',dy]]){
   const key=state.handle?(k==='x'?'w':'h'):k
   let v=old[key]+d
   if(grid&&snap&&items.length===1)v=Math.round(v/8)*8
   if(snap&&items.length===1&&!state.handle&&!alt){
    const other=alignGuide(o,k,v,project,{ids,zoom})
    if(other){v=other.v;guides.push({id:o.id,key:k,line:other.line})}
   }
   o[key]=v
  }
  geometry.clamp(o,project)
 }
 if(items.length>1&&items[0][0].elements){
  const group=items.map(([o])=>o),plan=pushPlan(parent(project,group[0]),group,project)
  if(plan)state.groupMove={positions:group.map(({x,y})=>({x,y})),plan}
  else group.forEach((b,i)=>{const {x,y}=state.groupMove?.positions[i]||items[i][1];Object.assign(b,{x,y})})
 }
 return {guides,plan:state.groupMove?.plan}
}
return Object.freeze({constrainTopic,transformBranch,pushPlan,applyPush,remeasure,alignGuide,shapeImage,dragImage,planMove,resizeWithPush,columnWidths,moveItems})
}
