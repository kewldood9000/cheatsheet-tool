import {boxes,find,parent,locked} from '../../domain/document/queries.mjs'
import {normalizeProjectDraft} from '../../domain/document/validation.mjs'
import {autoOptions,autoScope} from '../../domain/layout/policy.mjs'
import {overflowIds} from '../../domain/layout/repair.mjs'
import {diagnostic,describeFailure} from '../../domain/shared/diagnostics.mjs'

// One repair command and one possible commit. Rendering and measurement
// remain ports; no UI callbacks decide whether a repair is safe.
export function createOverflowOperations({session,ready,readWarnings,inspectCandidate,contractFor,measurements,repairTopic}){
 async function repairAll(){
  const {source,draft,token}=session.begin('repair')
  try{await ready()}catch(error){session.cancel(token);return {kind:'readiness-failed',message:error.message,diagnostic:describeFailure(error,'overflow.ready','READINESS_FAILURE')}}
  if(!session.isCurrent(token)){session.cancel(token);return {kind:'stale',diagnostic:diagnostic('STALE_REQUEST','overflow.repair')}}
  try{
   const before=readWarnings(source),ids=overflowIds(before),contract=contractFor(source,autoScope(draft,'document',[]),'repair',autoOptions(draft)),measurement=measurements()
   const known=new Set(before.map(w=>JSON.stringify(w)))
   const candidates=boxes(draft).filter(b=>!locked(draft,b)&&(ids.has(b.id)||b.elements.some(e=>ids.has(e.id))))
   for(const b of candidates)repairTopic(b,ids,measurement,draft)
   normalizeProjectDraft(draft)
   let after=inspectCandidate(draft)
   // Reject any box whose proposed fix introduces another layout warning.
   const revert=new Set()
   for(const w of after)if(!known.has(JSON.stringify(w))){const o=find(draft,w[0]);revert.add(o.data?parent(draft,o).id:o.id)}
   for(const b of boxes(source))if(revert.has(b.id))Object.assign(find(draft,b.id),structuredClone(b))
   after=inspectCandidate(draft)
   const remaining=overflowIds(after),count=[...ids].filter(id=>!remaining.has(id)).length
   const scales=new Map(boxes(draft).flatMap(b=>b.elements.map(e=>[e.id,e.style.scale])))
   const scaled=boxes(source).flatMap(b=>b.elements).filter(e=>scales.get(e.id)!==e.style.scale).length
   if(count&&after.every(w=>known.has(JSON.stringify(w)))){
    contract.assert(draft)
    return {kind:'repaired',count,remaining:remaining.size,scaled,commit:session.commit(token,draft)}
   }
   session.cancel(token);return {kind:'unchanged',remaining:ids.size,diagnostic:diagnostic('NO_CHANGES','overflow.repair')}
  }catch(error){session.cancel(token);return {kind:'failed',message:error.message,diagnostic:describeFailure(error,'overflow.repair')}}
 }
 return Object.freeze({repairAll})
}
