import {fresh} from '../../domain/document/defaults.mjs'
import {applyPreset} from '../../domain/document/presets.mjs'
import {normalizeProjectDraft} from '../../domain/document/validation.mjs'
import {createDocumentStore} from './document-store.mjs'

// Recovery and initial creation use the same validated aggregate as editing.
// Storage is supplied as a port; recovery never writes or adds history.
export function openDocumentSession({uid,storage}){
 const blank=fresh(uid)
 let initial=blank,recoveryFailed=false
 try{
  const saved=storage.readProject()
  if(saved!==undefined)initial=normalizeProjectDraft(structuredClone(saved))
  else{
   initial=structuredClone(blank)
   applyPreset(initial,storage.readDefaultPreset())
   normalizeProjectDraft(initial)
  }
 }catch{initial=blank;recoveryFailed=true}
 const session=createDocumentStore({
  initial,persist:storage.persist,
  initialGeneration:storage.readGeneration(),
  onGeneration:storage.writeGeneration
 })
 return Object.freeze({session,recoveryFailed})
}
