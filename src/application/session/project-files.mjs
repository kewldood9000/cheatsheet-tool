import {normalizeProjectDraft} from '../../domain/document/validation.mjs'
import {fresh,page} from '../../domain/document/defaults.mjs'
import {applyPreset} from '../../domain/document/presets.mjs'
import {documentKey} from '../../domain/document/revision.mjs'
import {boxes} from '../../domain/document/queries.mjs'
import {restoreSheet} from '../../domain/document/editable-codec.mjs'

import {guard,diagnostic,describeFailure,failure} from '../../domain/shared/diagnostics.mjs'
const check=guard('project.file')

// A file association is opaque to the application. Only the supplied adapter
// can read or write it. Each operation captures a session ticket before I/O.
export function createProjectFiles({session,files,uid}){
 let association=null,saving=false
 function clearAssociation(){association=null}
 function currentAssociation(){return association}

 async function save(as=false,onSaving=()=>{}){
  if(saving)return {kind:'busy',diagnostic:diagnostic('EDIT_IN_PROGRESS','project.save')}
  saving=true
  const {source,token}=session.begin('file-save')
  const serial=JSON.stringify(source,null,2),name=source.title.replace(/[\\/:*?"<>|]/g,'-')+'.project.json'
  try{
   if(!files.canSave()){
    files.download(name,serial)
    return {kind:'downloaded'}
   }
   const handle=(!as&&association)||await files.pickSave(name)
   if(!session.isCurrent(token))return {kind:'stale',diagnostic:diagnostic('STALE_REQUEST','project.save')}
   onSaving()
   await files.writeHandle(handle,serial)
   if(!session.isCurrent(token))return {kind:'saved-earlier',diagnostic:diagnostic('STALE_REQUEST','project.save')}
   association=handle
   return {kind:'saved'}
  }catch(error){
   if(session.isCurrent(token)&&error.name!=='AbortError')return {kind:'failed',name,serial,diagnostic:describeFailure(error,'project.save','FILE_FAILURE')}
   return {kind:'cancelled',diagnostic:diagnostic(session.isCurrent(token)?'CANCELLED':'STALE_REQUEST','project.save')}
  }finally{
   session.cancel(token)
   saving=false
  }
 }

 function acceptOpen(token,project,handle=null){
  if(!session.isCurrent(token)){
   session.cancel(token)
   return {kind:'stale',diagnostic:diagnostic('STALE_REQUEST','project.open')}
  }
  const commit=session.commit(token,project)
  association=handle
  return {kind:'opened',commit}
 }
 function createNew({title,pages,preset}){
  check(Number.isInteger(pages)&&pages>=1&&pages<=100,'INVALID_INPUT','Use 1–100 pages')
  const {token}=session.begin('file-open')
  try{
   const project=fresh(uid)
   project.title=title
   applyPreset(project,preset)
   project.pages=Array.from({length:pages},()=>page(uid))
   return acceptOpen(token,project)
  }catch(error){session.cancel(token);throw error}
 }
 function previewRestore(file){
  const project=session.snapshot()
  if(file.fileType!=='editable'||boxes(project).length||file.documentId===documentKey(project))return null
  const input=structuredClone(file),{token}=session.begin('file-open')
  return Object.freeze({
   apply(){
    check(session.isCurrent(token),'STALE_REQUEST','The document changed. Preview the restore again.')
    try{return acceptOpen(token,restoreSheet(input))}
    catch(error){session.cancel(token);throw error}
   },
   cancel:()=>session.cancel(token)
  })
 }
 function decode(raw){
  try{return normalizeProjectDraft(JSON.parse(raw))}
  catch(error){if(error.diagnostic)throw error;throw failure('INVALID_SCHEMA','project.decode',error.message)}
 }
 async function open(){
  if(!files.canOpen())return {kind:'fallback'}
  const {token}=session.begin('file-open')
  try{
   const handle=await files.pickOpen()
   return acceptOpen(token,decode(await files.readHandle(handle)),handle)
  }catch(error){
   session.cancel(token)
   if(error.name==='AbortError')return {kind:'cancelled',diagnostic:diagnostic('CANCELLED','project.open')}
   if(error.name==='SecurityError')return {kind:'fallback'}
   return {kind:'failed',message:error.message,diagnostic:describeFailure(error,'project.open','FILE_FAILURE')}
  }
 }
 async function openSelected(file){
  const {token}=session.begin('file-open')
  try{return acceptOpen(token,decode(await files.readText(file)))}
  catch(error){session.cancel(token);return {kind:'failed',message:error.message,diagnostic:describeFailure(error,'project.open-selected','FILE_FAILURE')}}
 }
 return Object.freeze({save,open,openSelected,createNew,previewRestore,clearAssociation,currentAssociation})
}
