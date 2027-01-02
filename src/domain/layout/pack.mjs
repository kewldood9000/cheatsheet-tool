import {layoutFits,layoutHit,layoutLargestFree,layoutOutside} from '../geometry/rectangles.mjs'
import {anchored,automaticColumns,layoutKey,problems,sum,tableChoices} from './policy.mjs'
import {createRegionPolicy,measuredRegion,seatRegion} from './regions.mjs'
export const packMedia=e=>['image','diagram','graph'].includes(e.data.type)
export const packCompare=(a,b)=>{for(let i=0;i<a.length;i++){const d=a[i]-b[i];if(Math.abs(d)>.001)return d}return 0}

export function packShapeJob(b,w,cols,s,requests){
 const gap=s.spacing,inner=w-2*(s.border+s.padding),col=(inner-gap*(cols-1))/cols
 if(col<12)return
 const title={o:b,s,w:w-2*s.border,head:true};requests.push(title)
 const rows=b.elements.map(e=>{
   const media=packMedia(e),wideFirst=media||['table','subheading','divider'].includes(e.data.type)
   const widths=media?[e.w]:wideFirst?[inner]:cols===1?[inner]:[col,inner]
   const variants=[]
   for(const width of widths){
     if(width>inner+.001||width<1)continue
     for(const t of tableChoices(e,'pack')){
       const r={o:{...t,w:width},w:width,s:{...s,...t.style},span:wideFirst||width===inner}
       variants.push(r);requests.push(r)
     }
   }
   return variants
 })
 return ()=>{
   const elements=[],bottom=Array(cols).fill(0)
   for(const variants of rows){
     const good=variants.filter(r=>!r.wide).sort((a,b)=>Number(a.span)-Number(b.span)||a.h-b.h)
     const best=good[0];if(!best)return
     const i=best.span?0:bottom.indexOf(Math.min(...bottom)),y=best.span?Math.max(...bottom):bottom[i]
     const h=packMedia(best.o)?Math.max(best.o.h,best.h):best.h
     elements.push({...best.o,x:i*(col+gap),y,h});bottom[i]=y+h+gap
     if(best.span)bottom.fill(bottom[i])
   }
   return {...b,w,h:title.h+2*(s.padding+s.border)+Math.max(4,Math.max(...bottom)-gap),elements}
 }
}


// All topic Pack search passes share the same explicit candidate context.
export function createPackSearch(context){
 const {project,autoOptions,autoScope,groupFor,layoutOf,layoutPageObstacles,locked,measureBatch,parent,safe,style}=context
function* packMeasureExisting(b,s,session){
 const title={o:b,s,w:b.w-2*s.border,head:true},requests=b.elements.map(e=>({o:e,w:e.w,s:{...s,...e.style}}))
 yield* measureBatch([title,...requests],session)
 const inset=2*(s.padding+s.border),inner={x:0,y:0,w:b.w-inset,h:b.h-title.h-inset}
 return inner.w>0&&inner.h>=0&&requests.every((r,i)=>!r.wide&&r.h<=r.o.h+1.5&&layoutFits(r.o,inner,b.elements.filter((_,j)=>j!==i),0))
}

function packContext(scope,opts,warnings){
 const movable=new Set(scope.mutable),byId=new Map(scope.topics.map(b=>[b.id,b])),originalPage=new Map(),rules=new Map()
 const areas=scope.pages.map(p=>scope.placementAreas?.get(p.id)||safe(p)),indices=scope.pages.map(p=>project.pages.indexOf(p))
 const fixed=scope.pages.map((p,i)=>p.boxes.filter(b=>!movable.has(b)))
 const reserved=scope.pages.map(p=>layoutPageObstacles(p))
 const issues=new Set(problems(scope,warnings).map(([id])=>id))
 for(const p of scope.pages)for(const b of p.boxes)originalPage.set(b.id,p)
 const configs=new Map(scope.pages.flatMap(p=>p.boxes.map(b=>[b.id,layoutOf(b)])))
 const pageKeys=new Map(scope.pages.map(p=>[p,layoutKey([style(p),p.layout])]))
 for(const b of scope.mutable){
   const old=originalPage.get(b.id),cfg=configs.get(b.id),n=cfg.columns||automaticColumns[project.mode]||2
   rules.set(b.id,scope.pages.map((p,i)=>{
     if(p.locked||p!==old&&(!(scope.global||opts.group)||pageKeys.get(p)!==pageKeys.get(old)))return null
     const area=areas[i],width=(area.w-(n-1)*cfg.columnGap)/n
     return {area,cfg,n,width,manual:project.mode==='Manual'?b.w:null,strict:project.mode!=='Manual'&&cfg.behavior==='Strict',step:width+cfg.columnGap}
   }))
 }
 const initial=scope.pages.map(p=>p.boxes.slice()),readingOrder=initial.flatMap(list=>list.slice().sort((a,b)=>a.y-b.y||a.x-b.x)).map(b=>b.id)
 const regions=project.groups?.length?createRegionPolicy(project,scope):null
 return {project,scope,opts,movable,byId,originalPage,areas,indices,fixed,reserved,issues,configs,rules,initial,readingOrder,regions,freeCache:new Map(),
   invalid:b=>issues.has(b.id)||b.elements.some(e=>issues.has(e.id)),
   gap:(b,t)=>({x:Math.max(opts.gap,configs.get(b.id)?.columnGap||0,configs.get(t.id)?.columnGap||0),y:opts.gap})}
}
function packRuleFits(r,rule){
 if(!rule||layoutOutside(r,rule.area))return false
 if(rule.manual!==null)return Math.abs(r.w-rule.manual)<.001
 if(rule.strict)return Math.abs(r.w-rule.width)<.05&&Math.abs((r.x-rule.area.x)/rule.step-Math.round((r.x-rule.area.x)/rule.step))<.001
 return rule.cfg.span||r.w<=rule.width+.05
}
function packFits(c,r,i,used){
 return packRuleFits(r,c.rules.get(r.id)[i])&&!used.some(t=>layoutHit(r,t,c.gap(r,t)))
}

function* packChoices(c,session,transform=null,allowOriginal=()=>true){
 const jobs=new Map(),requests=[]
 for(const [index,orig] of c.scope.mutable.entries()){
   const s=style(orig),cfg=c.configs.get(orig.id),widths=new Set()
   for(const r of c.rules.get(orig.id).filter(Boolean)){
     if(r.manual!==null){widths.add(r.manual);continue}
     if(r.strict){widths.add(r.width);continue}
     const limit=cfg.span?r.area.w:r.width
     // Sample grid spans and finer absolute subdivisions, independent of topic
     // count. Stable absolute widths avoid progressive shrink on repeated Pack.
     for(const w of [orig.w,r.width,limit,...(c.extraWidths?.get(orig.id)||[]),...Array.from({length:5},(_,i)=>(limit-i*cfg.columnGap)/(i+1)),
       ...Array.from({length:r.n},(_,i)=>r.width*(i+1)+cfg.columnGap*i)])if(w>24&&w<=limit+.001)widths.add(w)
   }
   const b=transform?transform(orig):{...orig,style:{...orig.style,padding:Math.min(s.padding,1),spacing:c.opts.gap}},resolved={...s,...b.style},list=[]
   for(const w of widths){
     if(c.localBounds&&w>orig.w+.001)continue
     const count=cfg.inside?[cfg.inside]:orig.elements.length>1&&w>=270?[1,2]:[1]
     for(const n of count){const job=packShapeJob(b,w,n,resolved,requests);if(job)list.push(job)}
   }
   jobs.set(orig,list)
   if(index%8===7)yield
 }
 yield* measureBatch(requests,session)
 const result=new Map()
 for(const [orig,list] of jobs){
   const possible=list.map(f=>f()).filter(Boolean)
   // A legal authored frame is always a fallback, including uncommon media
   // and custom internal arrangements. A frame with render errors is not.
   if(!c.invalid(orig)&&allowOriginal(orig))possible.push(orig)
   const unique=new Map()
   for(const r of possible){const key=r.w.toFixed(4),old=unique.get(key);if(!old||r.h<old.h-.001)unique.set(key,r)}
   result.set(orig.id,[...unique.values()].sort((a,b)=>a.w*a.h-b.w*b.h||a.h-b.h||a.w-b.w))
 }
 return result
}

// At each horizontal edge, jump past intersecting blockers. Trying both
// left and right edges finds cavities that a top-left-only sweep misses.
function packPlace(c,b,shapes,i,used,axis,heuristic,anchor=null,fixedX=false){
 const rule=c.rules.get(b.id)[i];if(!rule)return
 const a=rule.area,sorted=used.slice().sort((x,y)=>x.y-y.y).map(t=>({t,g:c.gap(b,t)})),cfg=rule.cfg
 const direction=cfg.order==='Auto'?axis:cfg.order
 let best,bestKey
 for(const shape of shapes){
   if(shape.w>a.w+.01||shape.h>a.h+.01||rule.manual!==null&&Math.abs(shape.w-rule.manual)>.001||rule.strict&&Math.abs(shape.w-rule.width)>.05||rule.manual===null&&!rule.strict&&!cfg.span&&shape.w>rule.width+.05)continue
   const xs=rule.strict?Array.from({length:rule.n},(_,j)=>a.x+j*rule.step):fixedX?[b.x]:
     [...new Set([a.x,a.x+a.w-shape.w,...sorted.flatMap(({t,g})=>[t.x+t.w+g.x,t.x-shape.w-g.x])])]
   for(const x of xs){
     if(x<a.x-.01||x+shape.w>a.x+a.w+.01||fixedX&&Math.abs(x-b.x)>.01)continue
     let y=a.y
     if(anchor&&direction==='Horizontal'&&x<anchor.x-.01)y=Math.max(y,anchor.y+anchor.h+c.opts.gap)
     else if(anchor&&direction==='Horizontal')y=Math.max(y,anchor.y)
     else if(anchor&&direction==='Vertical'&&x<=anchor.x+.01)y=Math.max(y,anchor.y+anchor.h+c.opts.gap)
     if(anchor&&direction==='Vertical'&&x<anchor.x-.01)continue
     for(const {t,g} of sorted){
       if(x<t.x+t.w+g.x-.01&&t.x<x+shape.w+g.x-.01&&y<t.y+t.h+g.y-.01&&t.y<y+shape.h+g.y-.01)y=t.y+t.h+g.y
       if(y+shape.h>a.y+a.h+.05)break
     }
     const r={...shape,x,y};if(!packRuleFits(r,rule)||sorted.some(({t,g})=>layoutHit(r,t,g)))continue
     const extent=direction==='Vertical'?(x-a.x)*a.h+(y-a.y)+r.h:(y-a.y)*a.w+(x-a.x)+r.w
     const edge=direction==='Vertical'?(x+r.w-a.x)*a.h+y-a.y:(y+r.h-a.y)*a.w+x-a.x
     const compact=r.w*r.h,near=anchor?Math.abs(x-anchor.x)+Math.abs(y-anchor.y):0
     const key=heuristic==='related'?[c.regions?.proximity(r,used)||0,compact,edge,extent]:heuristic==='area'?[compact,edge,near,extent]:heuristic==='edge'?[edge,compact,near,extent]:[extent+compact*.65,compact,near,edge]
     if(!bestKey||packCompare(key,bestKey)<0){best=r;bestKey=key}
   }
 }
 return best
}

function packUnits(c){
 if(c.regions?.active)return c.regions.units()
 const groups=new Map()
 for(const b of c.scope.topics){
   const key=b.groupId?'g:'+b.groupId:b.section?'s:'+c.originalPage.get(b.id).id+':'+b.section:b.id
   if(!groups.has(key))groups.set(key,[]);groups.get(key).push(b)
 }
 return [...groups.values()].sort((a,b)=>(groupFor(a[0])?.order??Infinity)-(groupFor(b[0])?.order??Infinity))
   .map(list=>list.slice().sort((a,b)=>Number(!!b.foundation)-Number(!!a.foundation)))
}
function packPreferred(b,c){return c.regions?.preferred(b)||groupFor(b)?.preferredPage||b.meta?.preferredPage||0}
function packScore(c,bins,units){
 const locations=new Map();let overflow=0,used=0,last=0,stranded=0,area=0,pref=0,travel=0,adjacency=0,splits=0,reading=0,disorder=0
 for(const [i,list] of bins.entries()){
   const p=c.scope.pages[i],region=c.areas[i]
   if(list.length||p.ink?.length){
     used++;last=Math.max(last,c.indices[i]+1)
     const key=i+'|'+list.map(b=>[b.x,b.y,b.w,b.h].join(',')).sort().join(';')
     let free=c.freeCache.get(key)
     if(!free){free=layoutLargestFree(region,[...list,...c.reserved[i]]);if(c.freeCache.size>=512)c.freeCache.delete(c.freeCache.keys().next().value);c.freeCache.set(key,free)}
     // Minimizing unavailable area rewards large reusable open rectangles,
     // rather than a collection of disconnected slivers of whitespace.
     stranded+=region.w*region.h-free.w*free.h
   }
   for(const b of list){
     locations.set(b.id,{i,b});area+=b.w*b.h
     if(c.indices[i]>=c.opts.target)overflow++
     const orig=c.byId.get(b.id)
     if(orig&&c.movable.has(orig)){
       const preferred=packPreferred(orig,c);if(preferred&&preferred!==c.indices[i]+1)pref++
       travel+=Math.abs(b.x-orig.x)+Math.abs(b.y-orig.y)+Math.abs(c.indices[i]-project.pages.indexOf(c.originalPage.get(b.id)))*region.h
     }
   }
 }
 for(const unit of units){
   const loc=unit.map(b=>locations.get(b.id)).filter(Boolean)
   splits+=Math.max(0,new Set(loc.map(t=>t.i)).size-1)
   for(let j=1;j<loc.length;j++)if(loc[j].i===loc[j-1].i){
     const a=loc[j-1].b,b=loc[j].b
     adjacency+=Math.max(0,a.x-b.x-b.w,b.x-a.x-a.w)+Math.max(0,a.y-b.y-b.h,b.y-a.y-a.h)
     if(b.y<a.y-.01||Math.abs(b.y-a.y)<.01&&b.x<a.x-.01)reading++
   }else if(loc[j].i<loc[j-1].i)reading++
 }
 // Preserve the source's physical reading sequence as a tie-breaker after
 // consolidation, group integrity and reusable space.
 const ordered=c.readingOrder.map(id=>locations.get(id)).filter(Boolean)
 for(let j=1;j<ordered.length;j++){
   const a=ordered[j-1],b=ordered[j]
   if(b.i<a.i||b.i===a.i&&(b.b.y<a.b.y-.01||Math.abs(b.b.y-a.b.y)<.01&&b.b.x<a.b.x-.01))disorder++
 }
 return [overflow,used,splits,pref,last,Math.round(stranded*100)/100,Math.round(area*100)/100,reading,adjacency,disorder,travel]
}
// Keep the old objective tuple for ungrouped and legacy consumers. Related
// regions compete on cohesion before minor differences in free rectangles;
// occupied pages and preference/feasibility still take precedence.
function packRank(c,bins,units,mode='pack'){
 const s=packScore(c,bins,units)
 if(!c.regions?.active)return mode==='fill'?[s[2],s[3],s[10],s[8],s[6]]:s
 const cohesion=c.regions.score(bins).cost,capacity=sum(c.areas.map(a=>a.w*a.h))||1
 if(mode==='fill')return [s[2],s[3],cohesion+.2*s[5]/capacity,s[10],s[8],s[6]]
 return [s[0],s[1],s[2],s[3],s[4],cohesion+.5*s[5]/capacity,s[5],s[6],s[7],s[8],s[9],s[10]]
}
function packValid(c,bins){
 const seen=new Set()
 for(const [i,list] of bins.entries()){
   for(const b of list){
     if(seen.has(b.id))return false;seen.add(b.id)
     const old=c.byId.get(b.id)
     if(!old||!c.movable.has(old))continue
     if(b===old&&c.invalid(old)||!packFits(c,b,i,[...c.reserved[i],...list.filter(t=>t!==b)]))return false
   }
 }
 return c.initial.flat().length===seen.size&&c.initial.flat().every(b=>seen.has(b.id))
}

function* packInPlace(c,choices,axis){
 const bins=c.initial.map(list=>list.slice())
 for(const [i,list] of c.initial.entries()){
   for(const b of list.filter(b=>c.movable.has(b)).sort((a,b)=>a.y-b.y||a.x-b.x)){
     const index=bins[i].findIndex(t=>t.id===b.id),used=[...c.reserved[i],...bins[i].filter(t=>t.id!==b.id)]
     const shapes=choices.get(b.id)
     const r=packPlace(c,b,shapes,i,used,axis,'area',null,true)
     if(r&&(!packFits(c,b,i,used)||c.invalid(b)||r.w*r.h<=b.w*b.h+.01))bins[i][index]=r
     yield
   }
 }
 return bins
}

function* packDistribute(c,choices,units,axis,heuristic,order,grouped=true,prefer=true,prefix=Infinity,fraction=0){
 const bins=c.fixed.map(list=>list.slice())
 const envelopes=bins.map(()=>[])
 const difficulty=unit=>sum(unit.filter(b=>c.movable.has(b)).map(b=>{const r=choices.get(b.id)[0];return r?r.w*r.h:Infinity}))
 const list=units.slice();if(order==='large')list.sort((a,b)=>difficulty(b)-difficulty(a))
 for(const unit of list){
   const members=unit.filter(b=>c.movable.has(b));if(!members.length)continue
   const fixed=unit.filter(b=>!c.movable.has(b)),pref=packPreferred(unit[0],c)
   const rank=items=>c.scope.pages.map((p,i)=>i).filter(i=>i<prefix).sort((i,j)=>{
     const key=k=>{
       const empty=Number(!bins[k].length&&!c.scope.pages[k].ink?.length),miss=c.regions?.active?Number(prefer)*items.filter(b=>packPreferred(b,c)&&packPreferred(b,c)!==c.indices[k]+1).length:Number(prefer&&!!pref&&pref!==c.indices[k]+1)
       return [Number(c.indices[k]>=c.opts.target),Number(!!fixed.length&&!fixed.some(b=>c.originalPage.get(b.id)===c.scope.pages[k])),
         ...(Number.isFinite(prefix)?[miss,empty]:[empty,miss]),c.indices[k]]
     }
     return packCompare(key(i),key(j))
   })
   function* allocate(items){
     for(const i of rank(items)){
       if(items.some(b=>!c.rules.get(b.id)[i]))continue
       const placed=[],used=[...c.reserved[i],...bins[i],...envelopes[i]]
       if(fraction&&items.length>1&&c.regions?.active&&items.every(b=>{const r=c.rules.get(b.id)[i];return !r.strict&&r.manual===null&&(r.cfg.order==='Auto'||r.cfg.order===axis)})){
         const a=c.areas[i],gap={x:Math.max(c.opts.gap,...items.map(b=>c.configs.get(b.id).columnGap||0),...bins[i].map(b=>c.configs.get(b.id)?.columnGap||0)),y:c.opts.gap}
         const allowed=new Map(items.map(b=>[b.id,choices.get(b.id).filter(s=>packRuleFits({...s,x:a.x,y:a.y},c.rules.get(b.id)[i]))]))
         const region=measuredRegion(items,allowed,c.regions,{width:a.w,height:a.h,gapX:gap.x,gapY:gap.y,axis,fraction})
         const seated=region&&seatRegion(region,a,used,gap,axis)
         if(seated&&seated.items.every((b,j)=>packFits(c,b,i,[...used,...seated.items.filter((_,k)=>j!==k)]))){bins[i].push(...seated.items);envelopes[i].push(seated.bounds);return true}
         // Try other pages and, after exhausting them, split at a logical
         // boundary. Other search passes retain the irregular fallback.
         yield;continue
       }
       let previous=fixed.find(b=>b.foundation&&c.originalPage.get(b.id)===c.scope.pages[i])
       for(const b of items){
         let r=packPlace(c,b,choices.get(b.id),i,used,axis,heuristic,previous)
         if(!r&&previous)r=packPlace(c,b,choices.get(b.id),i,used,axis,heuristic)
         if(!r)break
         placed.push(r);used.push(r);previous=r;yield
       }
       if(placed.length===items.length){bins[i].push(...placed);return true}
       yield
     }
     return false
   }
   if(grouped&&(yield* allocate(members)))continue
   // Oversized or constrained groups may span pages, but their foundations
   // remain first in the allocation sequence and splitting incurs a penalty.
   function* split(items){
     if(items.length===1)return yield* allocate(items)
     for(const part of c.regions?.active?c.regions.parts(items):items.map(b=>[b])){
       if(yield* allocate(part))continue
       if(part.length===1||!(yield* split(part)))return false
     }
     return true
   }
   if(!(yield* split(members)))return
 }
 return bins
}

function* optimizePack(scope,opts,warnings,session){
 const c=packContext(scope,opts,warnings),units=packUnits(c)
 const choices=yield* packChoices(c,session)
 let best,bestScore
 function consider(bins){
   if(!bins||!packValid(c,bins))return
   const score=packRank(c,bins,units)
   if(!bestScore||packCompare(score,bestScore)<0){best=bins;bestScore=score}
 }
 if(!c.issues.size)consider(c.initial)
 consider(yield* packInPlace(c,choices,'Horizontal'))
 // A bounded set of complementary passes; no document-size shortcut and no
 // early exit merely because the first arrangement fits.
 for(const [axis,heuristic,order,grouped,prefer] of [
   ['Horizontal','balanced','semantic',true],['Vertical','balanced','semantic',true],
   ['Horizontal','edge','large',true],['Vertical','edge','large',true],
   ['Horizontal','area','semantic',true],['Vertical','area','large',true],
   ['Horizontal','edge','semantic',false],['Vertical','edge','semantic',false],
   ['Horizontal','balanced','semantic',true,false],['Vertical','edge','large',true,false]]){
   consider(yield* packDistribute(c,choices,units,axis,heuristic,order,grouped,prefer));yield
 }
 // Bounded local region alternatives. Each pass evaluates its whole-page
 // result, not just the most attractive isolated rectangle.
 if(c.regions?.active)for(const [axis,fraction] of [['Horizontal',.33],['Horizontal',.5],['Horizontal',.75],['Vertical',.33],['Vertical',.5],['Vertical',.75]]){
   consider(yield* packDistribute(c,choices,units,axis,'balanced','semantic',true,true,Infinity,fraction));yield
 }
 // Once a viable page count is known, try the same count in a contiguous
 // prefix. Within that limited budget honor preferred pages before opening
 // other bins; the global score rejects a worse preference/constraint result.
 const prefix=bestScore?.[1]
 if(scope.global&&prefix>0&&prefix<scope.pages.length){
   for(const axis of ['Horizontal','Vertical']){
     consider(yield* packDistribute(c,choices,units,axis,'balanced','semantic',true,true,prefix));yield
   }
 }
 return best
}

// Reflow a changed topic on its own page for revision/import callers. A
// valid existing arrangement is retained; otherwise prefer its own anchor
// and width, then a collision-free measured placement on that page.
function reflowAffectedTopic(b,session,warnings=[]){
 if(!b||locked(b)||anchored(b))return false
 const p=parent(b),scope=autoScope('topic',[b.id]),opts={...autoOptions(),target:project.pages.length},c=packContext(scope,opts,warnings),used=layoutPageObstacles(p,p.boxes.filter(t=>t!==b)),s=style(b)
 const original=packMeasureExisting(b,s,session);let result;do{result=original.next()}while(!result.done)
 if(result.value&&packFits(c,b,0,used))return true
 const run=packChoices(c,session,v=>v,()=>false);do{result=run.next()}while(!result.done)
 const shapes=result.value.get(b.id).slice().sort((a,r)=>Math.abs(a.w-b.w)-Math.abs(r.w-b.w)||a.h-r.h)
 const placed=shapes.map(r=>({...r,x:b.x,y:b.y})).find(r=>packFits(c,r,0,used))||packPlace(c,b,shapes,0,used,'Horizontal',c.regions?.active?'related':'balanced')
 if(!placed)return false
 Object.assign(b,placed);return true
}

return Object.freeze({packContext,packChoices,packMeasureExisting,packPlace,packFits,packUnits,packScore,packRank,packValid,packInPlace,packDistribute,optimizePack,reflowAffectedTopic})
}
