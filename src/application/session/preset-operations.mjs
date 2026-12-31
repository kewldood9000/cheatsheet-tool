import {builtInLayoutPresets} from '../../domain/document/presets.mjs'
import {describeFailure,failure} from '../../domain/shared/diagnostics.mjs'

// Existing namespaces and JSON storage formats are preserved. The caller owns
// input prompts/labels; storage and the default-layout adapter are injected.
export function createPresetOperations({storage,writeDefaultPreset,reportDiagnostic=()=>{}}){
 function save(namespace,name,value){try{storage.setItem(namespace+'/'+name,JSON.stringify(value))}catch(error){throw failure('STORAGE_FAILURE','preset.save',error.message)}}
 function list(namespace){try{return storage.keys().filter(key=>key.startsWith(namespace+'/')).map(key=>({key,name:key.slice(namespace.length+1)}))}catch(error){throw failure('STORAGE_FAILURE','preset.list',error.message)}}
 function read(key){try{return JSON.parse(storage.getItem(key))}catch(error){throw failure('STORAGE_FAILURE','preset.read',error.message)}}
 function layoutPresets(){
  const presets=builtInLayoutPresets()
  try{for(const {key,name} of list('layout'))presets.set('Saved · '+name,read(key))}catch(error){try{reportDiagnostic(describeFailure(error,'preset.layout','STORAGE_FAILURE'))}catch{}}
  return presets
 }
 return Object.freeze({save,list,read,layoutPresets,saveDefault(value){try{return writeDefaultPreset(value)}catch(error){throw failure('STORAGE_FAILURE','preset.default',error.message)}}})
}
