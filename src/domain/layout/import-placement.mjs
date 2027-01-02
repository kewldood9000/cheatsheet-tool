import {page} from '../document/defaults.mjs'
import {parent as parentOf,style as styleOf,safe as safeOf,locked as lockedIn,layoutOf as layoutOfIn} from '../document/queries.mjs'
import {fixedGeometry,anchored,autoOptions,autoScope,place,sum} from './policy.mjs'
import {guard,diagnostic} from '../shared/diagnostics.mjs'
import {logicalFields,continuationOrder} from '../document/hierarchy.mjs'
const check=guard('layout.import-place')

// Reflow/placement policy shares the existing measured layout solvers. All
// records belong to an explicit candidate; no UI state or platform effects.
export function createImportPlacement({uid,room,measure,fit,shrinkBox,columnWidth,sectionPlace,pageObstacles,packContext,packChoices,packMeasureExisting,packPlace,optimizePack}){
 function splitLongTopics(targets,project){
  for(let i=0;i<targets.length;i++){
   const b=targets[i],a=room(b,project)
   if(lockedIn(project,b)||fixedGeometry(b)||b.elements.length<2||b.elements.every(e=>e.y+e.h<=a.h+.01))continue
   const p=parentOf(project,b),width=b.w,cut=Math.max(1,b.elements.findIndex(e=>e.y+e.h>a.h+.01))
   const order=continuationOrder(project,b)
   const next={...b,...logicalFields(b,'topic'),id:uid(),title:b.title.replace(/ · continued$/,'')+' · continued',elements:b.elements.splice(cut),style:{...b.style}}
   if(order!==undefined)next.logicalOrder=order
   if(b.foundation)next.foundation=false
   p.boxes.splice(p.boxes.indexOf(b)+1,0,next);targets.splice(i+1,0,next)
   fit(b,'pack',false,width,undefined,project);fit(next,'pack',false,width,undefined,project)
   if(b.elements.length>1&&b.elements.some(e=>e.y+e.h>room(b,project).h+.01))i--
  }
 }
 function arrange(pages,targets,spill,project){
  const locked=o=>lockedIn(project,o),layoutOf=o=>layoutOfIn(project,o),parent=o=>parentOf(project,o),style=o=>styleOf(project,o),safe=p=>safeOf(project,p)
  const pool=pages.flatMap(p=>p.boxes.filter(b=>targets.includes(b)&&!locked(b)&&!fixedGeometry(b)))
  const cfg=layoutOf(pages.length===1?pages[0]:null),init=pages.map(p=>p.boxes.filter(b=>!pool.includes(b)))
  let best
  for(const vertical of cfg.order==='Auto'?[false,true]:[cfg.order==='Vertical'])for(const order of cfg.order==='Auto'?[pool,[...pool].sort((a,b)=>b.h-a.h)]:[pool]){
   const bins=init.map(x=>x.slice()),miss=[];let score=0
   for(const b of order){
    let ok=false
    const load=i=>sum(bins[i].map(t=>t.w*t.h))
    for(const i of pages.map((_,i)=>i).sort((i,j)=>cfg.balance==='Even'?load(i)-load(j):Number(project.pages.indexOf(pages[j])+1===b.meta?.preferredPage)-Number(project.pages.indexOf(pages[i])+1===b.meta?.preferredPage))){
     if(pages[i].locked||pages[i]!==parent(b)&&(parent(b)?.layout||pages[i].layout))continue
     const p=pages[i],r=sectionPlace(b,p,bins[i],style(p).gap,vertical,project)
     if(r){bins[i].push(r);ok=true;score+=i*100+r.y/1000;break}
    }
    if(!ok)miss.push(b)
   }
   score+=miss.length*1e7+(order===pool?0:pool.length*50)
   if(!best||best.score>score)best={bins,miss,score}
  }
  check(!best.miss.length||spill,'LAYOUT_CONSTRAINT','Cannot fit all topics without overlap. Adjust the columns or add a page.')
  pages.forEach((p,i)=>p.boxes=best.bins[i])
  if(spill&&best.miss.length){
   project.targetPages??=project.pages.length
   const extra=[]
   for(const b of best.miss){
    let dest,placed
    for(const p of extra){placed=sectionPlace(b,p,p.boxes,style(p).gap,false,project);if(placed){dest=p;break}}
    if(!dest){
     dest=page(uid);project.pages.push(dest);extra.push(dest)
     const a=safe(dest);dest.boxes.push(b)
     if(b.w>a.w||b.h>a.h)fit(b,'pack',false,Math.min(b.w,a.w),undefined,project)
     Object.assign(b,place(b,a,pageObstacles(dest,[],project),style(dest).gap)||{x:a.x,y:a.y})
    }else dest.boxes.push(placed)
   }
  }
 }
 function pack(targets,pages,auto,spill,rebuild,project){
  for(const b of targets){
   if(lockedIn(project,b)||fixedGeometry(b))continue
   const p=parentOf(project,b),cfg=layoutOfIn(project,b)
   let w=columnWidth(b,p,project)
   if(!cfg.columns&&cfg.behavior==='Flexible'&&cfg.span&&Number.isFinite(b.meta?.preferredWidth))w=Math.max(80,Math.min(safeOf(project,p).w,b.meta.preferredWidth))
   if(!rebuild&&b.fitted&&cfg.behavior==='Flexible')w=Math.min(b.w,w)
   const fixed=b.elements.some(e=>e.locked||fixedGeometry(e))
   fit(b,'pack',false,auto&&project.mode!=='Manual'&&!fixed?w:undefined,undefined,project)
   if(b.fitted&&!rebuild&&!fixed)shrinkBox(b,project)
  }
  if(spill)splitLongTopics(targets,project)
  arrange(pages,targets,spill||rebuild&&pages===project.pages,project)
 }

 function placeGrouped({project,freshBoxes,newElements}){
  const parent=o=>parentOf(project,o),safe=p=>safeOf(project,p),style=o=>styleOf(project,o)
  const originalPages=project.pages.length,originalTarget=project.targetPages
  const added=new Set(freshBoxes.map(([b])=>b))
  for(const [b,input] of freshBoxes)if(!input.w)b.w=Math.min(safe(parent(b)).w,columnWidth(b,parent(b),project))
  const waiting=new Set(newElements.map(([,e])=>e))
  for(const [b,e,d] of newElements.sort((a,b)=>Number(b[2].x!=null&&b[2].y!=null)-Number(a[2].x!=null&&a[2].y!=null))){
   const r=room(b,project),s=style(b),occupied=b.elements.filter(t=>!waiting.has(t))
   if(d.w===undefined)e.w=Math.max(1,r.w-e.x)
   if(d.h===undefined)e.h=measure(e,style(e),project).h
   if(d.x===undefined||d.y===undefined){
    const loc=place(e,{x:e.x,y:e.y,w:r.w-e.x,h:1e6},occupied,s.spacing)
    if(loc){e.x=d.x??loc.x;e.y=d.y??loc.y}
    else e.y=d.y??Math.max(0,...occupied.map(t=>t.y+t.h+s.spacing))
   }
   waiting.delete(e)
  }
  for(const [b,input] of freshBoxes){
   if(!b.locked&&!fixedGeometry(b)&&input.w===undefined&&input.h===undefined&&input.elements.every(d=>d.x===undefined&&d.y===undefined&&d.w===undefined&&d.h===undefined&&!d.locked&&!fixedGeometry(d)))fit(b,'pack',false,b.w,undefined,project)
   if(input.h===undefined)b.h=room(b,project).extra+Math.max(4,...b.elements.map(e=>e.y+e.h))
  }
  for(const [b,input] of freshBoxes.sort((a,b)=>Number(b[1].x!=null&&b[1].y!=null)-Number(a[1].x!=null&&a[1].y!=null))){
   let p=parent(b)
   if(input.x===undefined||input.y===undefined){
    let loc
    for(const dest of input.page?[p]:[p,...project.pages.filter(q=>q!==p)]){
     const a=safe(dest),x=input.x??a.x,y=input.y??a.y
     loc=place(b,{x,y,w:a.w+a.x-x,h:a.h+a.y-y},pageObstacles(dest,dest.boxes.filter(t=>!added.has(t)),project),style(b).gap)
     if(loc){if(dest!==p){p.boxes.splice(p.boxes.indexOf(b),1);dest.boxes.push(b)}break}
    }
    if(!loc&&!input.page&&b.h<=safe(p).h&&b.w<=safe(p).w){project.targetPages??=project.pages.length;const dest=page(uid);project.pages.push(dest);p.boxes.splice(p.boxes.indexOf(b),1);dest.boxes.push(b);p=dest}
    b.x=input.x??loc?.x??safe(p).x;b.y=input.y??loc?.y??safe(p).y
   }
   added.delete(b)
  }
  // Only entirely coordinate-free new records may enter region optimization.
  // Explicit import geometry/page placement and every pre-existing record are
  // obstacles. This reuses the same measured search, not a second importer.
  if(optimizePack&&project.groups?.some(g=>g.parentId!==undefined)){
   const ids=freshBoxes.filter(([b,d])=>!anchored(b)&&!lockedIn(project,b)&&['x','y','w','h','page'].every(k=>d[k]===undefined)&&d.elements.every(e=>['x','y','w','h'].every(k=>e[k]===undefined))).map(([b])=>b.id)
   if(ids.length>1){
    const scope=autoScope(project,'selected',ids);scope.pages=project.pages.slice()
    const warnings=[]
    for(const b of scope.mutable){const run=packMeasureExisting(b,style(b),undefined,project);let r;do{r=run.next()}while(!r.done);if(!r.value)warnings.push([b.id,diagnostic('CONTENT_OVERFLOW','layout.import-place',{targetIds:[b.id],constraint:'measured-frame'}).message])}
    const bins=optimizePack(scope,{...autoOptions(project),target:project.pages.length,group:true},warnings,project)
    if(bins){bins.forEach((list,i)=>project.pages[i].boxes=list)
     while(project.pages.length>originalPages&&!project.pages.at(-1).boxes.length&&!project.pages.at(-1).ink?.length)project.pages.pop()
     if(originalTarget===undefined&&project.targetPages===project.pages.length&&project.pages.length===originalPages)delete project.targetPages
    }
   }
  }
 }

 // Existing foreground obstacles and destination column rules are immutable
 // facts of the search. A failed candidate is removed from the page again.
 function seatSupplement(b,areas,fill,session,project){
  const style=o=>styleOf(project,o)
  for(const [p,r] of areas){
   if(r.h<=0||p.locked)continue
   const used=pageObstacles(p,p.boxes.slice(),project),s=style(p)
   p.boxes.push(b);let accepted=false
   try{
    const scope={topics:[b],mutable:[b],pages:[p],global:false,idsInScope:new Set([b.id,...b.elements.map(e=>e.id)])}
    const opts={...autoOptions(project),target:project.pages.length,gap:fill?0:s.gap},c=packContext(scope,opts,[],project),rule=c.rules.get(b.id)[0]
    if(!rule)continue
    rule.area=r;c.areas[0]=r
    const measured=packMeasureExisting(b,style(b),session,project);let outcome;do{outcome=measured.next()}while(!outcome.done)
    const original=outcome.value?[b]:[],flexible=!anchored(b)
    let shapes=original
    if(flexible){
     if(fill&&!rule.strict&&rule.manual===null){
      const starts=[r.x,...used.map(t=>t.x+t.w)],ends=[r.x+r.w,...used.map(t=>t.x)],gaps=new Set()
      for(const x of starts)for(const end of ends){const w=Math.floor((end-x)*100)/100;if(w>=48&&w<=r.w&&Math.abs(w-b.w)>1)gaps.add(w)}
      c.extraWidths=new Map([[b.id,[...gaps].sort((x,y)=>Math.abs(b.w-x)-Math.abs(b.w-y)).slice(0,12)]])
     }
     const run=packChoices(c,session,v=>v,()=>false);do{outcome=run.next()}while(!outcome.done)
     shapes=[...original,...(outcome.value.get(b.id)||[])]
    }
    for(const gap of fill?[opts.gap]:[opts.gap,0]){
     opts.gap=gap
     const related=c.regions?.active?'related':'edge'
     const spot=original.length&&packPlace(c,b,original,0,used,'Horizontal',related)||packPlace(c,b,shapes,0,used,'Horizontal',c.regions?.active?'related':'balanced')
     if(spot){Object.assign(b,spot);accepted=true;return true}
    }
   }finally{if(!accepted)p.boxes.pop()}
  }
  return false
 }
 // Only the newly inserted, unanchored batch is movable. Append's lower-page
 // strip and approved overflow pages remain hard destination constraints.
 function repackSupplement(ids,areas,project){
  if(!optimizePack||ids.length<2)return
  const scope=autoScope(project,'selected',ids)
  if(scope.mutable.length<2)return
  scope.pages=project.pages.filter(p=>areas.has(p)&&areas.get(p).h>0)
  scope.placementAreas=new Map(scope.pages.map(p=>[p.id,areas.get(p)]))
  if(!scope.mutable.every(b=>scope.placementAreas.has(parentOf(project,b).id)))return
  const warnings=[]
  for(const b of scope.mutable){
   const run=packMeasureExisting(b,styleOf(project,b),undefined,project);let r
   do{r=run.next()}while(!r.done)
   if(!r.value)warnings.push([b.id,diagnostic('CONTENT_OVERFLOW','layout.import-place',{targetIds:[b.id],constraint:'measured-frame'}).message])
  }
  const result=optimizePack(scope,{...autoOptions(project),target:project.pages.length,group:true},warnings,project)
  if(result)result.forEach((list,i)=>scope.pages[i].boxes=list)
 }
 return Object.freeze({pack,placeGrouped,seatSupplement,repackSupplement})
}

export function supplementAreas(project,fill){
 const last=project.pages.findLastIndex(p=>p.boxes.length||p.ink?.length),areas=new Map()
 for(const [i,p] of project.pages.entries()){
  if(p.locked||!fill&&i<last)continue
  const r=safeOf(project,p)
  if(!fill&&i===last){const y=Math.max(r.y,...p.boxes.map(b=>b.y+b.h+styleOf(project,p).gap));r.h-=y-r.y;r.y=y}
  areas.set(p,r)
 }
 return areas
}
