import {normalizeProjectDraft} from '../../domain/document/validation.mjs'
import {applyStructuralCommand} from '../../domain/document/commands.mjs'
import {failure,diagnostic,describeFailure} from '../../domain/shared/diagnostics.mjs'

const clone=structuredClone
const serial=JSON.stringify
function freeze(value){
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.values(value).forEach(freeze)
  Object.freeze(value)
 }
 return value
}

// One owned, immutable committed reference. Callers receive a frozen read view
// or an isolated mutable draft, never authority to replace committed state.
export function createDocumentStore({initial,persist=()=>{},historyLimit=55,initialGeneration=0,onGeneration=()=>{},reportDiagnostic=()=>{}}){
 let current=freeze(normalizeProjectDraft(clone(initial)))
 let generation=initialGeneration,sequence=0,dirty=false
 const past=[],future=[],tickets=new WeakMap(),latest=new Map()
 function snapshot(){return current}
 function history(){return Object.freeze({undo:past.length,redo:future.length,generation,dirty})}
 function begin(channel){
  const source=current,token=Object.freeze({id:++sequence,generation})
  if(channel){
   const previous=latest.get(channel)
   if(previous)cancel(previous)
   latest.set(channel,token)
  }
  tickets.set(token,{generation,source,serial:serial(source),channel,candidate:null})
  return {token,source,draft:clone(source)}
 }
 function get(token){return token&&tickets.get(token)}
 function isCurrent(token){
  const t=get(token)
  return !!t&&t.generation===generation&&t.source===current
 }
 function cancel(token){
  const t=get(token)
  if(!t)return false
  if(t.channel&&latest.get(t.channel)===token)latest.delete(t.channel)
  tickets.delete(token);return true
 }
 function requireCurrent(token){
  if(!isCurrent(token)){cancel(token);throw failure('STALE_REQUEST','session.transaction','The document changed or the request was canceled. Run the operation again.')}
  return get(token)
 }
 function invalidate(){
  generation++
  try{onGeneration(generation)}catch(error){try{reportDiagnostic(describeFailure(error,'session.generation','STORAGE_FAILURE'))}catch{}}
  for(const token of latest.values())tickets.delete(token)
  latest.clear()
 }
 function save(){
  dirty=true
  try{
   const result=persist(clone(current))
   if(result===false)return {saved:false,diagnostic:diagnostic('STORAGE_FAILURE','session.persist')}
   dirty=false;return {saved:true}
  }catch(error){return {saved:false,saveError:error?.message||String(error),diagnostic:describeFailure(error,'session.persist','STORAGE_FAILURE')}}
 }
 function accept(before,candidate){
  if(serial(before)===serial(candidate))return {changed:false,...history(),diagnostic:diagnostic('NO_CHANGES','session.commit')}
  current=freeze(candidate)
  past.push(before);if(past.length>historyLimit)past.shift()
  future.length=0;invalidate()
  return {changed:true,...save(),...history()}
 }
 function commit(token,candidate){
  const t=requireCurrent(token)
  // Normalize a detached candidate, never the caller's source or a preview.
  const next=normalizeProjectDraft(clone(candidate))
  requireCurrent(token)
  cancel(token)
  return freeze(accept(t.source,next))
 }
 function stage(token,candidate){
  const t=requireCurrent(token),next=normalizeProjectDraft(clone(candidate))
  requireCurrent(token)
  if(serial(next)===t.serial){cancel(token);return null}
  t.candidate=next
  return freeze(clone(next))
 }
 function apply(token){
  const t=requireCurrent(token)
  if(!t.candidate)throw failure('REVIEW_REQUIRED','session.transaction','No reviewed proposal to apply.')
  return commit(token,t.candidate)
 }
 function execute(command){
  const {token,draft}=begin()
  try{
   const result=applyStructuralCommand(draft,command)
   const outcome=commit(token,draft)
   return freeze({...result,...outcome})
  }catch(error){cancel(token);throw error}
 }
 function step(direction){
  if(direction!=='undo'&&direction!=='redo')throw failure('INVALID_OPERATION','session.transaction','Unknown history direction.')
  const from=direction==='undo'?past:future,to=direction==='undo'?future:past
  if(!from.length)return freeze({changed:false,...history(),diagnostic:diagnostic('NO_CHANGES','session.history')})
  const before=current,next=from.pop()
  current=next;to.push(before);invalidate()
  return freeze({changed:true,documentChanged:before.pages[0]?.id!==next.pages[0]?.id,...save(),...history()})
 }
 return Object.freeze({snapshot,history,begin,isCurrent,cancel,commit,stage,apply,execute,step})
}
