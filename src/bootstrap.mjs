import {layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree} from './domain/geometry/rectangles.mjs'

// Registered, one-shot migration boundary to the classic layout callers.
// No document/session state or new globals cross it. Remove in Phase 3.
document.dispatchEvent(new CustomEvent('cheatsheet:geometry-ready',{
 detail:Object.freeze({layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree})
}))
