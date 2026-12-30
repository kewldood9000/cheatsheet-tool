import {identifierPattern,isValidId} from '../../domain/document/identity.mjs'
import {baseStyle,page,fresh,box,element} from '../../domain/document/defaults.mjs'
import {contentTypes,importSchema,validateData,imported} from '../../domain/document/content.mjs'
import {boxes,objects,find,parent,style,locked,safe,targetCount,excess,groupFor,layoutDefaults,layoutOf,siblings,resolveSelection} from '../../domain/document/queries.mjs'
import {checkLayout,normalizeProjectDraft} from '../../domain/document/validation.mjs'
import {parseContent} from '../../domain/document/content-codec.mjs'
import {schema2,validateV2} from '../../domain/document/grouped-codec.mjs'
import {applyPreset} from '../../domain/document/presets.mjs'

function freeze(value){
 if(value&&typeof value==='object'){
  Object.values(value).forEach(freeze)
  Object.freeze(value)
 }
 return value
}

// UI queries are bound to the owned snapshot, or an explicitly supplied
// candidate. Neither the view nor the legacy callers can replace the owner.
export function createDocumentView({session,uid,readDefaultPreset}){
 const current=session.snapshot
 function projectQueries(project){
  return Object.freeze({
   boxes:()=>boxes(project),objects:()=>objects(project),find:id=>find(project,id),
   parent:o=>parent(project,o),style:o=>style(project,o),locked:o=>locked(project,o),
   safe:p=>safe(project,p),targetCount:()=>targetCount(project),excess:()=>excess(project),
   layoutOf:o=>layoutOf(project,o),siblings:o=>siblings(project,o)
  })
 }
 return Object.freeze({
  types:freeze(contentTypes()),base:freeze(baseStyle()),layoutDefaults,
  validId:Object.freeze({test:isValidId,source:identifierPattern}),
  uid,page:()=>page(uid),fresh:()=>fresh(uid),box:()=>box(uid),element:type=>element(uid,type),
  boxes:()=>boxes(current()),objects:()=>objects(current()),find:id=>find(current(),id),
  parent:o=>parent(current(),o),style:(o,project=current())=>style(project,o),
  locked:(o,project=current())=>locked(project,o),safe:p=>safe(current(),p),
  targetCount:()=>targetCount(current()),excess:()=>excess(current()),
  groupFor:b=>groupFor(current(),b),layoutOf:o=>layoutOf(current(),o),
  siblings:o=>siblings(current(),o),resolveSelection:ids=>resolveSelection(current(),ids),
  importSchema,validateData,imported,checkLayout,checkProject:normalizeProjectDraft,
  projectQueries,setPreset:applyPreset,defaultPreset:readDefaultPreset,
  parse:raw=>parseContent(raw,uid),schema2,validateV2
 })
}
