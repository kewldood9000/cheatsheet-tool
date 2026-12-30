// Concrete browser capabilities. Call the live platform API at use time;
// native picker availability and permission can change during a session.
export function createBrowserWorkspacePorts(){
 const preferencesPort=Object.freeze({
  getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value),keys:()=>Object.keys(localStorage)
 })
 const tabPort=Object.freeze({getItem:key=>sessionStorage.getItem(key),setItem:(key,value)=>sessionStorage.setItem(key,value)})
 const filesPort=Object.freeze({
  canSave:()=>typeof window.showSaveFilePicker==='function',
  canOpen:()=>typeof window.showOpenFilePicker==='function',
  savePicker:options=>window.showSaveFilePicker(options),openPicker:options=>window.showOpenFilePicker(options),
  print:()=>window.print(),
  download(name,value){
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type:'application/octet-stream'}))
   a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  },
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
 return Object.freeze({preferencesPort,tabPort,filesPort,monitorPort,formulaPort,randomPort,clipboardPort,timerPort})
}
