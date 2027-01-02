import {diagnostic} from '../shared/diagnostics.mjs'
import {layoutClip} from '../geometry/rectangles.mjs'
import {hierarchyIndex} from '../document/hierarchy.mjs'

// A preflight is a technical check against explicitly declared exam limits,
// not a certification of the academic content or the eventual printer output.
export function examPreflight(project,limits,diagnostics,inkById=new Map()){
 const errors=[],advisories=[],pages=project.pages.length
 const problem=(code,constraint,targetIds=[])=>errors.push(diagnostic(code,'export.exam-preflight',{constraint,targetIds}))
 if(!['exact','maximum'].includes(limits.countMode)||!Number.isInteger(limits.count)||limits.count<1||limits.count>100||
    !Number.isFinite(limits.width)||limits.width<=0||!Number.isFinite(limits.height)||limits.height<=0)problem('PAGE_SETUP_LIMITS','exam-limit')
 else{
  if(Math.abs(project.width-limits.width)>.001||Math.abs(project.height-limits.height)>.001)problem('PAGE_SETUP_LIMITS','exam-paper')
  if(limits.countMode==='exact'?pages!==limits.count:pages>limits.count)problem('PAGE_ALLOCATION','exam-page-count')
 }
 const index=hierarchyIndex(project),pairs=new Map()
 // Only explicitly permitted overlapping siblings with measured non-ink
 // intersection are clear. Missing ink facts cannot waive a collision.
 function inspect(items){
  items.forEach((o,i)=>{
   const peers=items.slice(0,i).filter(other=>layoutClip(o,other))
   if(peers.length)pairs.set(o.id,peers.map(other=>[o,other]))
   if(o.elements)inspect(o.elements)
  })
 }
 for(const p of project.pages)inspect(p.boxes)
 function unobscured(id){
  const found=pairs.get(id)
  return !!found?.length&&found.every(([a,b])=>{
   const area=layoutClip(a,b),aInk=inkById.get(a.id),bInk=inkById.get(b.id)
   return a.overlap&&b.overlap&&aInk&&bInk&&!aInk.concat(bInk).some(r=>layoutClip(r,area))
  })
 }
 for(const d of diagnostics){
  if(d.code==='EMPTY_TOPIC'||d.code==='OVERLAP'&&unobscured(d.targetIds[0]))advisories.push(d)
  else errors.push(d)
 }
 for(const r of index.records.values()){
  if(r.kind!=='group'&&![r.object.x,r.object.y,r.object.w,r.object.h].every(Number.isFinite)||r.kind!=='group'&&(r.object.w<=0||r.object.h<=0))problem('INVALID_GEOMETRY','exam-geometry',[r.object.id])
  if(r.object.helperRefs?.some(ref=>ref.unresolved))advisories.push(diagnostic('MISSING_TARGET','export.exam-preflight',{constraint:'unresolved-helper',targetIds:[r.object.id]}))
 }
 return {ok:!errors.length,errors,advisories,pages,width:project.width,height:project.height}
}
