import {safe,style,layoutOf} from '../document/queries.mjs'
import {layoutHit as hit,layoutOutside as outside} from '../geometry/rectangles.mjs'
import {automaticColumns} from './policy.mjs'
import {folio} from './space.mjs'
import {layoutPrintedPoints,smallestType,graphLabelsFit} from '../typography/points.mjs'
import {diagnostic} from '../shared/diagnostics.mjs'
import {branchHeadingVisible,topicHelperCaptions} from '../document/hierarchy.mjs'

// The warning vocabulary and thresholds are domain rules. Measurement facts
// have CSS-pixel units normalized to the document, never DOM references.
export function collectLayoutDiagnostics(project,{headingHeight,elementMetrics,drawingObstacles}){
 const warnings=[],warn=(o,code,constraint)=>warnings.push(diagnostic(code,'layout.validate',{targetIds:[o.id],constraint}))
 function group(items,a){
  items.forEach((o,i)=>{
   if(outside(o,a))warn(o,o.data?'OUTSIDE_TOPIC':'OUTSIDE_MARGINS','container-bounds')
   if(items.slice(0,i).some(u=>hit(u,o)))warn(o,'OVERLAP','sibling-collision')
   if(o.elements){
    const cfg=layoutOf(project,o),s=style(project,o)
    if(cfg.behavior==='Strict'&&project.mode!=='Manual'){
     const step=(a.w+cfg.columnGap)/(cfg.columns||automaticColumns[project.mode]||2),offset=(o.x-a.x)/step
     if(Math.abs(o.w+cfg.columnGap-step)>.1||Math.abs(offset-Math.round(offset))>.001)warn(o,'OUTSIDE_COLUMN_GRID','strict-column-grid')
    }
    if(!o.elements.length)warn(o,'EMPTY_TOPIC','topic-content')
    if((branchHeadingVisible(project,o)||topicHelperCaptions(project,o).length)&&layoutPrintedPoints({o,s,kind:'box'},project)[2]<project.style.minimum-.001)warn(o,'SMALL_HEADING','minimum-points')
    const extra=Math.ceil(headingHeight(o)-.0001)+2*(s.padding+s.border)
    if(o.h<extra)warn(o,'CONTENT_OVERFLOW','heading-height')
    group(o.elements,{x:0,y:0,w:o.w-2*(s.padding+s.border),h:o.h-extra})
   }else{
    const s=style(project,o),m=elementMetrics(o)
    if(m.formulas.some(f=>f.width>o.w+1||f.cell&&f.cell.scrollWidth>f.cell.clientWidth+1))warn(o,'FORMULA_OVERFLOW','formula-width')
    if(m.scrollWidth*s.scale>o.w+1||m.height>o.h+.5)warn(o,'CONTENT_OVERFLOW','element-bounds')
    if(!graphLabelsFit(m.graphLabels))warn(o,'CONTENT_OVERFLOW','graph-label-bounds')
    if(m.invalid)warn(o,'INVALID_RENDERED_CONTENT','renderable-content')
    if(smallestType(project,o,s)<project.style.minimum-.001)warn(o,'BELOW_MINIMUM_FONT','minimum-points')
   }
  })
 }
 for(const p of project.pages){
  group(p.boxes,safe(project,p))
  const f=folio(project,p)
  if(f&&outside(f,{x:0,y:0,w:project.width*96,h:project.height*96}))warn(p,'NUMBER_OUTSIDE_PAGE','page-bounds')
  if(f)for(const b of p.boxes)if(hit(b,f))warn(b,'PAGE_NUMBER_COLLISION','folio-obstacle')
  const drawingBounds=drawingObstacles(p)
  for(const b of p.boxes)if(drawingBounds.some(r=>hit(b,r)))warn(b,'DRAWING_COLLISION','drawing-obstacle')
  if(p.ink?.some(a=>a.points.some(([x,y])=>outside({x,y,w:0,h:0},safe(project,p)))))warn(p,'DRAWING_OUTSIDE_MARGINS','page-margins')
 }
 return warnings
}
// The established UI, optimizer comparisons and exported editable JSON use
// ordered [id,message] pairs. Keep that representation an explicit projection.
export function warningTuples(diagnostics){return diagnostics.map(issue=>[issue.targetIds[0],issue.message])}
export function collectLayoutWarnings(project,facts){return warningTuples(collectLayoutDiagnostics(project,facts))}
