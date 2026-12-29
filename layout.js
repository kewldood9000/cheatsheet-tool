'use strict';
// One-shot adapter for pre-existing classic layout, render and test callers.
// Domain search and measurement are native modules; this adapter owns no draft.
let createLayoutMeasurements
const [layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree,
 layoutIndex,layoutPermissions,layoutPrintedPoints,layoutTypeChannels,layoutKey,layoutWithout,
 layoutContract,layoutDrawingObstacles,layoutPageObstacles,layoutPageSpace,layoutDocumentSpace,layoutRenderedRects,
 layoutMeasurementKey,layoutMeasureBatch,layoutMeasureOne,room,place,printed,adjustment,folio,groupLabel,
 fixedGeometry,pinned,anchored,automaticColumns,fillDefaults,autoOptions,autoScope,tableChoices,problems,
 packMedia,packShapeJob,packContext,packChoices,packMeasureExisting,packPlace,reflowAffectedTopic,
 fillPages,fillPercent,solvePackElements,searchLayout,overflowIds,repairTopic,printedStyle,clamp,fit,shrinkBox,columnWidth,sectionPlace,bounds,repairScaleFloor]=(()=>{
 let api,measurement
 const automaticColumns={},fillDefaults={}
 document.addEventListener('cheatsheet:layout-ready',event=>{
  api=event.detail
  Object.freeze(Object.assign(automaticColumns,api.automaticColumns))
  Object.freeze(Object.assign(fillDefaults,api.fillDefaults))
  createLayoutMeasurements=api.createLayoutMeasurements
  measurement=api.createBrowserMeasurements({host:$('#measure'),head:(...args)=>head(...args),content:(...args)=>content(...args),boxMarkup:(...args)=>boxMarkup(...args),rootForPage:p=>node(p),scaleForPage:()=>zoom})
 },{once:true})
 const call=name=>(...args)=>api[name](...args),engine=project=>api.createLayoutEngine(project,measurement)
 return [
  ...['layoutHit','layoutOutside','layoutFits','layoutClip','layoutUnionArea','layoutLargestFree','layoutIndex','layoutPermissions','layoutPrintedPoints','layoutTypeChannels','layoutKey','layoutWithout'].map(call),
  (source,scope,mode,opts)=>api.layoutContract(source,scope,mode,opts,(...args)=>measurement.measureOne(...args)),
  p=>api.layoutDrawingObstacles(p,measurement.measureLabel),
  (p,items)=>api.layoutPageObstacles(doc,p,items,measurement.measureLabel),
  (p,opts)=>measurement.pageSpace(doc,p,opts),(pages=doc.pages,opts={})=>measurement.documentSpace(doc,pages,opts),
  (p,root=node(p),scale=zoom)=>api.layoutRenderedRects(p,root,scale),
  (r,session)=>api.layoutMeasurementKey(doc,r,session),
  (requests,session,batchSize)=>measurement.measureBatch(doc,requests,session,batchSize),
  (o,s,head=false,w=o.w)=>measurement.measureOne(doc,o,s,head,w),
  b=>api.layoutRoom(doc,b,measurement),call('place'),(o,s,project=doc)=>api.printed(project,o,s), (project=doc)=>api.adjustment(project),
  p=>api.folio(doc,p),(b,project=doc)=>api.groupLabel(project,b),
  call('fixedGeometry'),call('pinned'),call('anchored'),automaticColumns,fillDefaults,
  (project=doc)=>api.autoOptions(project),(kind=selectionScope().kind,ids=selection,project=doc)=>api.autoScope(project,kind,ids),call('tableChoices'),call('problems'),
  call('packMedia'),call('packShapeJob'),(scope,opts,warnings)=>engine(doc).packContext(scope,opts,warnings),
  (c,...args)=>engine(c.project).packChoices(c,...args),(b,s,session)=>engine(doc).packMeasureExisting(b,s,session),
  (c,...args)=>engine(c.project).packPlace(c,...args),(b,session=createLayoutMeasurements(),warnings=[])=>engine(doc).reflowAffectedTopic(b,session,warnings),
  (scope,opts,project=doc)=>api.fillPages(scope,opts,project),call('fillPercent'),
  (scope,opts,session,warnings)=>engine(doc).solvePackElements(scope,opts,session,warnings),
  (scope,mode,opts,warnings,project=doc)=>engine(project).searchLayout(scope,mode,opts,warnings,createLayoutMeasurements(true)),
  call('overflowIds'),(b,ids,session,project=doc)=>engine(project).repairTopic(b,ids,session),(o,s,project=doc)=>api.printedStyle(project,o,s),
  o=>engine(doc).clamp(o),(b,how,subset,maxW,exact)=>engine(doc).fit(b,how,subset?selection:null,maxW,exact),
  b=>engine(doc).shrinkBox(b),(b,p)=>engine(doc).columnWidth(b,p),(...args)=>engine(doc).sectionPlace(...args),call('bounds'),(e,s)=>api.repairScaleFloor(doc,e,s)
 ]
})()
const hit=layoutHit,outside=layoutOutside
const area=o=>o.data?room(parent(o)):safe(parent(o))
// Manual editor measurement accepts malformed content for correction.
function measure(e,s){const r=layoutMeasureOne(e,s);return {h:r.h,wide:r.widthOverflow}}
function arrange(pages,targets,spill=false){
 let pool=pages.flatMap(p=>p.boxes.filter(b=>targets.includes(b)&&!locked(b)&&!fixedGeometry(b)))
 const cfg=layoutOf(pages.length===1?pages[0]:null)
 let init=pages.map(p=>p.boxes.filter(b=>!pool.includes(b))),best
 for(let vertical of cfg.order==='Auto'?[false,true]:[cfg.order==='Vertical'])for(let order of cfg.order==='Auto'?[pool,[...pool].sort((a,b)=>b.h-a.h)]:[pool]){
 let bins=init.map(x=>x.slice()),miss=[],score=0
 for(let b of order){
 let ok=false
 const load=i=>sum(bins[i].map(t=>t.w*t.h))
 for(let i of pages.map((_,i)=>i).sort((i,j)=>cfg.balance==='Even'?load(i)-load(j):Number(doc.pages.indexOf(pages[j])+1===b.meta?.preferredPage)-Number(doc.pages.indexOf(pages[i])+1===b.meta?.preferredPage))){
 if(pages[i].locked||pages[i]!==parent(b)&&(parent(b)?.layout||pages[i].layout))continue
 let p=pages[i],r=sectionPlace(b,p,bins[i],style(p).gap,vertical)
 if(r){bins[i].push(r);ok=true;score+=i*100+r.y/1000;break}
 }
 if(!ok)miss.push(b)
 }
 score+=miss.length*1e7+(order===pool?0:pool.length*50)
 if(!best||best.score>score)best={bins,miss,score}
 }
 if(best.miss.length&&!spill)throw Error('Cannot fit all topics without overlap. Adjust the columns or add a page.')
 pages.forEach((p,i)=>p.boxes=best.bins[i])
 if(spill&&best.miss.length){
  doc.targetPages??=doc.pages.length
  let extra=[]
  for(let b of best.miss){
   let dest,placed
   for(let p of extra){
    placed=sectionPlace(b,p,p.boxes,style(p).gap,false)
    if(placed){dest=p;break}
   }
   if(!dest){
    dest=page();doc.pages.push(dest);extra.push(dest)
    let a=safe(dest)
    dest.boxes.push(b)
    if(b.w>a.w||b.h>a.h)fit(b,'pack',false,Math.min(b.w,a.w))
    Object.assign(b,place(b,a,obstacles(dest,[]),style(dest).gap)||{x:a.x,y:a.y})
   }else dest.boxes.push(placed)
  }
 }else if(best.miss.length)notice(best.miss.length+' topics could not fit. Add pages or adjust widths and pack again.')
}
function pack(targets,pages,auto=true,spill=false,rebuild=false){
 for(let b of targets){
 if(locked(b)||fixedGeometry(b))continue
 const p=parent(b),cfg=layoutOf(b)
 let w=columnWidth(b,p)
 if(!cfg.columns&&cfg.behavior==='Flexible'&&cfg.span&&Number.isFinite(b.meta?.preferredWidth))w=Math.max(80,Math.min(safe(p).w,b.meta.preferredWidth))
 if(!rebuild&&b.fitted&&cfg.behavior==='Flexible')w=Math.min(b.w,w)
 const fixed=b.elements.some(e=>e.locked||fixedGeometry(e))
 fit(b,'pack',false,auto&&doc.mode!=='Manual'&&!fixed?w:undefined)
 if(b.fitted&&!rebuild&&!fixed)shrinkBox(b)
 }
 if(spill)splitLongTopics(targets)
 arrange(pages,targets,spill||rebuild&&pages===doc.pages)
}
function validate(){
 let warnings=[]
 function warn(o,msg){warnings.push([o.id,msg]);node(o)?.classList.add('err')}
 all('.err').forEach(n=>n.classList.remove('err'))
 function group(items,a){
 items.forEach((o,i)=>{

 if(outside(o,a))warn(o,o.data?'Outside topic':'Outside margins')
 if(items.slice(0,i).some(u=>hit(u,o)))warn(o,'Overlap')
 if(o.elements){
 const cfg=layoutOf(o)
 if(cfg.behavior==='Strict'&&doc.mode!=='Manual'){
 const step=(a.w+cfg.columnGap)/(cfg.columns||automaticColumns[doc.mode]||2)
 const offset=(o.x-a.x)/step
 if(Math.abs(o.w+cfg.columnGap-step)>.1||Math.abs(offset-Math.round(offset))>.001)warn(o,'Outside column grid')
 }
 if(!o.elements.length)warn(o,'Empty topic');if(layoutPrintedPoints({o,s:style(o),kind:'box'},doc)[2]<doc.style.minimum-.001)warn(o,'Small heading')
 const s=style(o),headNode=$('.head',node(o))
 const extra=Math.ceil(headNode.getBoundingClientRect().height/zoom-.0001)+2*(s.padding+s.border)
 if(o.h<extra)warn(o,'Content overflow')
 group(o.elements,{x:0,y:0,w:o.w-2*(s.padding+s.border),h:o.h-extra})
 }else{
 let n=node(o),c=$('.content',n),s=style(o)
 if(all('.katex',c).some(m=>m.getBoundingClientRect().width/zoom>o.w+1||m.closest('td,th')&&m.closest('td,th').scrollWidth>m.closest('td,th').clientWidth+1))warn(o,'Formula overflow — widen the box or reduce formula size')
 if(c.scrollWidth*s.scale>o.w+1||c.getBoundingClientRect().height/zoom>o.h+.5)warn(o,'Content overflow')
 if($('.bad',c)||all('img',c).some(i=>i.complete&&!i.naturalWidth))warn(o,'Check math, graph or image')
 if(smallestType(o)<doc.style.minimum-.001)warn(o,'Below minimum font')
 }
 })
 }
 
 doc.pages.forEach(p=>{
 group(p.boxes,safe(p))
 let f=folio(p)
 if(f&&outside(f,{x:0,y:0,w:doc.width*96,h:doc.height*96}))warn(p,'Number outside page')
 if(f)for(let b of p.boxes)if(hit(b,f))warn(b,'Page number collision')
 const drawingBounds=layoutDrawingObstacles(p)
 for(const b of p.boxes)if(drawingBounds.some(r=>hit(b,r)))warn(b,'Drawing collision')
 if(p.ink?.some(a=>a.points.some(([x,y])=>outside({x,y,w:0,h:0},safe(p)))))warn(p,'Drawing outside margins')
 })
 return warnings
}
// Sample usable cells only. Text ranges leave line tails and unused heading space free.
function analyze(p){
 let a=safe(p),root=node(p),origin=root.getBoundingClientRect(),step=sensitivity
 let W=Math.ceil(a.w/step),H=Math.ceil(a.h/step),map=new Uint8Array(W*H)
 function mark(r,v,pad=0){
 let x=(r.left-origin.left)/zoom-a.x,y=(r.top-origin.top)/zoom-a.y
 for(let i=Math.max(0,Math.floor((y-pad)/step));i<Math.min(H,Math.ceil((y+r.height/zoom+pad)/step));i++)
 for(let j=Math.max(0,Math.floor((x-pad)/step));j<Math.min(W,Math.ceil((x+r.width/zoom+pad)/step));j++)map[i*W+j]=Math.max(map[i*W+j],v)
 }
 for(let b of p.boxes){
 let n=node(b),s=style(b)
 mark(n.getBoundingClientRect(),1)
 for(let c of all('.head,.content',n)){
 let walker=document.createTreeWalker(c,NodeFilter.SHOW_TEXT),t,range=document.createRange()
 let ink=r=>{mark(r,2,s.spacing/2);mark(r,3)}
 while(t=walker.nextNode())if(t.textContent.trim()&&!t.parentElement.closest('.katex,svg')){range.selectNodeContents(t);for(let r of range.getClientRects())ink(r)}
 for(let obj of all('.katex,img,svg.plot',c))ink(obj.getBoundingClientRect())
 }}
 let canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;canvas.style.cssText=pos(a);root.append(canvas)
 let ctx=canvas.getContext('2d'),counts=[0,0,0,0]
 map.forEach((v,i)=>{counts[v]++;if(v<2){ctx.fillStyle=v?'#fb990c55':'#2887ed33';ctx.fillRect(i%W,Math.floor(i/W),1,1)}})
 let area=a.w*a.h/9216,ratio=n=>(100*n/map.length).toFixed(1)+'%',ink=area*counts[3]/map.length
 return area.toFixed(2)+' in² usable · '+ink.toFixed(1)+' occupied · '+(area-ink).toFixed(1)+' unused · '+ratio(map.length-counts[0])+' boxed · '+Math.round(100*counts[3]/Math.max(1,map.length-counts[0]))+'% internal use · '+ratio(counts[0]+counts[1])+' potentially recoverable'
}

// Search all text frame widths in parallel. A read pass follows each
// write pass, avoiding one browser layout for every individual width trial.
// Only split newly created topics, never existing manual layouts.
function splitLongTopics(targets){
 for(let i=0;i<targets.length;i++){
  const b=targets[i],a=room(b)
  if(b.elements.length<2||b.elements.every(e=>e.y+e.h<=a.h+.01))continue
  const p=parent(b),width=b.w
  const cut=Math.max(1,b.elements.findIndex(e=>e.y+e.h>a.h+.01))
  const next={...b,id:uid(),title:b.title.replace(/ · continued$/,'')+' · continued',elements:b.elements.splice(cut),style:{...b.style}}
  p.boxes.splice(p.boxes.indexOf(b)+1,0,next)
  targets.splice(i+1,0,next)
  fit(b,'pack',false,width)
  fit(next,'pack',false,width)
  if(b.elements.length>1&&b.elements.some(e=>e.y+e.h>room(b).h+.01))i--
 }
}

async function fixAllOverflow(){
 const button=$('#fixOverflow'),result=$('#fixResult')
 button.disabled=true;result.textContent='Checking all pages…'
 await ready()
 const before=validate(),ids=overflowIds(before),old=copy(doc),draft=copy(old),contract=layoutContract(old,autoScope('document',[],draft),'repair',autoOptions(draft)),session=createLayoutMeasurements()
 const known=new Set(before.map(w=>JSON.stringify(w)))
 try{
 const candidates=draft.pages.flatMap(p=>p.boxes).filter(b=>!locked(b,draft)&&(ids.has(b.id)||b.elements.some(e=>ids.has(e.id))))
 for(const b of candidates)repairTopic(b,ids,session,draft)
 doc=draft;checkProject(doc);draw()
 let after=validate()
 // Reject any box whose proposed fix introduces another layout warning.
 const revert=new Set()
 for(const w of after)if(!known.has(JSON.stringify(w))){
 const o=find(w[0]);revert.add(o.data?parent(o).id:o.id)
 }
 for(const p of old.pages)for(const b of p.boxes)if(revert.has(b.id))Object.assign(find(b.id),b)
 draw();after=validate()
 const remaining=overflowIds(after)
 const count=[...ids].filter(id=>!remaining.has(id)).length
 const scales=new Map(boxes().flatMap(b=>b.elements.map(e=>[e.id,e.style.scale])))
 const scaled=old.pages.flatMap(p=>p.boxes).flatMap(b=>b.elements).filter(e=>scales.get(e.id)!==e.style.scale).length
 if(count&&after.every(w=>known.has(JSON.stringify(w)))){contract.assert(doc);remember(old)}
 else{doc=old;refresh();button.dataset.reportFor=String(ids.size);result.textContent=ids.size?'No safe repair. Check locks, available space and minimum size.':'No content overflow.';return}
 refresh()
 button.dataset.reportFor=String(remaining.size)
 result.textContent='Fixed '+count+' · '+remaining.size+' remaining'+(scaled?' · '+scaled+' locally scaled':'')+' · Ctrl+Z to undo'
 }catch(err){doc=old;refresh();result.textContent=err.message}
}

