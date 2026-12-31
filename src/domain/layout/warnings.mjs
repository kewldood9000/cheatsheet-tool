import {safe,style,layoutOf} from '../document/queries.mjs'
import {layoutHit as hit,layoutOutside as outside} from '../geometry/rectangles.mjs'
import {automaticColumns} from './policy.mjs'
import {folio} from './space.mjs'
import {layoutPrintedPoints,smallestType} from '../typography/points.mjs'

// The warning vocabulary and thresholds are domain rules. Measurement facts
// have CSS-pixel units normalized to the document, never DOM references.
export function collectLayoutWarnings(project,{headingHeight,elementMetrics,drawingObstacles}){
 const warnings=[],warn=(o,message)=>warnings.push([o.id,message])
 function group(items,a){
  items.forEach((o,i)=>{
   if(outside(o,a))warn(o,o.data?'Outside topic':'Outside margins')
   if(items.slice(0,i).some(u=>hit(u,o)))warn(o,'Overlap')
   if(o.elements){
    const cfg=layoutOf(project,o),s=style(project,o)
    if(cfg.behavior==='Strict'&&project.mode!=='Manual'){
     const step=(a.w+cfg.columnGap)/(cfg.columns||automaticColumns[project.mode]||2),offset=(o.x-a.x)/step
     if(Math.abs(o.w+cfg.columnGap-step)>.1||Math.abs(offset-Math.round(offset))>.001)warn(o,'Outside column grid')
    }
    if(!o.elements.length)warn(o,'Empty topic')
    if(layoutPrintedPoints({o,s,kind:'box'},project)[2]<project.style.minimum-.001)warn(o,'Small heading')
    const extra=Math.ceil(headingHeight(o)-.0001)+2*(s.padding+s.border)
    if(o.h<extra)warn(o,'Content overflow')
    group(o.elements,{x:0,y:0,w:o.w-2*(s.padding+s.border),h:o.h-extra})
   }else{
    const s=style(project,o),m=elementMetrics(o)
    if(m.formulas.some(f=>f.width>o.w+1||f.cell&&f.cell.scrollWidth>f.cell.clientWidth+1))warn(o,'Formula overflow - widen the box or reduce formula size')
    if(m.scrollWidth*s.scale>o.w+1||m.height>o.h+.5)warn(o,'Content overflow')
    if(m.invalid)warn(o,'Check math, graph or image')
    if(smallestType(project,o,s)<project.style.minimum-.001)warn(o,'Below minimum font')
   }
  })
 }
 for(const p of project.pages){
  group(p.boxes,safe(project,p))
  const f=folio(project,p)
  if(f&&outside(f,{x:0,y:0,w:project.width*96,h:project.height*96}))warn(p,'Number outside page')
  if(f)for(const b of p.boxes)if(hit(b,f))warn(b,'Page number collision')
  const drawingBounds=drawingObstacles(p)
  for(const b of p.boxes)if(drawingBounds.some(r=>hit(b,r)))warn(b,'Drawing collision')
  if(p.ink?.some(a=>a.points.some(([x,y])=>outside({x,y,w:0,h:0},safe(project,p)))))warn(p,'Drawing outside margins')
 }
 return warnings
}
