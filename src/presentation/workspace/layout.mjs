// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createLayout({appPort,modelPort,renderPort,layoutApi,repairAll}){
// Workspace layout adapter, composed with native operations and browser measurements.
// Domain search and measurement are native modules; this adapter owns no draft.
let createLayoutMeasurements
const [layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree,
 layoutIndex,layoutPermissions,layoutPrintedPoints,layoutTypeChannels,layoutKey,layoutWithout,
 layoutContract,layoutDrawingObstacles,layoutPageObstacles,layoutPageSpace,layoutDocumentSpace,layoutRenderedRects,
 layoutMeasurementKey,layoutMeasureBatch,layoutMeasureOne,room,place,printed,adjustment,folio,groupLabel,
 fixedGeometry,pinned,anchored,automaticColumns,fillDefaults,autoOptions,autoScope,tableChoices,problems,
 packMedia,packShapeJob,packContext,packChoices,packMeasureExisting,packPlace,reflowAffectedTopic,optimizePack,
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
  (scope,opts,warnings,project)=>{const run=engine(project).optimizePack(scope,opts,warnings,createLayoutMeasurements(true));let r;do{r=run.next()}while(!r.done);return r.value},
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
const importPlacement=layoutApi.createImportPlacement({uid:modelPort.uid,room,measure,fit,shrinkBox,columnWidth,sectionPlace,pageObstacles:layoutPageObstacles,packContext,packChoices,packMeasureExisting,packPlace,optimizePack})
function pack(targets,pages,auto=true,spill=false,rebuild=false,project=modelPort.currentProject()){
 return importPlacement.pack(targets,pages,auto,spill,rebuild,project)
}
function layoutDiagnostics(project){return layoutApi.collectLayoutDiagnostics(project,{headingHeight:o=>renderPort.headingHeight(o,modelPort.zoom),elementMetrics:o=>renderPort.elementMetrics(o,modelPort.zoom),drawingObstacles:layoutDrawingObstacles})}
 function examPreflight(limits,project=modelPort.currentProject()){return layoutApi.examPreflight(project,limits,layoutDiagnostics(project),renderPort.inkBounds(project,modelPort.zoom))}
 function validate(project=modelPort.currentProject()){
 renderPort.clearWarnings()
 const warnings=layoutApi.warningTuples(layoutDiagnostics(project))
 renderPort.highlightWarnings(warnings)
 return warnings
}
function analyze(p){return renderPort.analyze(modelPort.currentProject(),p,modelPort.zoom,modelPort.sensitivity)}
const smallestType=(e,project=modelPort.currentProject())=>layoutApi.smallestType(project,e,modelPort.style(e,project))

async function fixAllOverflow(){
 const button=modelPort.$('#fixOverflow'),result=modelPort.$('#fixResult')
 button.disabled=true;result.textContent='Checking all pages.'
 const outcome=await repairAll()
 modelPort.reportOutcome(outcome)
 if(outcome.kind==='readiness-failed'||outcome.kind==='stale'){
  result.textContent=outcome.kind==='stale'?'Document changed. Run repair again.':outcome.message
  button.disabled=false;return
 }
 if(outcome.kind==='repaired')modelPort.reportPersistence(outcome.commit)
 appPort.refresh()
 if(outcome.kind==='failed'){result.textContent=outcome.message;return}
 button.dataset.reportFor=String(outcome.remaining)
 result.textContent=outcome.kind==='unchanged'?(outcome.remaining?'No safe repair. Check locks, available space and minimum size.':'No content overflow.'):'Fixed '+outcome.count+' · '+outcome.remaining+' remaining'+(outcome.scaled?' · '+outcome.scaled+' locally scaled':'')+' · Ctrl+Z to undo'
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
  importPlacement,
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
  repairTopic,
  repairScaleFloor,
  room,
  searchLayout,
  solvePackElements,
  smallestType,
  examPreflight,validate
 })
}
