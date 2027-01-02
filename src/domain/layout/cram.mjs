import {layoutHit as hit,layoutFits} from '../geometry/rectangles.mjs'
import {layoutIndex,anchored,problems,sum,tableChoices} from './policy.mjs'
import {layoutTypeChannels} from '../typography/points.mjs'
import {packMedia,packCompare} from './pack.mjs'
import {guard,failure} from '../shared/diagnostics.mjs'
const check=guard('layout.cram')
const cramLoss=plan=>[sum(plan),Math.max(0,...plan),plan.filter(Boolean).length]


export function createCramSearch(context,pack,typePlan){
 const {project,adjustment,area,find,measureBatch,parent,siblings,style}=context
 const {packChoices,packContext,packDistribute,packFits,packInPlace,packRank,packUnits,packValid}=pack
 const {cramObject,cramSetShift,cramTopic,cramPlanMatches}=typePlan
function cramModel(scope,opts,warnings){
 const source={...project,adjustments:project.adjustments&&{...project.adjustments}},index=layoutIndex(project)
 const eligible=new Set(scope.mutable.flatMap(o=>[o.id,...(o.elements||[]).map(e=>e.id)]))
 const channels=[],byId=new Map(),groups=new Map()
 for(const [id,r] of index){
   if(r.kind==='page'||!scope.idsInScope.has(id))continue
   const list=layoutTypeChannels(r,source)
   for(const ch of list){
     check(ch.points>=opts.minimum-.001,'TYPE_MINIMUM','Existing '+ch.category+' type is below the chosen '+opts.minimum+' pt minimum. Raise that size or choose a lower minimum before Cram. No changes applied.',{targetIds:[id],constraint:'minimum-points'})
     if(ch.protected||!eligible.has(id)||r.o.frozenType||!opts[ch.category])continue
     const scale=r.kind==='element'?r.s.scale:1,offset=adjustment(source)[ch.category]
     const bonus=r.kind==='box'&&r.o.foundation&&ch.key==='heading'?1.5:0
     // Keep the stored baseline positive as well as the rendered point floor.
     const floor=Math.max(opts.minimum,offset+.1*scale+bonus)
     const cap=Math.max(0,Math.floor((ch.points-floor)*10+.0001))
     const i=channels.length,topic=r.kind==='box'?id:r.parent.id
     channels.push({...ch,id,topic,cap,i})
     if(!byId.has(id))byId.set(id,[]);byId.get(id).push(channels.at(-1))
     if(!groups.has(topic))groups.set(topic,[]);groups.get(topic).push(i)
   }
 }
 const adjustable=scope.global&&[...index.values()].every(r=>r.kind==='page'||eligible.has(r.o.id)||r.o.frozenType)
 const c=scope.items.length?null:packContext(scope,opts,warnings);if(c)c.localBounds=!scope.container&&!opts.group
 return {scope,opts,source,index,eligible,channels,byId,groups,adjustable,c,zero:channels.map(()=>0),
   blocked:new Set(problems(scope,warnings).map(([id])=>id))}
}

function cramShift(m,plan){
 // A common document offset remains visible in the toolbar. With mixed
 // reductions the median is the document-level modifier; local style offsets
 // represent exceptions exactly. Unfrozen protected content prohibits a global
 // shift because its inherited typography must not change.
 const shift={text:0,formula:0}
 if(!m.adjustable)return shift
 const baseline=adjustment(m.source)
 for(const category of Object.keys(shift)){
   const values=m.channels.filter(c=>c.category===category).map(c=>plan[c.i]).sort((a,b)=>a-b)
   const nominal=category==='formula'?m.source.style.formula:Math.min(m.source.style.body,m.source.style.heading)
   if(values.length)shift[category]=Math.min(values[Math.floor((values.length-1)/2)],Math.max(0,Math.floor((nominal+baseline[category]-.1)*10+.0001)))/10
 }
 return shift
}
function* cramElements(m,plan,shift,compact,session){
 const requests=[],jobs=[]
 for(const e of m.scope.mutable){
   const r=m.index.get(e.id),region=area(e),parentStyle=style(r.parent)
   const t=cramObject(m,e,plan,shift,parentStyle,compact)
   const limit=Math.min(e.w,region.w-e.x),widths=packMedia(e)?[e.w]:[limit,Math.min(e.w,limit),limit*.75,limit*.5]
   const list=[]
   for(const w of new Set(widths))if(w>=8&&w<=limit+.001)for(const v of tableChoices(t,'pack')){
     const q={o:{...v,w},w,s:{...parentStyle,...v.style}};list.push(q);requests.push(q)
   }
   jobs.push([e,region,list])
 }
 yield* measureBatch(requests,session)
 const changes=new Map()
 for(const [e,region,list] of jobs){
   const other=parent(e).elements.filter(t=>t!==e).map(t=>changes.get(t.id)||t)
   const possible=list.filter(r=>!r.wide).map(r=>({...r.o,h:packMedia(e)?Math.max(e.h,r.h):r.h}))
     .filter(r=>r.h<=e.h+.001&&layoutFits(r,region,other,m.opts.gap))
     .sort((a,b)=>a.w*a.h-b.w*b.h)
   if(!possible.length)return
   changes.set(e.id,possible[0]);yield
 }
 return changes
}

function cramLocalBins(m,choices){
 const c=m.c,bins=c.initial.map(list=>list.slice())
 for(const [i,list] of c.initial.entries())for(const b of list.filter(b=>c.movable.has(b))){
   const used=[...c.reserved[i],...bins[i].filter(t=>t.id!==b.id)],index=bins[i].findIndex(t=>t.id===b.id)
   const r=choices.get(b.id).map(s=>({...s,x:b.x,y:b.y})).find(s=>s.w<=b.w+.001&&s.h<=b.h+.001&&packFits(c,s,i,used))
   if(!r)return
   bins[i][index]=r
 }
 return packValid(c,bins)?bins:null
}

function* cramArrangement(m,choices,thorough,reduced){
 const c=m.c,units=packUnits(c),prefix=m.scope.global?m.opts.target:Infinity
 if(c.localBounds)return cramLocalBins(m,choices)
 let best,score
 function consider(bins){
   if(!bins||m.scope.global&&bins.slice(prefix).some(list=>list.length)||!packValid(c,bins))return
   const next=packRank(c,bins,units)
   if(!score||packCompare(next,score)<0){best=bins;score=next}
 }
 if(!reduced)consider(yield* packInPlace(c,choices,'Horizontal'))
 if(best&&!thorough)return best
 const passes=[['Horizontal','balanced','semantic',true,true],['Vertical','edge','large',true,false],
   ['Horizontal','edge','large',true,false],['Vertical','balanced','semantic',true,true],
   ['Horizontal','area','semantic',false,false],['Vertical','area','large',false,false]]
 for(const [axis,heuristic,order,grouped,prefer] of passes){
   consider(yield* packDistribute(c,choices,units,axis,heuristic,order,grouped,prefer,prefix));yield
   if(best&&!thorough)return best
 }
 if(c.regions?.active)for(const [axis,fraction] of [['Horizontal',.5],['Vertical',.5],['Horizontal',.33],['Horizontal',.75]]){
   consider(yield* packDistribute(c,choices,units,axis,'balanced','semantic',true,true,prefix,fraction));yield
   if(best&&!thorough)return best
 }
 return best
}

function* optimizeCram(scope,opts,warnings,session){
 const {global,pages,mutable,topics,items}=scope,target=global?opts.target:pages.length
 const overflow=global?pages.slice(target):[],invalid=problems(scope,warnings)
 check(!overflow.some(p=>p.locked||p.ink?.length||p.boxes.some(anchored)),'LOCKED_TARGET','Locked content or drawings are outside the requested pages. Keep those pages or move the content first. No changes applied.')
 check(!global||Number.isInteger(target)&&target>=1&&target<=pages.length,'INVALID_INPUT','Choose a whole page count within the existing document.',{constraint:'page-allocation'})
 // The saved draft and its original records stay intact during trials. Only
 // the temporary typography offsets and page-number allocation are varied.
 if(global)project.targetPages=target
 const m=cramModel(scope,opts,warnings),zero=m.zero
 const fixed=global?pages.flatMap(p=>p.boxes.filter(b=>!mutable.includes(b))):topics.filter(b=>!mutable.includes(b))
 const fixedIds=new Set(fixed.flatMap(b=>[b.id,...b.elements.map(e=>e.id)]))
 check(!invalid.some(([id,msg])=>fixedIds.has(id)&&!(msg==='Overlap'&&fixed.some(b=>b.id===id&&mutable.some(t=>t.elements&&parent(t)===parent(b)&&hit(b,t))))),'LOCKED_TARGET','Locked or manually positioned content has an existing layout issue. Resolve it before Cram. No changes applied.')
 // Scoped elements can overlap an unselected sibling, even if validation
 // attached the warning only to that sibling rather than the selection.
 const collision=scope.roots.some(t=>!t.boxes&&siblings(t).some(u=>u!==t&&hit(t,u)))
 const already=!invalid.length&&!collision&&!overflow.some(p=>p.boxes.length)&&!opts.gap
 function commit(result){
   cramSetShift(m,result?.shift||{text:0,formula:0})
   if(result?.bins)result.bins.forEach((list,i)=>pages[i].boxes=list)
   if(result?.elements)for(const [id,value] of result.elements)Object.assign(find(id),value)
   if(global){project.pages.length=target;delete project.targetPages}
 }
 if(already){commit();return 'Already fits the requested bounds. No compression needed.'}
 check(mutable.length,'LOCKED_TARGET','No movable content here. Check locks and manual layout. No changes applied.')
 let best,zeroChoices
 const memo=new Map()
 function* trial(plan,compact=true,thorough=false){
   const key=compact+'|'+plan.join(',')
   if(memo.has(key)&&!thorough)return memo.get(key)
   const shift=cramShift(m,plan);cramSetShift(m,shift)
   let result
   if(items.length){
     const elements=yield* cramElements(m,plan,shift,compact,session)
     if(elements)result={elements,plan,shift,compact}
   }else{
     const changed=new Set(m.channels.filter(ch=>plan[ch.i]).map(ch=>ch.topic))
     const choices=yield* packChoices(m.c,session,b=>cramTopic(m,b,plan,shift,compact),b=>!shift.text&&!shift.formula&&!changed.has(b.id))
     if(!plan.some(Boolean)&&compact)zeroChoices=choices
     if([...choices.values()].every(list=>list.length)){
       const bins=yield* cramArrangement(m,choices,thorough,plan.some(Boolean))
       if(bins)result={bins,plan,shift,compact}
     }
   }
   if(result&&!cramPlanMatches(m,result,plan))result=null
   if(result&&(!best||packCompare(cramLoss(plan),cramLoss(best.plan))<0))best=result
   memo.set(key,result||null);yield
   return result
 }
 if(yield* trial(zero,false,true)){commit(best);return 'Fit by rearranging content at the original sizes.'}
 if(yield* trial(zero,true,true)){commit(best);return 'Fit by tightening spacing at the original sizes.'}
 const max=Math.max(0,...m.channels.map(ch=>ch.cap))
 const make=(level,category='both',only=null)=>m.channels.map(ch=>(category==='both'||ch.category===category)&&(!only||only.has(ch.topic))?Math.min(ch.cap,level):0)
 // Exponential bracket + tenth-point refinement. Every channel is capped
 // independently; reaching the floor on one does not block another.
 function* bracket(category,only=null){
   const limit=Math.max(0,...m.channels.filter(ch=>(category==='both'||ch.category===category)&&(!only||only.has(ch.topic))).map(ch=>ch.cap))
   let lo=0,hi=0,feasible=false
   for(let level=Math.min(2,limit);level>0;level=Math.min(limit,level*2)){
     hi=level
     if(yield* trial(make(level,category,only))){feasible=true;break}
     lo=level;if(level===limit)break
   }
   if(!feasible)return
   while(hi-lo>1){const mid=Math.floor((hi+lo)/2);if(yield* trial(make(mid,category,only)))hi=mid;else lo=mid}
 }
 if(max){
   // A too-wide equation/topic may be the only thing blocking the entire
   // sheet. Test that pressure set before distributing reductions everywhere.
   const pressure=new Set(m.channels.filter(ch=>m.blocked.has(ch.id)||m.blocked.has(ch.topic)||zeroChoices&&!zeroChoices.get(ch.topic)?.length).map(ch=>ch.topic))
   if(pressure.size&&pressure.size<m.groups.size)yield* bracket('both',pressure)
   yield* bracket('both')
   if(opts.text&&opts.formula){
     // Independent category strategies can save readable text or math.
     if(m.channels.some(ch=>ch.category==='text'&&ch.cap))yield* bracket('text')
     if(m.channels.some(ch=>ch.category==='formula'&&ch.cap))yield* bracket('formula')
   }
 }
 if(best){
   // Restore the less constrained category or topic/element batches wherever
   // the whole layout still fits. Bound the number of refinement trials.
   const refine=function*(indices,partial=false){
     if(!indices.length||!indices.some(i=>best.plan[i]))return
     const initial=best.plan.slice(),probe=factor=>{const next=initial.slice();for(const i of indices)next[i]=Math.ceil(next[i]*factor);return next}
     if(yield* trial(probe(0)))return
     if(partial){let low=0,high=1;for(let j=0;j<2;j++){
       const mid=(low+high)/2,plan=probe(mid)
       if(packCompare(cramLoss(plan),cramLoss(best.plan))>=0){high=mid;continue}
       if(yield* trial(plan))high=mid;else low=mid
     }}
   }
   for(const category of ['formula','text'])yield* refine(m.channels.filter(ch=>ch.category===category).map(ch=>ch.i),true)
   if(best.bins&&zeroChoices){
     const packed=new Map(best.bins.flat().map(b=>[b.id,b]))
     const slack=[...m.groups].filter(([id])=>{
       const b=packed.get(id);return b&&zeroChoices.get(id)?.some(r=>Math.abs(r.w-b.w)<.01&&r.h<=b.h+.01)
     }).flatMap(([,indices])=>indices)
     yield* refine(slack)
   }
   const groups=[...m.groups.values()].filter(list=>list.some(i=>best.plan[i])).sort((a,b)=>sum(b.map(i=>best.plan[i]))-sum(a.map(i=>best.plan[i])))
   if(groups.length>1){const middle=Math.ceil(groups.length/2);yield* refine(groups.slice(0,middle).flat());yield* refine(groups.slice(middle).flat())}
   for(const g of groups.slice(0,4)){
     yield* refine(g)
     const byElement=new Map();for(const i of g)if(best.plan[i]){const id=m.channels[i].id;if(!byElement.has(id))byElement.set(id,[]);byElement.get(id).push(i)}
     if(byElement.size>1)yield* refine([...byElement.values()][0])
   }
   // Compare the full arrangement at the winning type-loss plan, not just the
   // first feasible placement from the bracket/refinement probes.
   const final=yield* trial(best.plan,best.compact,true)||best
   commit(final)
   const losses=category=>m.channels.filter(ch=>ch.category===category).map(ch=>final.plan[ch.i]/10)
   const summary=category=>{const v=losses(category),max=Math.max(0,...v),min=Math.min(...v);return !max?'unchanged':(min===max?max.toFixed(1):min.toFixed(1)+'–'+max.toFixed(1))+' pt'}
   const mixed=m.channels.some(ch=>Math.abs(final.plan[ch.i]/10-final.shift[ch.category])>.001)
   const modifiers=scope.global?(final.shift.text||final.shift.formula?mixed?'Document modifiers updated; local overrides preserve individual limits.':'Document modifiers updated.':'Only local sizes changed; document modifiers unchanged.'):'Only selected sizes changed.'
   return 'Fit with up to '+(Math.max(0,...final.plan)/10).toFixed(1)+' pt reduction. Text '+summary('text')+'; math '+summary('formula')+'. Minimum '+opts.minimum+' pt. '+modifiers
 }
 cramSetShift(m,{text:0,formula:0})
 const reason=!max?'No eligible text or formulas can decrease at these limits.':'Available space is insufficient at the enabled type minimums.'
 throw failure('LAYOUT_CONSTRAINT','layout.cram','No safe fit found within '+(global?target+' pages':'this selection')+' at the '+opts.minimum+' pt minimum. '+reason+' Check wide equations, locked/media objects and column restrictions. No changes applied.')
}

 return optimizeCram
}
