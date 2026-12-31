import {checkRevision,documentKey,revisionKey} from '../../domain/document/revision.mjs'
import {guard,describeFailure} from '../../domain/shared/diagnostics.mjs'
const check=guard('scoped.authorize')

// Scoped responses obtain authority from an issued request, never from the
// response itself. The registry is owned by one application session; platform
// storage and entropy are injected, and the committed project is read-only.
export function createScopedTicketRegistry({snapshot,generation,tabStorage,randomBytes,reportDiagnostic=()=>{}}){
 const requests=new Map()
 const aiSession=(()=>{
  const key='sheet-ai-session-v1'
  const createId=()=>Array.from(randomBytes(16),n=>n.toString(16).padStart(2,'0')).join('')
  try{let id=tabStorage.getItem(key);if(!id){id=createId();tabStorage.setItem(key,id)}return id}
  catch(error){try{reportDiagnostic(describeFailure(error,'scoped.session','STORAGE_FAILURE'))}catch{};return createId()}
 })()
 function ticketCurrent(ticket){return ticket.session===aiSession&&ticket.generation===generation()}

 function rememberAI(ticket){
  if(!ticketCurrent(ticket))return
  const record=structuredClone(ticket)
  requests.set(record.requestId,record)
  if(requests.size>80)requests.delete(requests.keys().next().value)
  try{
   const key='ai-scope/'+record.documentId
   const recent=JSON.parse(tabStorage.getItem(key)||'[]')
   tabStorage.setItem(key,JSON.stringify([record,...recent.filter(t=>t.requestId!==record.requestId)].slice(0,24)))
  }catch(error){try{reportDiagnostic(describeFailure(error,'scoped.remember','STORAGE_FAILURE'))}catch{}}
 }
 function issuedAI(file){
  const project=snapshot()
  checkRevision(project,file)
  let ticket=requests.get(file.requestId)
  if(!ticket)try{ticket=JSON.parse(tabStorage.getItem('ai-scope/'+documentKey(project))||'[]').find(t=>t.requestId===file.requestId)}catch(error){try{reportDiagnostic(describeFailure(error,'scoped.lookup','STORAGE_FAILURE'))}catch{}}
  check(ticket&&ticket.documentId===documentKey(project)&&ticket.baseRevision===revisionKey(project),'UNKNOWN_REQUEST','Unknown or expired request. Regenerate the prompt in this tab.',{constraint:'issued-request'})
  check(ticketCurrent(ticket),'STALE_REQUEST','This AI request is out of date. Regenerate the prompt in this tab.',{constraint:'session-generation'})
  check(file.fileType==='scoped'&&JSON.stringify(file.targetIds)===JSON.stringify(ticket.targetIds),'UNAUTHORIZED_SCOPE','The returned target differs from the selected target. Regenerate this update.',{targetIds:ticket.targetIds,constraint:'issued-targets'})
  return structuredClone(ticket)
 }
 return Object.freeze({aiSession,rememberAI,issuedAI})
}
