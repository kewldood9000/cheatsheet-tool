export function createLayoutResultMemory(){
 let last=''
 return Object.freeze({
  matches:key=>key===last,
  remember:key=>{last=key},
  clear:()=>{last=''}
 })
}
