// Preserve the deployed origin's keys; do not clear failed recovery data.
export function createBrowserProjectStorage({local=()=>localStorage,tab=()=>sessionStorage}={}){
 function readProject(){
  const raw=local().getItem('sheet-v1')
  return raw?JSON.parse(raw):undefined
 }
 function readDefaultPreset(){
  try{return JSON.parse(local().getItem('defaultLayout'))}catch{return null}
 }
 function writeDefaultPreset(value){local().setItem('defaultLayout',JSON.stringify(value))}
 function persist(project){local().setItem('sheet-v1',JSON.stringify(project));return true}
 function readGeneration(){
  try{
   const n=Number(tab().getItem('sheet-ai-generation-v1'))
   return Number.isSafeInteger(n)&&n>=0?n:0
  }catch{return 0}
 }
 function writeGeneration(value){tab().setItem('sheet-ai-generation-v1',String(value))}
 return Object.freeze({readProject,readDefaultPreset,writeDefaultPreset,persist,readGeneration,writeGeneration})
}

export function browserDocumentId(){return 'u'+crypto.randomUUID()}
