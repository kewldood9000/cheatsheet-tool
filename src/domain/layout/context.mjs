import {parent,style,locked,safe,layoutOf,groupFor,siblings,find} from '../document/queries.mjs'
import {adjustment} from '../typography/points.mjs'
import {autoScope,autoOptions} from './policy.mjs'
import {layoutPageObstacles} from './space.mjs'

// Every invocation binds one owned draft and one explicit measurement port.
export function layoutRoom(project,b,measurement){
 const s=style(project,b),w=b.w-2*s.border
 const extra=measurement.measureHeading(project,b,s,w)+2*(s.padding+s.border)
 return {x:0,y:0,w:w-2*s.padding,h:b.h-extra,extra}
}
export function createLayoutContext(project,measurement){
 const effective=o=>style(project,o),owner=o=>parent(project,o)
 const room=b=>layoutRoom(project,b,measurement)
 return Object.freeze({
  project,style:effective,parent:owner,room,area:o=>o.data?room(owner(o)):safe(project,owner(o)),
  safe:p=>safe(project,p),locked:o=>locked(project,o),layoutOf:o=>layoutOf(project,o),
  groupFor:b=>groupFor(project,b),siblings:o=>siblings(project,o),find:id=>find(project,id),
  adjustment:(d=project)=>adjustment(d),autoScope:(kind,ids)=>autoScope(project,kind,ids),autoOptions:()=>autoOptions(project),
  layoutPageObstacles:(p,items=[])=>layoutPageObstacles(project,p,items,measurement.measureLabel),
  measureOne:(o,s,head,w)=>measurement.measureOne(project,o,s,head,w),
  measureBatch:(requests,session)=>measurement.measureBatch(project,requests,session),
  measureCandidate:(candidate,pages)=>measurement.measureCandidate(candidate,pages),
  beginTrim:rows=>measurement.beginTrim(project,rows),
  beginManualTrim:(o,s)=>measurement.beginManualTrim(project,o,s),
  measureHeadingWidth:(b,s)=>measurement.measureHeadingWidth(project,b,s)
 })
}
