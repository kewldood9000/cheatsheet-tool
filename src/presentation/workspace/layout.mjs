// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createLayout({appPort,modelPort,renderPort,typographyPort,layoutApi}){
// Workspace layout adapter, composed with native operations and browser measurements.
// Domain search and measurement are native modules; this adapter owns no draft.
let createLayoutMeasurements
const [layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree,
 layoutIndex,layoutPermissions,layoutPrintedPoints,layoutTypeChannels,layoutKey,layoutWithout,
 layoutContract,layoutDrawingObstacles,layoutPageObstacles,layoutPageSpace,layoutDocumentSpace,layoutRenderedRects,
 layoutMeasurementKey,layoutMeasureBatch,layoutMeasureOne,room,place,printed,adjustment,folio,groupLabel,
 fixedGeometry,pinned,anchored,automaticColumns,fillDefaults,autoOptions,autoScope,tableChoices,problems,
 packMedia,packShapeJob,packContext,packChoices,packMeasureExisting,packPlace,reflowAffectedTopic,
 fillPages,fillPercent,solvePackElements,searchLayout,overflowIds,repairTopic,printedStyle,clamp,fit,shrinkBox,columnWidth,sectionPlace,bounds,repairScaleFloor]=(()=>{
 const api=layoutApi
 const {automaticColumns,fillDefaults}=api
 createLayoutMeasurements=api.createLayoutMeasurements
 const measurement=api.createBrowserMeasurements({host:modelPort.$('#measure'),head:(...args)=>renderPort.head(...args),content:(...args)=>renderPort.content(...args),boxMarkup:(...args)=>renderPort.boxMarkup(...args),rootForPage:p=>renderPort.node(p),scaleForPage:()=>modelPort.zoom})
 const call=name=>(...args)=>api[name](...args),engine=project=>api.createLayoutEngine(project,measurement)
 return [
  ...['layoutHit','layoutOutside','layoutFits','layoutClip','layoutUnionArea','layoutLargestFree','layoutIndex','layoutPermissions','layoutPrintedPoints','layoutTypeChannels','layoutKey','layoutWithout'].map(call),
  (source,scope,mode,opts)=>api.layoutContract(source,scope,mode,opts,(...args)=>measurement.measureOne(...args)),
  p=>api.layoutDrawingObstacles(p,measurement.measureLabel),
  (p,items,project=modelPort.currentProject())=>api.layoutPageObstacles(project,p,items,measurement.measureLabel),
  (p,opts)=>measurement.pageSpace(modelPort.currentProject(),p,opts),(pages=modelPort.currentProject().pages,opts={},project=modelPort.currentProject())=>measurement.documentSpace(project,pages,opts),
  (p,root=renderPort.node(p),scale=modelPort.zoom)=>api.layoutRenderedRects(p,root,scale),
  (r,session)=>api.layoutMeasurementKey(modelPort.currentProject(),r,session),
  (requests,session,batchSize,project=modelPort.currentProject())=>measurement.measureBatch(project,requests,session,batchSize),
  (o,s,head=false,w=o.w,project=modelPort.currentProject())=>measurement.measureOne(project,o,s,head,w),
  (b,project=modelPort.currentProject())=>api.layoutRoom(project,b,measurement),call('place'),(o,s,project=modelPort.currentProject())=>api.printed(project,o,s), (project=modelPort.currentProject())=>api.adjustment(project),
  (p,project=modelPort.currentProject())=>api.folio(project,p),(b,project=modelPort.currentProject())=>api.groupLabel(project,b),
  call('fixedGeometry'),call('pinned'),call('anchored'),automaticColumns,fillDefaults,
  (project=modelPort.currentProject())=>api.autoOptions(project),(kind=modelPort.selectionScope().kind,ids=modelPort.selection,project=modelPort.currentProject())=>api.autoScope(project,kind,ids),call('tableChoices'),call('problems'),
  call('packMedia'),call('packShapeJob'),(scope,opts,warnings,project=modelPort.currentProject())=>engine(project).packContext(scope,opts,warnings),
  (c,...args)=>engine(c.project).packChoices(c,...args),(b,s,session,project=modelPort.currentProject())=>engine(project).packMeasureExisting(b,s,session),
  (c,...args)=>engine(c.project).packPlace(c,...args),(b,session=createLayoutMeasurements(),warnings=[],project=modelPort.currentProject())=>engine(project).reflowAffectedTopic(b,session,warnings),
  (scope,opts,project=modelPort.currentProject())=>api.fillPages(scope,opts,project),call('fillPercent'),
  (scope,opts,session,warnings,project=modelPort.currentProject())=>engine(project).solvePackElements(scope,opts,session,warnings),
  (scope,mode,opts,warnings,project=modelPort.currentProject())=>engine(project).searchLayout(scope,mode,opts,warnings,createLayoutMeasurements(true)),
  call('overflowIds'),(b,ids,session,project=modelPort.currentProject())=>engine(project).repairTopic(b,ids,session),(o,s,project=modelPort.currentProject())=>api.printedStyle(project,o,s),
  (o,project=modelPort.currentProject())=>engine(project).clamp(o),(b,how,subset,maxW,exact,project=modelPort.currentProject())=>engine(project).fit(b,how,subset?modelPort.selection:null,maxW,exact),
  (b,project=modelPort.currentProject())=>engine(project).shrinkBox(b),(b,p,project=modelPort.currentProject())=>engine(project).columnWidth(b,p),(b,p,items,g,vertical,project=modelPort.currentProject())=>engine(project).sectionPlace(b,p,items,g,vertical),call('bounds'),(e,s,project=modelPort.currentProject())=>api.repairScaleFloor(project,e,s)
 ]
})()
const hit=layoutHit,outside=layoutOutside
const area=(o,project=modelPort.currentProject())=>{const {parent,safe}=modelPort.projectQueries(project);return o.data?room(parent(o),project):safe(parent(o))}
// Manual editor measurement accepts malformed content for correction.
function measure(e,s,project=modelPort.currentProject()){const r=layoutMeasureOne(e,s,false,e.w,project);return {h:r.h,wide:r.widthOverflow}}
function arrange(pages,targets,spill=false,project=modelPort.currentProject()){
 const {locked,layoutOf,parent,style,safe}=modelPort.projectQueries(project)
 let pool=pages.flatMap(p=>p.boxes.filter(b=>targets.includes(b)&&!locked(b)&&!fixedGeometry(b)))
 const cfg=layoutOf(pages.length===1?pages[0]:null)
 let init=pages.map(p=>p.boxes.filter(b=>!pool.includes(b))),best
 for(let vertical of cfg.order==='Auto'?[false,true]:[cfg.order==='Vertical'])for(let order of cfg.order==='Auto'?[pool,[...pool].sort((a,b)=>b.h-a.h)]:[pool]){
 let bins=init.map(x=>x.slice()),miss=[],score=0
 for(let b of order){
 let ok=false
 const load=i=>modelPort.sum(bins[i].map(t=>t.w*t.h))
 for(let i of pages.map((_,i)=>i).sort((i,j)=>cfg.balance==='Even'?load(i)-load(j):Number(project.pages.indexOf(pages[j])+1===b.meta?.preferredPage)-Number(project.pages.indexOf(pages[i])+1===b.meta?.preferredPage))){
 if(pages[i].locked||pages[i]!==parent(b)&&(parent(b)?.layout||pages[i].layout))continue
 let p=pages[i],r=sectionPlace(b,p,bins[i],style(p).gap,vertical,project)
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
  project.targetPages??=project.pages.length
  let extra=[]
  for(let b of best.miss){
   let dest,placed
   for(let p of extra){
    placed=sectionPlace(b,p,p.boxes,style(p).gap,false,project)
    if(placed){dest=p;break}
   }
   if(!dest){
    dest=modelPort.page();project.pages.push(dest);extra.push(dest)
    let a=safe(dest)
    dest.boxes.push(b)
    if(b.w>a.w||b.h>a.h)fit(b,'pack',false,Math.min(b.w,a.w),undefined,project)
    Object.assign(b,place(b,a,layoutPageObstacles(dest,[],project),style(dest).gap)||{x:a.x,y:a.y})
   }else dest.boxes.push(placed)
  }
 }else if(best.miss.length)modelPort.notice(best.miss.length+' topics could not fit. Add pages or adjust widths and pack again.')
}
function pack(targets,pages,auto=true,spill=false,rebuild=false,project=modelPort.currentProject()){
 const {locked,layoutOf,parent,safe}=modelPort.projectQueries(project)
 for(let b of targets){
 if(locked(b)||fixedGeometry(b))continue
 const p=parent(b),cfg=layoutOf(b)
 let w=columnWidth(b,p,project)
 if(!cfg.columns&&cfg.behavior==='Flexible'&&cfg.span&&Number.isFinite(b.meta?.preferredWidth))w=Math.max(80,Math.min(safe(p).w,b.meta.preferredWidth))
 if(!rebuild&&b.fitted&&cfg.behavior==='Flexible')w=Math.min(b.w,w)
 const fixed=b.elements.some(e=>e.locked||fixedGeometry(e))
 fit(b,'pack',false,auto&&project.mode!=='Manual'&&!fixed?w:undefined,undefined,project)
 if(b.fitted&&!rebuild&&!fixed)shrinkBox(b,project)
 }
 if(spill)splitLongTopics(targets,project)
 arrange(pages,targets,spill||rebuild&&pages===project.pages,project)
}
function validate(project=modelPort.currentProject()){
 const {style,layoutOf,safe}=modelPort.projectQueries(project)
 let warnings=[]
 function warn(o,msg){warnings.push([o.id,msg]);renderPort.node(o)?.classList.add('err')}
 modelPort.all('#pages .err').forEach(n=>n.classList.remove('err'))
 function group(items,a){
 items.forEach((o,i)=>{

 if(outside(o,a))warn(o,o.data?'Outside topic':'Outside margins')
 if(items.slice(0,i).some(u=>hit(u,o)))warn(o,'Overlap')
 if(o.elements){
 const cfg=layoutOf(o)
 if(cfg.behavior==='Strict'&&project.mode!=='Manual'){
 const step=(a.w+cfg.columnGap)/(cfg.columns||automaticColumns[project.mode]||2)
 const offset=(o.x-a.x)/step
 if(Math.abs(o.w+cfg.columnGap-step)>.1||Math.abs(offset-Math.round(offset))>.001)warn(o,'Outside column grid')
 }
 if(!o.elements.length)warn(o,'Empty topic');if(layoutPrintedPoints({o,s:style(o),kind:'box'},project)[2]<project.style.minimum-.001)warn(o,'Small heading')
 const s=style(o),headNode=modelPort.$('.head',renderPort.node(o))
 const extra=Math.ceil(headNode.getBoundingClientRect().height/modelPort.zoom-.0001)+2*(s.padding+s.border)
 if(o.h<extra)warn(o,'Content overflow')
 group(o.elements,{x:0,y:0,w:o.w-2*(s.padding+s.border),h:o.h-extra})
 }else{
 let n=renderPort.node(o),c=modelPort.$('.content',n),s=style(o)
 if(modelPort.all('.katex',c).some(m=>m.getBoundingClientRect().width/modelPort.zoom>o.w+1||m.closest('td,th')&&m.closest('td,th').scrollWidth>m.closest('td,th').clientWidth+1))warn(o,'Formula overflow — widen the box or reduce formula size')
 if(c.scrollWidth*s.scale>o.w+1||c.getBoundingClientRect().height/modelPort.zoom>o.h+.5)warn(o,'Content overflow')
 if(modelPort.$('.bad',c)||modelPort.all('img',c).some(i=>i.complete&&!i.naturalWidth))warn(o,'Check math, graph or image')
 if(typographyPort.smallestType(o,project)<project.style.minimum-.001)warn(o,'Below minimum font')
 }
 })
 }
 
 project.pages.forEach(p=>{
 group(p.boxes,safe(p))
 let f=folio(p,project)
 if(f&&outside(f,{x:0,y:0,w:project.width*96,h:project.height*96}))warn(p,'Number outside page')
 if(f)for(let b of p.boxes)if(hit(b,f))warn(b,'Page number collision')
 const drawingBounds=layoutDrawingObstacles(p)
 for(const b of p.boxes)if(drawingBounds.some(r=>hit(b,r)))warn(b,'Drawing collision')
 if(p.ink?.some(a=>a.points.some(([x,y])=>outside({x,y,w:0,h:0},safe(p)))))warn(p,'Drawing outside margins')
 })
 return warnings
}
// Sample usable cells only. Text ranges leave line tails and unused heading space free.
function analyze(p){
 let a=modelPort.safe(p),root=renderPort.node(p),origin=root.getBoundingClientRect(),step=modelPort.sensitivity
 let W=Math.ceil(a.w/step),H=Math.ceil(a.h/step),map=new Uint8Array(W*H)
 function mark(r,v,pad=0){
 let x=(r.left-origin.left)/modelPort.zoom-a.x,y=(r.top-origin.top)/modelPort.zoom-a.y
 for(let i=Math.max(0,Math.floor((y-pad)/step));i<Math.min(H,Math.ceil((y+r.height/modelPort.zoom+pad)/step));i++)
 for(let j=Math.max(0,Math.floor((x-pad)/step));j<Math.min(W,Math.ceil((x+r.width/modelPort.zoom+pad)/step));j++)map[i*W+j]=Math.max(map[i*W+j],v)
 }
 for(let b of p.boxes){
 let n=renderPort.node(b),s=modelPort.style(b)
 mark(n.getBoundingClientRect(),1)
 for(let c of modelPort.all('.head,.content',n)){
 let walker=document.createTreeWalker(c,NodeFilter.SHOW_TEXT),t,range=document.createRange()
 let ink=r=>{mark(r,2,s.spacing/2);mark(r,3)}
 while(t=walker.nextNode())if(t.textContent.trim()&&!t.parentElement.closest('.katex,svg')){range.selectNodeContents(t);for(let r of range.getClientRects())ink(r)}
 for(let obj of modelPort.all('.katex,img,svg.plot',c))ink(obj.getBoundingClientRect())
 }}
 let canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;canvas.style.cssText=renderPort.pos(a);root.append(canvas)
 let ctx=canvas.getContext('2d'),counts=[0,0,0,0]
 map.forEach((v,i)=>{counts[v]++;if(v<2){ctx.fillStyle=v?'#fb990c55':'#2887ed33';ctx.fillRect(i%W,Math.floor(i/W),1,1)}})
 let area=a.w*a.h/9216,ratio=n=>(100*n/map.length).toFixed(1)+'%',ink=area*counts[3]/map.length
 return area.toFixed(2)+' in² usable · '+ink.toFixed(1)+' occupied · '+(area-ink).toFixed(1)+' unused · '+ratio(map.length-counts[0])+' boxed · '+Math.round(100*counts[3]/Math.max(1,map.length-counts[0]))+'% internal use · '+ratio(counts[0]+counts[1])+' potentially recoverable'
}

// Search all text frame widths in parallel. A read pass follows each
// write pass, avoiding one browser layout for every individual width trial.
// Only split newly created topics, never existing manual layouts.
function splitLongTopics(targets,project=modelPort.currentProject()){
 const {parent}=modelPort.projectQueries(project)
 for(let i=0;i<targets.length;i++){
  const b=targets[i],a=room(b,project)
  if(b.elements.length<2||b.elements.every(e=>e.y+e.h<=a.h+.01))continue
  const p=parent(b),width=b.w
  const cut=Math.max(1,b.elements.findIndex(e=>e.y+e.h>a.h+.01))
  const next={...b,id:modelPort.uid(),title:b.title.replace(/ · continued$/,'')+' · continued',elements:b.elements.splice(cut),style:{...b.style}}
  p.boxes.splice(p.boxes.indexOf(b)+1,0,next)
  targets.splice(i+1,0,next)
  fit(b,'pack',false,width,undefined,project)
  fit(next,'pack',false,width,undefined,project)
  if(b.elements.length>1&&b.elements.some(e=>e.y+e.h>room(b,project).h+.01))i--
 }
}

async function fixAllOverflow(){
 const button=modelPort.$('#fixOverflow'),result=modelPort.$('#fixResult'),{source:old,draft,token}=modelPort.projectSession.begin('repair')
 button.disabled=true;result.textContent='Checking all pages…'
 try{await appPort.ready()}catch(error){modelPort.projectSession.cancel(token);result.textContent=error.message;button.disabled=false;return}
 if(!modelPort.projectSession.isCurrent(token)){modelPort.projectSession.cancel(token);result.textContent='Document changed. Run repair again.';button.disabled=false;return}
 const before=validate(),ids=overflowIds(before),contract=layoutContract(old,autoScope('document',[],draft),'repair',autoOptions(draft)),session=createLayoutMeasurements()
 const known=new Set(before.map(w=>JSON.stringify(w)))
 try{
 const candidates=draft.pages.flatMap(p=>p.boxes).filter(b=>!modelPort.locked(b,draft)&&(ids.has(b.id)||b.elements.some(e=>ids.has(e.id))))
 for(const b of candidates)repairTopic(b,ids,session,draft)
 modelPort.checkProject(draft)
 const {find,parent,boxes}=modelPort.projectQueries(draft)
 let after=renderPort.withRenderedCandidate(draft,()=>validate(draft))
 // Reject any box whose proposed fix introduces another layout warning.
 const revert=new Set()
 for(const w of after)if(!known.has(JSON.stringify(w))){
 const o=find(w[0]);revert.add(o.data?parent(o).id:o.id)
 }
 for(const p of old.pages)for(const b of p.boxes)if(revert.has(b.id))Object.assign(find(b.id),modelPort.copy(b))
 after=renderPort.withRenderedCandidate(draft,()=>validate(draft))
 const remaining=overflowIds(after)
 const count=[...ids].filter(id=>!remaining.has(id)).length
 const scales=new Map(boxes().flatMap(b=>b.elements.map(e=>[e.id,e.style.scale])))
 const scaled=old.pages.flatMap(p=>p.boxes).flatMap(b=>b.elements).filter(e=>scales.get(e.id)!==e.style.scale).length
 if(count&&after.every(w=>known.has(JSON.stringify(w)))){contract.assert(draft);modelPort.projectSession.commit(token,draft)}
 else{modelPort.projectSession.cancel(token);appPort.refresh();button.dataset.reportFor=String(ids.size);result.textContent=ids.size?'No safe repair. Check locks, available space and minimum size.':'No content overflow.';return}
 appPort.refresh()
 button.dataset.reportFor=String(remaining.size)
 result.textContent='Fixed '+count+' · '+remaining.size+' remaining'+(scaled?' · '+scaled+' locally scaled':'')+' · Ctrl+Z to undo'
 }catch(err){modelPort.projectSession.cancel(token);appPort.refresh();result.textContent=err.message}
}
 return Object.freeze({
  adjustment,
  analyze,
  anchored,
  area,
  autoOptions,
  autoScope,
  automaticColumns,
  bounds,
  clamp,
  columnWidth,
  get createLayoutMeasurements(){return createLayoutMeasurements},
  fillDefaults,
  fillPages,
  fillPercent,
  fit,
  fixAllOverflow,
  fixedGeometry,
  folio,
  groupLabel,
  hit,
  layoutContract,
  layoutDocumentSpace,
  layoutDrawingObstacles,
  layoutFits,
  layoutHit,
  layoutIndex,
  layoutKey,
  layoutLargestFree,
  layoutMeasureBatch,
  layoutMeasureOne,
  layoutPageObstacles,
  layoutPageSpace,
  layoutPermissions,
  layoutPrintedPoints,
  layoutTypeChannels,
  layoutUnionArea,
  layoutWithout,
  measure,
  outside,
  overflowIds,
  pack,
  packChoices,
  packContext,
  packMeasureExisting,
  packPlace,
  packShapeJob,
  pinned,
  place,
  printed,
  printedStyle,
  problems,
  reflowAffectedTopic,
  repairScaleFloor,
  room,
  searchLayout,
  solvePackElements,
  validate
 })
}
