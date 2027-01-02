import {guard,diagnostic} from '../shared/diagnostics.mjs'
import {isValidId} from './identity.mjs'
import {find} from './queries.mjs'
import {hierarchyIndex,hierarchyLocked,retireReferences,validateHierarchy} from './hierarchy.mjs'
const check=guard('document.hierarchy-command')

export const hierarchyCommandTypes=Object.freeze(['create-branch','set-branch','reparent-branch','promote-branch','demote-branch','reparent-topic','wrap-topic','remove-branch','set-academic-links','reorder-branch'])

// The caller owns a detached draft. All logical edits use the same single
// structural transaction as legacy page/box edits.
export function applyHierarchyCommand(project,command){
 const idx=hierarchyIndex(project)
 const get=(id,kind)=>{
  const r=idx.records.get(id)
  check(r&&(!kind||r.kind===kind),'MISSING_TARGET','Unknown logical target',{targetIds:[id],constraint:'logical-target'})
  return r
 }
 const unlocked=r=>check(!hierarchyLocked(idx,r),'LOCKED_TARGET','Logical target is locked',{targetIds:[r.object.id],constraint:'logical-lock'})
 const branchUnlocked=r=>idx.descendants(r.object.id).forEach(unlocked)
 const validParent=id=>id===null?null:get(id,'group')
 const orderKey=r=>r.kind==='group'?'order':'logicalOrder'
 const freshId=id=>check(typeof id==='string'&&isValidId(id)&&!idx.records.has(id)&&!find(project,id),'INVALID_ID','Invalid or duplicate branch ID',{targetIds:[id],constraint:'unique-id'})
 const setOrder=list=>{
  for(const [i,r] of list.entries())if(r.object[orderKey(r)]!==i+1){if(idx.records.has(r.object.id))unlocked(r)}
  for(const [i,r] of list.entries())r.object[orderKey(r)]=i+1
 }
 // With fully explicit siblings, assign only the moving/new record a rank
 // in the requested gap. Locked unrelated siblings need not be renumbered.
 function insertOrder(list,r,index){
  const before=list[index-1]?.object[orderKey(list[index-1])],after=list[index+1]?.object[orderKey(list[index+1])]
  const peers=list.filter(n=>n!==r),ranks=peers.map(n=>n.object[orderKey(n)])
  if(ranks.every(Number.isFinite)&&new Set(ranks).size===ranks.length){
   const value=before===undefined?after===undefined?1:after-1:after===undefined?before+1:before+(after-before)/2
   if(Number.isFinite(value)&&(before===undefined||value>before)&&(after===undefined||value<after)){r.object[orderKey(r)]=value;return}
  }
  setOrder(list)
 }
 function move(r,parentId,index){
  check(r.kind==='group'||r.kind==='topic','INVALID_SELECTION','Select a container')
  branchUnlocked(r)
  const dest=validParent(parentId)
  if(dest){unlocked(dest);check(!idx.path(dest.object.id).some(n=>n.object.id===r.object.id),'INVALID_SELECTION','Cannot move a container into itself or its descendant',{targetIds:[r.object.id],constraint:'hierarchy-cycle'})}
  const oldParent=r.parentId,previous=idx.members(oldParent),next=idx.members(parentId).filter(n=>n!==r)
  const targetIndex=index??next.length
  check(Number.isInteger(targetIndex)&&targetIndex>=0&&targetIndex<=next.length,'INVALID_INPUT','Invalid sibling position',{constraint:'sibling-order'})
  next.splice(targetIndex,0,r)
  if(oldParent===parentId&&previous.every((n,i)=>n===next[i]))return
  if(r.kind==='topic'&&r.object.foundation&&parentId)check(!next.some(n=>n!==r&&n.kind==='topic'&&n.object.foundation),'INVALID_SELECTION','Destination already has a foundation',{constraint:'group-foundation'})
  // Materialize only the sibling lists affected by this explicit structural
  // operation; all other legacy records keep their original optional fields.
  if(oldParent!==parentId){const peers=previous.filter(n=>n!==r);if(peers.some(n=>!Number.isFinite(n.order)))setOrder(peers)}
  insertOrder(next,r,targetIndex)
  const field=r.kind==='group'?'parentId':'groupId'
  if(parentId===null)delete r.object[field];else r.object[field]=parentId
  if(r.kind==='topic'&&parentId===null&&r.object.foundation)r.object.foundation=false
 }
 function create({id,title,parentId=null,index,presentation,label}){
  freshId(id);check(typeof title==='string'&&title.trim(),'INVALID_INPUT','Enter a branch name')
  const dest=validParent(parentId);if(dest)unlocked(dest)
  const g={id,title,...(parentId===null?{}:{parentId}),...(presentation===undefined?{}:{presentation:structuredClone(presentation)}),...(label===undefined?{}:{label})}
  const list=idx.members(parentId),at=index??list.length
  check(Number.isInteger(at)&&at>=0&&at<=list.length,'INVALID_INPUT','Invalid sibling position',{constraint:'sibling-order'})
  const r={object:g,kind:'group'};list.splice(at,0,r);insertOrder(list,r,at)
  ;(project.groups??=[]).push(g);return g
 }
 let selection=[],warnings=[]
 switch(command.type){
  case 'create-branch':selection=[create(command).id];break
  case 'set-branch':{
   const r=get(command.id,'group'),values=command.values
   check(values&&Object.keys(values).every(k=>['title','label','presentation','locked'].includes(k)),'INVALID_INPUT','Invalid branch settings')
   // A locked group can be unlocked explicitly, not edited while protected.
   if(Object.keys(values).length===1&&values.locked===false){
    check(!idx.path(r.object.id).slice(0,-1).some(n=>n.object.locked),'LOCKED_TARGET','Parent branch is locked',{constraint:'logical-lock'})
   }else unlocked(r)
   if(values.title!==undefined)check(typeof values.title==='string'&&values.title.trim(),'INVALID_INPUT','Enter a branch name')
   Object.assign(r.object,structuredClone(values));selection=[r.object.id];break
  }
  case 'set-academic-links':{
   const r=get(command.id);unlocked(r)
   const v=command.values
   check(v&&Object.keys(v).every(k=>['methodIds','helperRefs'].includes(k)),'INVALID_INPUT','Invalid academic association')
   // New links may not manufacture an unresolved marker. Existing unresolved
   // entries can be retained or explicitly repaired to an existing target.
   check(v.helperRefs===undefined||Array.isArray(v.helperRefs),'INVALID_SCHEMA','Invalid helper references',{constraint:'helper-reference'})
   for(const ref of v.helperRefs||[])if(ref?.unresolved)check(r.object.helperRefs?.some(old=>old.targetId===ref.targetId&&old.unresolved),'INVALID_INPUT','New helper links must resolve',{constraint:'helper-reference'})
   if(Array.isArray(v.methodIds)&&r.object.methodIds?.some(id=>!v.methodIds.includes(id)))warnings.push(diagnostic('ACADEMIC_ASSOCIATION_REMOVED','document.hierarchy-command',{targetIds:[r.object.id],constraint:'academic-method'}))
   Object.assign(r.object,structuredClone(v));selection=[r.object.id];break
  }
  case 'reparent-branch':case 'reparent-topic':case 'reorder-branch':case 'promote-branch':case 'demote-branch':{
   const r=get(command.id,command.type==='reparent-topic'?'topic':'group')
   let parentId=command.parentId,index=command.index
   if(command.type==='reorder-branch')parentId=r.parentId
   if(command.type==='promote-branch'){
    check(r.parentId!==null,'INVALID_SELECTION','Branch is already at the root')
    const parent=get(r.parentId,'group');parentId=parent.parentId
    if(index===undefined)index=idx.members(parentId).indexOf(parent)+1
   }
   if(command.type==='demote-branch'){
    const dest=validParent(parentId)
    check(dest&&dest.parentId===r.parentId,'INVALID_SELECTION','Choose a sibling branch to demote into',{constraint:'logical-parent'})
   }
   check(parentId===null||typeof parentId==='string','INVALID_SELECTION','Choose a logical destination')
   move(r,parentId,index);selection=[r.object.id];break
  }
  case 'wrap-topic':{
   const r=get(command.topicId,'topic');branchUnlocked(r)
   const g=create({...command,parentId:r.parentId,index:idx.members(r.parentId).indexOf(r)})
   r.object.groupId=g.id;r.object.logicalOrder=1;selection=[g.id];break
  }
  case 'remove-branch':{
   const r=get(command.id,'group');branchUnlocked(r)
   const ids=new Set(idx.descendants(r.object.id).map(n=>n.object.id))
   warnings=retireReferences(project,ids)
   project.groups=project.groups.filter(g=>!ids.has(g.id))
   for(const p of project.pages)p.boxes=p.boxes.filter(b=>!ids.has(b.id))
   break
  }
  default:check(false,'INVALID_OPERATION','Unknown logical operation')
 }
 validateHierarchy(project)
 return {selection,...(warnings.length?{warnings}:{})}
}
