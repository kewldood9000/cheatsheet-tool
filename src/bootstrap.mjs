import {createDocumentStore} from './application/session/document-store.mjs'
import {checkLayout,normalizeProjectDraft} from './domain/document/validation.mjs'
import {boxes,objects,find,parent,style,locked,safe,targetCount,excess,groupFor,layoutDefaults,layoutOf,siblings,resolveSelection} from './domain/document/queries.mjs'
import {baseStyle,page,fresh,box,element} from './domain/document/defaults.mjs'
import {contentTypes,importSchema,validateData,imported} from './domain/document/content.mjs'
import {identifierPattern,isValidId} from './domain/document/identity.mjs'
import {layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree} from './domain/geometry/rectangles.mjs'

// Registered, one-shot migration boundary to the classic layout callers.
// No document/session state or new globals cross it. Remove in Phase 3.
document.dispatchEvent(new CustomEvent('cheatsheet:geometry-ready',{
 detail:Object.freeze({layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree})
}))

// Registered temporary document-policy bridge, removed with classic state in Phase 4.
document.dispatchEvent(new CustomEvent('cheatsheet:document-ready',{detail:Object.freeze({createDocumentStore,identifierPattern,isValidId,contentTypes,importSchema,validateData,imported,baseStyle,page,fresh,box,element,boxes,objects,find,parent,style,locked,safe,targetCount,excess,groupFor,layoutDefaults,layoutOf,siblings,resolveSelection,checkLayout,normalizeProjectDraft})}))
