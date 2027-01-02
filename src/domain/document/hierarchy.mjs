import {isValidId} from './identity.mjs'
import {guard,diagnostic} from '../shared/diagnostics.mjs'
const check=guard('document.hierarchy')

// Logical relationships are independent of page allocation. The index is
// operation-local and contains references only to the supplied project.
export function hierarchyIndex(project){
 const records=new Map(),children=new Map(),roots=[],pageLocks=new Map(project.pages.map(p=>[p.id,!!p.locked])),lockCache=new Map()
 const add=(object,kind,parentId,pageId)=>{
  const r={object,kind,parentId,pageId,order:kind==='group'?object.order:kind==='topic'?object.logicalOrder:undefined}
  records.set(object.id,r)
  if(parentId){if(!children.has(parentId))children.set(parentId,[]);children.get(parentId).push(r)}
  else roots.push(r)
 }
 for(const g of project.groups||[])add(g,'group',g.parentId??null,null)
 for(const p of project.pages)for(const b of p.boxes){
  add(b,'topic',b.groupId||null,p.id)
  for(const e of b.elements)add(e,'element',b.id,p.id)
 }
 const ordered=list=>list.map((r,i)=>({r,i,rank:r.order??i+1})).sort((a,b)=>a.rank-b.rank||a.i-b.i).map(x=>x.r)
 const members=id=>ordered(id===null?roots:children.get(id)||[])
 const path=id=>{
  const out=[],seen=new Set()
  for(let r=records.get(id);r;r=records.get(r.parentId)){
   check(!seen.has(r.object.id),'INVALID_SCHEMA','Cyclic logical hierarchy',{constraint:'hierarchy-cycle'});seen.add(r.object.id);out.push(r)
  }
  return out.reverse()
 }
 function descendants(id){
  const out=[],stack=[records.get(id)],seen=new Set()
  while(stack.length){
   const r=stack.pop();if(!r)continue
   check(!seen.has(r.object.id),'INVALID_SCHEMA','Cyclic logical hierarchy',{constraint:'hierarchy-cycle'});seen.add(r.object.id)
   out.push(r);stack.push(...members(r.object.id).reverse())
  }
  return out
 }
 const topics=id=>descendants(id).filter(r=>r.kind==='topic')
 function effectiveLock(id){
  const chain=[],seen=new Set();let r=records.get(id)
  while(r&&!lockCache.has(r.object.id)){
   check(!seen.has(r.object.id),'INVALID_SCHEMA','Cyclic logical hierarchy',{constraint:'hierarchy-cycle'})
   seen.add(r.object.id);chain.push(r);r=records.get(r.parentId)
  }
  let value=!!lockCache.get(r?.object.id)
  for(const n of chain.reverse()){value=value||!!n.object.locked||!!pageLocks.get(n.pageId);lockCache.set(n.object.id,value)}
  return !!lockCache.get(id)
 }
 return Object.freeze({records,members,path,descendants,topics,effectiveLock})
}

const groupFields=Object.freeze(['parentId','presentation','locked','label','methodIds','helperRefs'])
const topicFields=Object.freeze(['logicalOrder','methodIds','helperRefs'])
const elementFields=Object.freeze(['methodIds','helperRefs'])
export function logicalFields(o,kind){
 const keys=kind==='group'?groupFields:kind==='topic'?topicFields:elementFields
 return Object.fromEntries(keys.filter(k=>o[k]!==undefined).map(k=>[k,structuredClone(o[k])]))
}
export function hasLogicalFields(project){
 const has=(o,keys)=>keys.some(k=>o[k]!==undefined)
 return (project.groups||[]).some(g=>has(g,groupFields))||project.pages.some(p=>p.boxes.some(b=>has(b,topicFields)||b.elements.some(e=>has(e,elementFields))))
}
export function appendTopicOrder(project,topics){
 if(!hasLogicalFields(project)&&!topics.some(b=>topicFields.some(k=>b[k]!==undefined)||b.elements.some(e=>elementFields.some(k=>e[k]!==undefined))))return
 const idx=hierarchyIndex(project),last=new Map()
 for(const b of topics){
  const owner=b.groupId||null
  if(!last.has(owner))last.set(owner,Math.max(0,...idx.members(owner).map((r,i)=>r.order??i+1)))
  const value=last.get(owner)+1
  check(Number.isFinite(value)&&value>last.get(owner),'INVALID_INPUT','Logical sibling ranks need normalization',{constraint:'sibling-order'})
  b.logicalOrder=value;last.set(owner,value)
 }
}
export function continuationOrder(project,topic){
 if(topic.logicalOrder===undefined)return undefined
 const list=hierarchyIndex(project).members(topic.groupId||null),i=list.findIndex(r=>r.object===topic),after=list[i+1]?.order
 const order=after===undefined?topic.logicalOrder+1:topic.logicalOrder+(after-topic.logicalOrder)/2
 check(Number.isFinite(order)&&order>topic.logicalOrder&&(after===undefined||order<after),'INVALID_INPUT','Logical sibling ranks need normalization before splitting',{constraint:'sibling-order'})
 return order
}
export const academicMethodIdPattern='^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,159}$'
const methodPattern=new RegExp(academicMethodIdPattern)
// Imported 2.1 branches need stable explicit order before placement moves
// their physical fragments. Old flat files keep their untouched fallback.
export function materializeLogicalOrder(project){
 const idx=hierarchyIndex(project)
 for(const id of [null,...(project.groups||[]).map(g=>g.id)]){
  const siblings=idx.members(id)
  if(siblings.every(r=>Number.isFinite(r.order))&&new Set(siblings.map(r=>r.order)).size===siblings.length)continue
  for(const [i,r] of siblings.entries())r.object[r.kind==='group'?'order':'logicalOrder']=i+1
 }
}
export function validateHierarchy(project){
 const idx=hierarchyIndex(project),groups=project.groups||[]
 for(const g of groups){
  check(g.parentId===undefined||typeof g.parentId==='string'&&idx.records.get(g.parentId)?.kind==='group','INVALID_ID','Unknown logical parent',{targetIds:[g.id],constraint:'logical-parent'})
  check(g.order===undefined||Number.isFinite(g.order),'INVALID_INPUT','Invalid logical order',{targetIds:[g.id],constraint:'sibling-order'})
  check(g.locked===undefined||typeof g.locked==='boolean','INVALID_SCHEMA','Invalid logical lock',{targetIds:[g.id],constraint:'logical-lock'})
  check(g.label===undefined||typeof g.label==='string','INVALID_SCHEMA','Invalid logical label',{targetIds:[g.id],constraint:'logical-label'})
  if(g.presentation!==undefined)check(g.presentation&&typeof g.presentation==='object'&&!Array.isArray(g.presentation)&&Object.entries(g.presentation).every(([k,v])=>['headingVisible','borderVisible','compact'].includes(k)&&typeof v==='boolean'),'INVALID_SCHEMA','Invalid logical presentation',{targetIds:[g.id],constraint:'logical-presentation'})
 }
 // Completed ancestor chains are reused, so a long tree is checked in O(N).
 const complete=new Set()
 for(const g of groups){
  const seen=new Set()
  for(let r=idx.records.get(g.id);r&&!complete.has(r.object.id);r=idx.records.get(r.parentId)){
   check(!seen.has(r.object.id),'INVALID_SCHEMA','Cyclic logical hierarchy',{targetIds:[g.id],constraint:'hierarchy-cycle'});seen.add(r.object.id)
  }
  for(const id of seen)complete.add(id)
 }
 for(const {object:o,kind} of idx.records.values()){
  const details={targetIds:[o.id]}
  check(kind==='group'||o.parentId===undefined&&o.presentation===undefined,'INVALID_SCHEMA','Logical parents and presentation belong to a group', {...details,constraint:'logical-owner'})
  check(o.logicalOrder===undefined||kind==='topic'&&Number.isFinite(o.logicalOrder),'INVALID_INPUT','Invalid logical order',{...details,constraint:'sibling-order'})
  if(o.methodIds!==undefined)check(Array.isArray(o.methodIds)&&o.methodIds.every(id=>typeof id==='string'&&methodPattern.test(id))&&new Set(o.methodIds).size===o.methodIds.length,'INVALID_ID','Invalid or duplicate academic method ID',{...details,constraint:'academic-method'})
  if(o.helperRefs!==undefined){
   check(Array.isArray(o.helperRefs),'INVALID_SCHEMA','Invalid helper references',{...details,constraint:'helper-reference'})
   const seen=new Set()
   for(const ref of o.helperRefs){
    check(ref&&typeof ref==='object'&&!Array.isArray(ref)&&Object.keys(ref).every(k=>['targetId','label','unresolved'].includes(k))&&typeof ref.targetId==='string'&&isValidId(ref.targetId)&&!seen.has(ref.targetId)&&(ref.label===undefined||typeof ref.label==='string')&&(ref.unresolved===undefined||ref.unresolved===true),'INVALID_SCHEMA','Invalid or duplicate helper reference',{...details,constraint:'helper-reference'})
    check(ref.unresolved===true||idx.records.has(ref.targetId),'MISSING_TARGET','Unknown helper target',{...details,constraint:'helper-reference'})
    seen.add(ref.targetId)
   }
  }
 }
 return idx
}

// A logical lock supplements, never replaces, the existing physical locks.
export function groupLockIndex(project){
 const groups=new Map((project.groups||[]).map(g=>[g.id,g])),locks=new Map()
 for(const g of groups.values()){
  const chain=[],seen=new Set();let at=g
  while(at&&!locks.has(at.id)&&!seen.has(at.id)){seen.add(at.id);chain.push(at);at=groups.get(at.parentId)}
  let value=!!locks.get(at?.id)
  for(const node of chain.reverse()){value=value||node.locked===true;locks.set(node.id,value)}
 }
 return locks
}
export function logicalGroupLocked(project,id){
 if(!id||!project.groups?.some(g=>g.locked===true))return false
 return !!groupLockIndex(project).get(id)
}
// Group presentation/layout inheritance follows the same parent links, without
// constructing a full topic/element index for a single style query.
export function groupLineage(project,id){
 const groups=project.groups||[],direct=groups.find(g=>g.id===id)
 if(!direct)return []
 if(!direct.parentId)return [direct]
 const map=new Map(groups.map(g=>[g.id,g])),out=[],seen=new Set()
 for(let g=direct;g&&!seen.has(g.id);g=map.get(g.parentId)){seen.add(g.id);out.push(g)}
 return out.reverse()
}
// The foundation carries the branch heading; other content retains its own title.
export function branchHeadingVisible(project,topic){
 return !topic.foundation||project.groups?.find(g=>g.id===topic.groupId)?.presentation?.headingVisible!==false
}
export function helperCaptions(project,object){
 if(!object.helperRefs?.length)return []
 const idx=hierarchyIndex(project)
 return object.helperRefs.map(ref=>{
  if(ref.unresolved)return 'Unresolved helper: '+(ref.label||ref.targetId)
  const target=idx.records.get(ref.targetId),name=target?.object.label||target?.object.title||target?.object.data?.name
  const owner=target?.kind==='element'?idx.records.get(target.parentId)?.object:null
  const locator=[owner?.label||owner?.title,name||target?.object.data?.type||ref.targetId].filter(Boolean).join(' / ')
  return 'See '+(ref.label&&ref.label!==locator?ref.label+' — ':'')+locator
 })
}
// Branch-level helper pointers appear once, on the first canonical content
// box of that branch. Empty plans remain nonprinting.
export function topicHelperCaptions(project,topic){
 const own=helperCaptions(project,topic)
 if(!topic.groupId||!project.groups?.some(g=>g.helperRefs?.length))return own
 const index=hierarchyIndex(project)
 for(const r of index.path(topic.id)){
  if(r.kind==='group'&&r.object.helperRefs?.length&&index.topics(r.object.id)[0]?.object.id===topic.id)
   own.push(...helperCaptions(project,r.object))
 }
 return [...new Set(own)]
}
export const hierarchyLocked=(idx,r)=>idx.effectiveLock(r.object.id)
function recordLocation(idx,r){
 return {id:r.object.id,kind:r.kind,path:idx.path(r.object.id).map(n=>({id:n.object.id,name:n.object.title??n.object.data?.name??'',...(n.object.label?{label:n.object.label}:{})})),pageId:r.pageId,pageIds:r.kind==='group'?[...new Set(idx.topics(r.object.id).map(n=>n.pageId))]:[r.pageId]}
}
export function academicLocations(project){
 const idx=hierarchyIndex(project),methods=new Map()
 for(const r of idx.records.values())for(const methodId of r.object.methodIds||[]){
  if(!methods.has(methodId))methods.set(methodId,[])
  methods.get(methodId).push(recordLocation(idx,r))
 }
 return methods
}
// Helpers can be shared definitions with no independent exam-method ID.
// Resolve their actual locations without expanding the authorized edit scope.
export function referencedLocations(project,ownerIds){
 const idx=hierarchyIndex(project),result=[]
 for(const ownerId of ownerIds)for(const ref of idx.records.get(ownerId)?.object.helperRefs||[]){
  const target=ref.unresolved?null:idx.records.get(ref.targetId)
  result.push({ownerId,targetId:ref.targetId,...(ref.label?{label:ref.label}:{}),...(target?{location:recordLocation(idx,target)}:{unresolved:true})})
 }
 return result
}

// References to deleted targets become explicit unresolved references, never
// silently bind to a later object with the same ID. Caller authorizes the
// reference owners before any mutation; scoped edits can reject outside scope.
export function retireReferences(project,ids,{allowed}={}){
 const removed=new Set(ids),idx=hierarchyIndex(project),changes=[]
 for(const r of idx.records.values()){
  if(removed.has(r.object.id))continue
  const affected=r.object.helperRefs?.filter(ref=>!ref.unresolved&&removed.has(ref.targetId))||[]
  if(!affected.length)continue
  check(!allowed||allowed.has(r.object.id),'UNAUTHORIZED_SCOPE','Removing this target would break a helper outside the authorized selection',{targetIds:[r.object.id],constraint:'helper-reference'})
  check(!hierarchyLocked(idx,r),'LOCKED_TARGET','A protected helper reference would be changed',{targetIds:[r.object.id],constraint:'helper-reference'})
  changes.push({r,affected})
 }
 for(const {r,affected} of changes)for(const ref of affected)ref.unresolved=true
 const warnings=changes.flatMap(({r,affected})=>affected.map(ref=>diagnostic('UNRESOLVED_HELPER','document.hierarchy',{targetIds:[r.object.id,ref.targetId],constraint:'helper-reference'})))
 for(const id of removed)if(idx.records.get(id)?.object.methodIds?.length)warnings.push(diagnostic('ACADEMIC_ASSOCIATION_REMOVED','document.hierarchy',{targetIds:[id],constraint:'academic-method'}))
 return warnings
}
export function subtreeObjectIds(object){
 return [object.id,...(object.boxes||object.elements||[]).flatMap(subtreeObjectIds)]
}
export function remapHelperRefs(object,ids){
 if(object.helperRefs)for(const ref of object.helperRefs)if(!ref.unresolved&&ids.has(ref.targetId))ref.targetId=ids.get(ref.targetId)
}
export function mergeAcademicMetadata(source,destination){
 if(source.methodIds)destination.methodIds=[...new Set([...(destination.methodIds||[]),...source.methodIds])]
 if(source.helperRefs){
  const refs=structuredClone(destination.helperRefs||[])
  for(const ref of source.helperRefs){
   const old=refs.find(r=>r.targetId===ref.targetId)
   if(old)check(old.label===ref.label&&old.unresolved===ref.unresolved,'INVALID_INPUT','Conflicting helper references; reconcile before merging',{constraint:'helper-reference'})
   else refs.push(structuredClone(ref))
  }
  destination.helperRefs=refs
 }
}
