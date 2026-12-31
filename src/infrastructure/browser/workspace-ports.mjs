import {diagnosticLogRecord} from '../../domain/shared/diagnostics.mjs'
// Concrete browser capabilities. Call the live platform API at use time;
// native picker availability and permission can change during a session.
export function createBrowserWorkspacePorts(){
 const preferencesPort=Object.freeze({
  getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value),keys:()=>Object.keys(localStorage)
 })
 const tabPort=Object.freeze({getItem:key=>sessionStorage.getItem(key),setItem:(key,value)=>sessionStorage.setItem(key,value)})
 function download(name,value){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type:'application/octet-stream'}))
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 const readText=file=>file.text()
 const projectFilePort=Object.freeze({
  canSave:()=>typeof window.showSaveFilePicker==='function',
  canOpen:()=>typeof window.showOpenFilePicker==='function',
  pickSave:suggestedName=>window.showSaveFilePicker({suggestedName,types:[{description:'Editable project',accept:{'application/json':['.json']}}]}),
  async pickOpen(){
   const [handle]=await window.showOpenFilePicker({types:[{description:'Cheatsheet project',accept:{'application/json':['.json']}}]})
   return handle
  },
  readText,download,
  async readHandle(handle){return readText(await handle.getFile())},
  async writeHandle(handle,serial){const writer=await handle.createWritable();await writer.write(serial);await writer.close()}
 })
 const filesPort=Object.freeze({
  print:()=>window.print(),download,readText,
  readImage(file,accept,fail){
   const reader=new FileReader()
   reader.onload=()=>{const image=new Image();image.onload=()=>accept({src:reader.result,width:image.width,height:image.height});image.onerror=fail;image.src=reader.result}
   reader.onerror=fail;reader.readAsDataURL(file)
  }
 })
 const monitorPort=Object.freeze({ratio:()=>window.devicePixelRatio||1,width:()=>window.screen.width,height:()=>window.screen.height})
 const formulaPort=Object.freeze({render:(source,options)=>katex.renderToString(source,options)})
 const randomPort=Object.freeze({bytes:length=>crypto.getRandomValues(new Uint8Array(length))})
 const clipboardPort=Object.freeze({writeText:text=>navigator.clipboard.writeText(text)})
 const timerPort=Object.freeze({now:()=>performance.now()})
 const diagnosticPort=Object.freeze({report(record){
  if(record?.severity==='error')try{console.warn('Cheatsheet Builder diagnostic',diagnosticLogRecord(record))}catch{}
 }})
 return Object.freeze({preferencesPort,tabPort,filesPort,projectFilePort,monitorPort,formulaPort,randomPort,clipboardPort,timerPort,diagnosticPort})
}
