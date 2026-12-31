import {normalizeProjectDraft} from '../../domain/document/validation.mjs'

// A file association is opaque to the application. Only the supplied adapter
// can read or write it. Each operation captures a session ticket before I/O.
export function createProjectFiles({session,files}){
 let association=null,saving=false
 function clearAssociation(){association=null}
 function currentAssociation(){return association}

 async function save(as=false,onSaving=()=>{}){
  if(saving)return {kind:'busy'}
  saving=true
  const {source,token}=session.begin('file-save')
  const serial=JSON.stringify(source,null,2),name=source.title.replace(/[\\/:*?"<>|]/g,'-')+'.project.json'
  try{
   if(!files.canSave()){
    files.download(name,serial)
    return {kind:'downloaded'}
   }
   const handle=(!as&&association)||await files.pickSave(name)
   if(!session.isCurrent(token))return {kind:'stale'}
   onSaving()
   await files.writeHandle(handle,serial)
   if(!session.isCurrent(token))return {kind:'saved-earlier'}
   association=handle
   return {kind:'saved'}
  }catch(error){
   if(session.isCurrent(token)&&error.name!=='AbortError')return {kind:'failed',name,serial}
   return {kind:'cancelled'}
  }finally{
   session.cancel(token)
   saving=false
  }
 }

 function acceptOpen(token,project,handle=null){
  if(!session.isCurrent(token)){
   session.cancel(token)
   return {kind:'stale'}
  }
  const commit=session.commit(token,project)
  association=handle
  return {kind:'opened',commit}
 }
 function decode(raw){return normalizeProjectDraft(JSON.parse(raw))}
 async function open(){
  if(!files.canOpen())return {kind:'fallback'}
  const {token}=session.begin('file-open')
  try{
   const handle=await files.pickOpen()
   return acceptOpen(token,decode(await files.readHandle(handle)),handle)
  }catch(error){
   session.cancel(token)
   if(error.name==='AbortError')return {kind:'cancelled'}
   if(error.name==='SecurityError')return {kind:'fallback'}
   return {kind:'failed',message:error.message}
  }
 }
 async function openSelected(file){
  const {token}=session.begin('file-open')
  try{return acceptOpen(token,decode(await files.readText(file)))}
  catch(error){session.cancel(token);return {kind:'failed',message:error.message}}
 }
 return Object.freeze({save,open,openSelected,acceptOpen,clearAssociation,currentAssociation})
}
