import {applyRevisionMutations} from '../../domain/document/revision-commands.mjs'
import {applyScopedMutations} from '../../domain/document/scoped-commands.mjs'
import {checkRevision} from '../../domain/document/revision.mjs'
import {fullChanges,revisionOperations} from '../../domain/document/editable-codec.mjs'
import {guard} from '../../domain/shared/diagnostics.mjs'
const check=guard('exchange.review')

export const revisionLayouts=Object.freeze(['Fit affected topics','Preserve existing layout','Optimize affected pages','Auto-Cram','Auto-Fill'])

// Both revision envelopes and scoped AI use the same operation implementation.
// All work is on a detached session candidate; the caller may stage or commit
// only after successful preparation and user review.
export function createExchangeOperations({geometry,layout,session,ticketRegistry}){
 function applyRevision(ops,mode,project){
  const state=applyRevisionMutations(project,ops,geometry)
  return layout.reflowRevision(project,mode,state)
 }
 function prepareScoped(file,t,project,before,original){
  const state=applyScopedMutations(project,file,t,geometry)
  layout.fitScoped(t,state,before,project)
  check(JSON.stringify(project)!==JSON.stringify(original),'NO_CHANGES','The response makes no changes.')
  return state
 }
 function beginRevision(file){
  const {token,source}=session.begin('revision')
  let prepared=null
  try{
   checkRevision(source,file)
   const ops=structuredClone(file.fileType==='editable'?fullChanges(source,file):file.operations)
   check(Array.isArray(ops)&&ops.length,'NO_CHANGES','No changes found.')
   check(ops.every(op=>op&&Object.hasOwn(revisionOperations,op.operation)),'INVALID_OPERATION','Unknown operation')
   function current(){check(session.isCurrent(token),'STALE_REQUEST','The document changed. Preview the revision again.')}
   function prepare(indices,mode){
    prepared=null
    current()
    check(Array.isArray(indices)&&indices.length,'INVALID_SELECTION','Select at least one change.')
    check(indices.every(i=>Number.isInteger(i)&&i>=0&&i<ops.length)&&new Set(indices).size===indices.length,'INVALID_SELECTION','Invalid selected changes.')
    check(revisionLayouts.includes(mode),'INVALID_OPERATION','Unknown revision layout.')
    const chosen=ops.filter((_,i)=>indices.includes(i))
    prepared=applyRevision(structuredClone(chosen),mode,structuredClone(source))
    return structuredClone(prepared)
   }
   function apply(){
    current()
    check(prepared,'REVIEW_REQUIRED','Preview the revision again.')
    const candidate=prepared
    prepared=null
    return session.commit(token,candidate)
   }
   return Object.freeze({operations:structuredClone(ops),checkCurrent:current,prepare,apply,cancel(){prepared=null;session.cancel(token)}})
  }catch(error){session.cancel(token);throw error}
 }
 function beginScoped(file,before){
  const input=structuredClone(file),ticket=ticketRegistry.issuedAI(input),{token,source,draft}=session.begin('scoped')
  try{
   const state=prepareScoped(input,ticket,draft,before,source)
   check(session.stage(token,draft),'NO_CHANGES','The response makes no changes.')
   return Object.freeze({
    ticket, draft:structuredClone(draft),removedCount:state.removed.size,
    apply(){ticketRegistry.issuedAI(input);return session.apply(token)},
    cancel:()=>session.cancel(token)
   })
  }catch(error){session.cancel(token);throw error}
 }
 return Object.freeze({applyRevision,prepareScoped,beginRevision,beginScoped,revisionLayouts})
}
