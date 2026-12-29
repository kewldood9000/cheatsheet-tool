import {normalizeProjectDraft} from '../../domain/document/validation.mjs'
import {applyStructuralCommand} from '../../domain/document/commands.mjs'

function freeze(value){
 if(value&&typeof value==='object'){
  Object.values(value).forEach(freeze)
  Object.freeze(value)
 }
 return value
}

// The port points to the one existing active document. It owns no duplicate
// committed state; legacy callers migrate to the store in Phase 4.
export function createDocumentStore({readCurrent,replaceCurrent}){
 function snapshot(){return freeze(structuredClone(readCurrent()))}
 function execute(command){
  const draft=structuredClone(readCurrent())
  const result=applyStructuralCommand(draft,command)
  normalizeProjectDraft(draft)
  replaceCurrent(draft)
  return freeze(result)
 }
 return Object.freeze({snapshot,execute})
}
