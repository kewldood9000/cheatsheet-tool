import {layoutFits} from '../geometry/rectangles.mjs'
import {layoutIndex,place,problems,sum,tableChoices} from './policy.mjs'
import {layoutTypeChannels,fillCeiling} from '../typography/points.mjs'
import {packMedia,packCompare} from './pack.mjs'
import {guard} from '../shared/diagnostics.mjs'
const check=guard('layout.fill')
export function fillPages(scope,opts,project){
 const ids=new Set(scope.pages.map(p=>p.id))
 return scope.global?project.pages.slice(0,opts.target):project.pages.filter(p=>ids.has(p.id))
}
export function fillPercent(space,key){return 100*space[key]/(space.usable||1)}

export function createFillSearch(context,pack,typePlan){
 const {project,adjustment,area,find,measureBatch,measureCandidate,parent,style}=context
 const {packChoices,packContext,packDistribute,packFits,packPlace,packRank,packUnits,packValid}=pack
 const {cramObject,cramPlanMatches,cramSetShift,cramTopic}=typePlan
function fillModel(scope,opts,warnings){
 const source={...project,adjustments:project.adjustments&&{...project.adjustments}},index=layoutIndex(project)
 const eligible=new Set(scope.mutable.flatMap(o=>[o.id,...(o.elements||[]).map(e=>e.id)])),channels=[],byId=new Map(),groups=new Map()
 for(const [id,r] of index){
   if(!eligible.has(id)||r.o.frozenType)continue
   for(const ch of layoutTypeChannels(r,source)){
     if(ch.protected||!opts[ch.category])continue
     const cap=Math.max(0,Math.floor((fillCeiling(r,source,ch,opts.boost)-ch.points)*10+.0001)),topic=r.kind==='box'?id:r.parent.id
     const value={...ch,id,topic,cap,i:channels.length};channels.push(value)
     if(!byId.has(id))byId.set(id,[]);byId.get(id).push(value)
     if(!groups.has(topic))groups.set(topic,[]);groups.get(topic).push(value.i)
   }
 }
 const adjustable=scope.global&&[...index.values()].every(r=>r.kind==='page'||eligible.has(r.o.id)||r.o.frozenType)
 const c=scope.items.length?null:packContext(scope,opts,warnings)
 return {source,index,eligible,channels,byId,groups,adjustable,c,scope,opts,zero:channels.map(()=>0)}
}
// Use Cram's physical-size encoder in reverse. The document-wide offset is
// representative, with local style compensation for asymmetric improvements.
function fillShift(m,plan){
 const shift={text:0,formula:0}
 if(!m.adjustable)return shift
 for(const k of Object.keys(shift)){
   const values=m.channels.filter(ch=>ch.category===k).map(ch=>plan[ch.i]).sort((a,b)=>a-b)
   if(values.length)shift[k]=-Math.min(values[Math.floor((values.length-1)/2)],Math.max(0,Math.floor((m.opts.boost-adjustment(m.source)[k])*10+.0001)))/10
 }
 return shift
}
function fillTopic(m,b,loss,shift,spacing){
 const t=cramTopic(m,b,loss,shift,false)
 if(spacing&&b.elements.length>1)t.style.spacing=Math.max(m.index.get(b.id).s.spacing,m.source.style.spacing)
 return t
}
function fillCandidate(result){
 const bins=result.bins&&new Map(result.scope.pages.map((p,i)=>[p.id,result.bins[i]]))
 return {...project,pages:project.pages.map(p=>{
   if(bins?.has(p.id))return {...p,boxes:bins.get(p.id)}
   if(result.elements)return {...p,boxes:p.boxes.map(b=>({...b,elements:b.elements.map(e=>result.elements.get(e.id)||e)}))}
   return p
 })}
}
function fillGroupsPreserved(m,bins){
 const groupPages=list=>{
   const groups=new Map()
   list.forEach((row,i)=>row.forEach(b=>{if(b.groupId){if(!groups.has(b.groupId))groups.set(b.groupId,new Set());groups.get(b.groupId).add(i)}}))
   return groups
 }
 const before=groupPages(m.c.initial),after=groupPages(bins)
 if(![...before].every(([id,pages])=>after.get(id)?.size<=pages.size))return false
 if(m.c.regions?.active){const old=m.c.regions.pageSets(m.c.initial),next=m.c.regions.pageSets(bins);return [...old].every(([id,pages])=>next.get(id)?.size<=pages.size)}
 return true
}
// First try the user's positions. Recover internal frame slack and use the
// measured width alternatives; if neighboring frames constrain growth, reflow
// them as a complete layout rather than giving up after one failed box.
function* fillArrangement(m,choices,thorough=false){
 const c=m.c,units=packUnits(c),prefix=m.scope.global?m.opts.target:Infinity
 let best,score
 const consider=bins=>{
   if(!bins||bins.slice(prefix).some(list=>list.length)||!packValid(c,bins)||!fillGroupsPreserved(m,bins))return false
   // Unlike Pack, Fill does not reward merging occupied pages and stranding
   // an allocated page. Retain logical groups and existing page preferences.
   const rank=packRank(c,bins,units,'fill')
   if(!score||packCompare(rank,score)<0){best=bins;score=rank}
   return true
 }
 const current=c.initial.map(list=>list.slice());let fit=true
 for(const [i,list] of c.initial.entries())for(const b of list.filter(b=>c.movable.has(b)).sort((a,b)=>a.y-b.y||a.x-b.x)){
   const index=current[i].findIndex(t=>t.id===b.id),used=[...c.reserved[i],...current[i].filter(t=>t.id!==b.id)]
   const shapes=choices.get(b.id).slice().sort((a,t)=>Math.abs(a.w-b.w)-Math.abs(t.w-b.w)||a.w*a.h-t.w*t.h)
   const r=shapes.map(s=>({...s,x:b.x,y:b.y})).find(s=>packFits(c,s,i,used))
   if(!r){fit=false;break}current[i][index]=r;yield
 }
 if(fit)consider(current)
 if(best&&!thorough)return best
 // Reflow within each original page before transferring topics. This recovers
 // gaps between frames without gratuitously moving content onto another page.
 for(const [axis,heuristic,large] of [['Horizontal','balanced',false],['Vertical','area',true]]){
   const bins=c.fixed.map(list=>list.slice());let fits=true
   for(const [i,list] of c.initial.entries()){
     const used=[...c.reserved[i],...bins[i]],members=units.flatMap(unit=>unit.filter(b=>list.includes(b)&&c.movable.has(b)))
     if(large)members.sort((a,b)=>{const x=choices.get(a.id)[0],y=choices.get(b.id)[0];return y.w*y.h-x.w*x.h})
     for(const b of members){const r=packPlace(c,b,choices.get(b.id),i,used,axis,heuristic);if(!r){fits=false;break}bins[i].push(r);used.push(r);yield}
     if(!fits)break
   }
   if(fits)consider(bins)
   if(best&&!thorough)return best
 }
 for(const [axis,heuristic,order,prefer] of [
   ['Horizontal','balanced','semantic',true],['Vertical','edge','large',true],['Horizontal','area','large',false],['Vertical','balanced','semantic',false]]){
   consider(yield* packDistribute(c,choices,units,axis,heuristic,order,true,prefer,prefix));yield
   if(best&&!thorough)return best
 }
 if(c.regions?.active)for(const [axis,fraction] of [['Horizontal',.5],['Vertical',.5],['Horizontal',.33],['Horizontal',.75]]){
   consider(yield* packDistribute(c,choices,units,axis,'balanced','semantic',true,true,prefix,fraction));yield
   if(best&&!thorough)return best
 }
 return best
}
function* fillElements(m,loss,shift,session){
 const requests=[],jobs=[]
 for(const e of m.scope.mutable){
   const r=m.index.get(e.id),region=area(e),parentStyle=style(r.parent),t=cramObject(m,e,loss,shift,parentStyle,false)
   const widths=packMedia(e)?[e.w]:[e.w,region.w-e.x,region.w,e.w*.75,e.w*.5],list=[]
   for(const w of new Set(widths))if(w>=8&&w<=region.w+.001)for(const v of tableChoices(t,'pack')){
     const q={o:{...v,w},w,s:{...parentStyle,...v.style}};list.push(q);requests.push(q)
   }
   jobs.push([e,region,list])
 }
 yield* measureBatch(requests,session)
 const changes=new Map()
 for(const [e,region,list] of jobs){
   const others=parent(e).elements.filter(t=>t!==e).map(t=>changes.get(t.id)||t)
   const candidates=list.filter(r=>!r.wide).map(r=>({...r.o,h:packMedia(e)?Math.max(e.h,r.h):r.h})).sort((a,b)=>Math.abs(a.w-e.w)-Math.abs(b.w-e.w)||a.w*a.h-b.w*b.h)
   let next=candidates.find(r=>layoutFits(r,region,others,m.opts.gap))
   if(!next)for(const r of candidates){next=place(r,region,others,m.opts.gap);if(next&&layoutFits(next,region,others,m.opts.gap))break;next=null}
   if(!next)return
   changes.set(e.id,next);yield
 }
 return changes
}

function* optimizeFill(scope,opts,warnings,session){
 const {global,pages,items,mutable}=scope,invalid=problems(scope,warnings)
 check(!global||Number.isInteger(opts.target)&&opts.target>=1&&opts.target<=pages.length,'INVALID_INPUT','Choose an allocation within the existing document.')
 check(!global||!pages.slice(opts.target).some(p=>p.boxes.length||p.ink?.length),'LAYOUT_CONSTRAINT','Content is outside the allocation. Run Auto-Cram first.')
 check(opts.text||opts.formula,'INVALID_INPUT','Choose text or formulas to expand.')
 const initial=measureCandidate(project,fillPages(scope,opts,project)),goal=scope.container?opts.goal:Infinity
 const coverage=s=>fillPercent(s,'content'),start=coverage(initial),percent=n=>n.toFixed(1)+'%'
 const goalHit=r=>r&&coverage(r.space)>=goal-.005
 if(start>=goal&&!invalid.length)return 'The printed-content utilization target is already reached ('+percent(start)+').'
 if(!mutable.length)return 'No safe expansion found: all selected content is locked or manually positioned.'
 const m=fillModel(scope,opts,warnings),zero=m.zero,cap=m.channels.map(c=>c.cap),max=Math.max(0,...cap)
 let best,blocked=new Set()
 const memo=new Map(),gain=plan=>sum(plan),sourceIds=m.index
 // Prefer a goal-reaching candidate over one that misses it. Once the goal
 // is reached, stop at the smallest useful growth; otherwise maximize actual
 // printed point growth, then measured coverage, not frame area.
 const rank=r=>[goalHit(r)?0:1,goalHit(r)?gain(r.plan):-gain(r.plan),...(m.c?.regions?.active&&r.bins?[m.c.regions.score(r.bins).cost]:[]),-coverage(r.space),-r.spacingGain]
 function* trial(plan,spacing=false,thorough=false){
   const key=spacing+'|'+plan.join(',');if(memo.has(key)&&!thorough)return memo.get(key)
   const loss=plan.map(v=>-v),shift=fillShift(m,plan);cramSetShift(m,shift)
   let result
   if(items.length){const elements=yield* fillElements(m,loss,shift,session);if(elements)result={elements}}
   else{
     const changed=new Set(m.channels.filter(ch=>plan[ch.i]).map(ch=>ch.topic)),choices=yield* packChoices(m.c,session,b=>fillTopic(m,b,loss,shift,spacing),b=>!shift.text&&!shift.formula&&!changed.has(b.id)&&(!spacing||b.elements.length<2||m.index.get(b.id).s.spacing>=m.source.style.spacing))
     blocked=new Set([...choices].filter(([,list])=>!list.length).map(([id])=>id))
     if(!blocked.size){const bins=yield* fillArrangement(m,choices,thorough);if(bins)result={bins}}
   }
   if(result&&!cramPlanMatches(m,result,loss))result=null
   if(result){
     Object.assign(result,{scope,plan,shift,spacing,spacingGain:0})
     if(result.bins)for(const b of result.bins.flat())if(m.eligible.has(b.id))result.spacingGain+=Math.max(0,(b.style.spacing??sourceIds.get(b.id).s.spacing)-sourceIds.get(b.id).s.spacing)
     const candidate=fillCandidate(result)
     result.space=measureCandidate(candidate,fillPages(m.scope,m.opts,candidate))
     if((gain(plan)||result.spacingGain)&&(!best||packCompare(rank(result),rank(best))<0))best=result
   }
   memo.set(key,result||null);yield;return result
 }
 const current=()=>best?.plan||zero
 function* grow(indices,base=current(),refine=true){
   const room=Math.max(0,...indices.map(i=>cap[i]-base[i]));if(!room||goalHit(best))return
   const make=n=>{const plan=base.slice();for(const i of indices)plan[i]=Math.min(cap[i],base[i]+n);return plan}
   let lo=0,hi=room,result=yield* trial(make(room)),firstBlocked=new Set(blocked)
   if(result&&!goalHit(result))return
   if(!refine)return
   // A full-size candidate may fail because of one wide equation. That is not
   // a ceiling for its neighbors: remember the pressure topics for a later pass.
   while(hi-lo>1){
     const mid=Math.floor((hi+lo)/2),r=yield* trial(make(mid))
     if(r&&!goalHit(r))lo=mid;else hi=mid
   }
   if(hi!==room)yield* trial(make(hi))
   if(firstBlocked.size)blocked=firstBlocked
 }
 const allIndices=m.channels.map(ch=>ch.i)
 if(max){
   yield* grow(allIndices,zero)
   if(!goalHit(best)&&blocked.size){const pressure=new Set(blocked);yield* grow(allIndices.filter(i=>!pressure.has(m.channels[i].topic)))}
   if(!goalHit(best))for(const category of ['text','formula'])yield* grow(allIndices.filter(i=>m.channels[i].category===category))
   // Coarse-to-fine topic batches recover unequal capacity without an
   // unbounded element-by-element exhaustive search on large sheets.
   const remaining=()=>[...m.groups.values()].map(list=>list.filter(i=>cap[i]>current()[i])).filter(list=>list.length)
   let queue=remaining(),budget=12
   if(queue.length){const middle=Math.ceil(queue.length/2);queue=[queue.slice(0,middle),queue.slice(middle)].filter(g=>g.length)}
   while(queue.length&&budget--&&!goalHit(best)){
     const group=queue.shift(),ids=group.flat().filter(i=>cap[i]>current()[i]);if(!ids.length)continue
     const base=current(),next=base.slice();for(const i of ids)next[i]=cap[i]
     const success=yield* trial(next)
     if(success)continue
     if(group.length>1){const mid=Math.ceil(group.length/2);queue.push(group.slice(0,mid),group.slice(mid))}
     else if(ids.length>1){const mid=Math.ceil(ids.length/2);queue.push([[...ids.slice(0,mid)]],[[...ids.slice(mid)]])}
     else {const i=ids[0],mid=Math.floor((cap[i]+base[i])/2);if(mid>base[i]){const partial=base.slice();partial[i]=mid;yield* trial(partial)}}
   }
 }
 if(opts.spacing&&!items.length&&!goalHit(best)){
   // Restore comfortable spacing only after seeking readable font growth.
   // Do not trade away an already achieved point increase to make frames larger.
   const before=best;const spaced=yield* trial(current(),true)
   if(spaced?.spacingGain&&(!before||gain(spaced.plan)===gain(before.plan)&&coverage(spaced.space)>=coverage(before.space)-.05))best=spaced
 }
 if(!best){
   cramSetShift(m,{text:0,formula:0})
   check(!invalid.length,'LAYOUT_CONSTRAINT','Resolve existing overflow or collisions before expanding. No changes applied.')
   return (max?'No safe expansion found within these bounds.':'The selected size limit is already reached.')+' Printed content covers '+percent(start)+'; blank frames do not count.'
 }
 // Compare bounded coherent rearrangements at the winning growth plan, not
 // merely the first feasible geometry from the font-growth probes.
 if(m.c?.regions?.active)yield* trial(best.plan,best.spacing,true)
 // Materialize only the winning plan and geometry; never leave offsets from
 // a failed trial in the draft. Page allocation and native content stay intact.
 cramSetShift(m,best.shift)
 if(best.bins)best.bins.forEach((list,i)=>pages[i].boxes=list)
 if(best.elements)for(const [id,value] of best.elements)Object.assign(find(id),value)
 const summary=k=>{const list=m.channels.filter(ch=>ch.category===k).map(ch=>best.plan[ch.i]/10),hi=Math.max(0,...list),lo=Math.min(...list);return !hi?'unchanged':(lo===hi?'+'+hi.toFixed(1):'+'+lo.toFixed(1)+' to +'+hi.toFixed(1))+' pt'}
 const mixed=m.channels.some(ch=>Math.abs(best.plan[ch.i]/10+best.shift[ch.category])>.001)
 const modifiers=global?(best.shift.text||best.shift.formula?mixed?'Document modifiers updated; local overrides preserve individual limits.':'Document modifiers updated.':'Document modifiers unchanged; local sizes only.'):'Only selected sizes changed.'
 return 'Text '+summary('text')+'; math '+summary('formula')+'. '+(best.spacingGain?'Restored element spacing. ':'')+
   'Printed coverage '+percent(start)+' to '+percent(coverage(best.space))+'; '+percent(fillPercent(best.space,'free'))+' outside frames remains free. '+
   (goalHit(best)?'Utilization target reached. ':best.plan.every((v,i)=>v>=cap[i])?'Selected growth limits reached. ':'Further growth may be constrained by geometry or the bounded search. ')+modifiers
}

 return optimizeFill
}
