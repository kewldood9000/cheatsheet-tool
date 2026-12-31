import {check} from '../../domain/document/identity.mjs'
import {applyRevisionMutations} from '../../domain/document/revision-commands.mjs'
import {applyScopedMutations} from '../../domain/document/scoped-commands.mjs'

// Both revision envelopes and scoped AI use the same operation implementation.
// All work is on a detached session candidate; the caller may stage or commit
// only after successful preparation and user review.
export function createExchangeOperations({geometry,layout}){
 function applyRevision(ops,mode,project){
  const state=applyRevisionMutations(project,ops,geometry)
  return layout.reflowRevision(project,mode,state)
 }
 function prepareScoped(file,t,project,before,original){
  const state=applyScopedMutations(project,file,t,geometry)
  layout.fitScoped(t,state,before,project)
  check(JSON.stringify(project)!==JSON.stringify(original),'The response makes no changes.')
  return state
 }
 return Object.freeze({applyRevision,prepareScoped})
}
