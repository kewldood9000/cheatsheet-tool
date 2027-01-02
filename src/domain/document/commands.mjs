import {documentIndex,find,boxes,objects,locked,siblings,targetCount,excess} from './queries.mjs'
import {guard,failure} from '../shared/diagnostics.mjs'
import {applyHierarchyCommand,hierarchyCommandTypes} from './hierarchy-commands.mjs'
import {retireReferences,subtreeObjectIds,logicalGroupLocked,logicalFields} from './hierarchy.mjs'
const check=guard('document.command')

function record(project,id){
 const r=documentIndex(project).get(id)
 check(r,'MISSING_TARGET','Unknown document object '+id)
 return r
}

// Pure document commands. Measured geometry and rendering are separate ports
// used by application operations instead of this structural dispatcher.
export function applyStructuralCommand(draft,command){
 if(hierarchyCommandTypes.includes(command.type))return applyHierarchyCommand(draft,command)
 switch(command.type){
  case 'insert-page': {
   const {object:active,kind}=record(draft,command.activePageId)
   check(kind==='page'&&!locked(draft,active),'LOCKED_TARGET','Select an unlocked topic first')
   const page=structuredClone(command.page)
   check(page&&Array.isArray(page.boxes),'INVALID_SCHEMA','Invalid page')
   if(draft.targetPages)draft.pages.splice(draft.targetPages++,0,page)
   else draft.pages.push(page)
   return {selection:[page.id]}
  }
  case 'remove': {
   check(Array.isArray(command.ids)&&new Set(command.ids).size===command.ids.length,'INVALID_SELECTION','Invalid selection')
   // Validate the explicit scope before making any change.
   for(const id of command.ids)record(draft,id)
   const warnings=[]
   for(const id of command.ids){
    const o=find(draft,id)
    check(o,'INVALID_SELECTION','Overlapping removal scope')
    if(locked(draft,o)||o.boxes&&draft.pages.length===1)continue
    if(o.boxes&&o.boxes.some(b=>logicalGroupLocked(draft,b.groupId)))check(false,'LOCKED_TARGET','Page contains a locked branch',{constraint:'logical-lock'})
    warnings.push(...retireReferences(draft,subtreeObjectIds(o)))
    const list=siblings(draft,o)
    list.splice(list.indexOf(o),1)
    if(o.boxes&&draft.targetPages>=draft.pages.length)delete draft.targetPages
   }
   return {selection:[],...(warnings.length?{warnings}:{})}
  }
  case 'reorder': {
   const {object:o}=record(draft,command.id),list=siblings(draft,o),i=list.indexOf(o)
   check(['earlier','later','front','back'].includes(command.direction),'INVALID_OPERATION','Invalid ordering direction')
   if(locked(draft,o))return {}
   const to=command.direction==='front'?list.length-1:command.direction==='back'?0:i+(command.direction==='earlier'?-1:1)
   if(to>=0&&to<list.length){list.splice(i,1);list.splice(to,0,o)}
   return {}
  }
  case 'set-box-group': {
   const {object:topic,kind}=record(draft,command.id)
   check(kind==='topic','INVALID_SELECTION','Select a topic')
   const {label,groupId,foundation}=command.values
   check(!groupId||draft.groups?.some(g=>g.id===groupId),'MISSING_TARGET','Unknown group '+groupId)
   check(!logicalGroupLocked(draft,topic.groupId)&&!logicalGroupLocked(draft,groupId),'LOCKED_TARGET','Logical branch is locked',{constraint:'logical-lock'})
   const structuredGroup=id=>Object.keys(logicalFields(draft.groups?.find(g=>g.id===id)||{},'group')).length>0
   if((topic.groupId||null)!==(groupId||null)&&(topic.logicalOrder!==undefined||structuredGroup(topic.groupId)||structuredGroup(groupId)))check(false,'INVALID_OPERATION','Use the logical reparent command to change ownership',{constraint:'logical-parent'})
   // Legacy Box settings clears any previous foundation, even if it is locked.
   if(foundation&&groupId)boxes(draft).filter(t=>t.groupId===groupId).forEach(t=>t.foundation=false)
   Object.assign(topic,{label,groupId,foundation})
   return {}
  }
  case 'set-group': {
   const {id,create,ids,title,reference,order,inside,divider}=command
   const item=create?{id}:draft.groups?.find(g=>g.id===id)
   check(item,'MISSING_TARGET','Unknown group '+id)
   check(create||!logicalGroupLocked(draft,id),'LOCKED_TARGET','Logical branch is locked',{constraint:'logical-lock'})
   const members=create?ids.map(target=>record(draft,target)):[]
   check(!create||members.length&&members.every(r=>r.kind==='topic'&&!locked(draft,r.object)),'LOCKED_TARGET','Select unlocked topics')
   check(!create||members.every(r=>r.object.logicalOrder===undefined&&!Object.keys(logicalFields(draft.groups?.find(g=>g.id===r.object.groupId)||{},'group')).length),'INVALID_OPERATION','Use the logical branch command to regroup structured topics',{constraint:'logical-parent'})
   if(create)check(!draft.groups?.some(g=>g.id===id),'INVALID_ID','Invalid group '+id)
   Object.assign(item,{title,reference,order,layout:{...item.layout,inside},divider:structuredClone(divider)})
   if(create){
    ;(draft.groups??=[]).push(item)
    members.forEach(({object},i)=>{object.groupId=id;object.foundation=i===0})
   }
   return {}
  }
  case 'remove-empty-placeholders': {
   // Preserve legacy behavior: an empty placeholder is removable even if locked.
   // Content or drawing-bearing pages are never dropped by this action.
   draft.pages=draft.pages.filter((p,i)=>i<targetCount(draft)||p.boxes.length||p.ink?.length)
   if(!excess(draft))delete draft.targetPages
   return {}
  }
  case 'replace-text': {
   const {from,to}=command
   check(typeof from==='string'&&from.length&&typeof to==='string','INVALID_INPUT','Enter text to replace')
   const replace=x=>Array.isArray(x)?x.map(replace):typeof x==='string'?x.split(from).join(to):x
   for(const o of objects(draft))if(!locked(draft,o)){
    if(o.title)o.title=replace(o.title)
    if(o.data)for(const key of Object.keys(o.data))if(!['src','type','id'].includes(key))o.data[key]=replace(o.data[key])
   }
   return {}
  }
  case 'assign-section': {
   check(typeof command.name==='string','INVALID_INPUT','Invalid section')
   const topics=command.ids.map(id=>record(draft,id))
   check(topics.every(r=>r.kind==='topic'&&!locked(draft,r.object)),'LOCKED_TARGET','Select unlocked topics')
   for(const {object} of topics)object.section=command.name.trim()
   return {}
  }
  case 'reset-overrides': {
   const {object}=record(draft,command.id)
   object.style={}
   return {}
  }
  case 'align': {
   const {direction,ids}=command
   check(['Left','Top','Space X','Space Y'].includes(direction)&&ids.length,'INVALID_OPERATION','Invalid alignment')
   const axis=['Left','Space X'].includes(direction)?'x':'y',size=axis==='x'?'w':'h'
   const items=ids.map(id=>record(draft,id).object).sort((a,b)=>a[axis]-b[axis]),first=items[0],last=items.at(-1)
   let x=first[axis];const gap=items.length===1?0:(last[axis]+last[size]-x-items.reduce((n,o)=>n+o[size],0))/(items.length-1)
   for(const o of items){if(!locked(draft,o))o[axis]=x;if(direction.startsWith('Space'))x+=gap+o[size]}
   return {}
  }
  default:throw failure('INVALID_OPERATION','document.command','Unsupported structural command '+command.type)
 }
}
