import {builtInLayoutPresets} from '../../domain/document/presets.mjs'

// Existing namespaces and JSON storage formats are preserved. The caller owns
// input prompts/labels; storage and the default-layout adapter are injected.
export function createPresetOperations({storage,writeDefaultPreset}){
 function save(namespace,name,value){storage.setItem(namespace+'/'+name,JSON.stringify(value))}
 function list(namespace){return storage.keys().filter(key=>key.startsWith(namespace+'/')).map(key=>({key,name:key.slice(namespace.length+1)}))}
 function read(key){return JSON.parse(storage.getItem(key))}
 function layoutPresets(){
  const presets=builtInLayoutPresets()
  try{for(const {key,name} of list('layout'))presets.set('Saved · '+name,read(key))}catch{}
  return presets
 }
 return Object.freeze({save,list,read,layoutPresets,saveDefault:writeDefaultPreset})
}
