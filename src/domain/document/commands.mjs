import {check} from './identity.mjs'
import {documentIndex,find,boxes,locked,siblings,targetCount,excess} from './queries.mjs'

function record(project,id){
 const r=documentIndex(project).get(id)
 check(r,'Unknown document object '+id)
 return r
}

// Structural operations only; measured geometry and live interaction remain
// on their registered legacy paths until Phases 3-4.
export function applyStructuralCommand(draft,command){
 switch(command.type){
  case 'insert-page': {
   const {object:active,kind}=record(draft,command.activePageId)
   check(kind==='page'&&!locked(draft,active),'Select an unlocked topic first')
   const page=structuredClone(command.page)
   check(page&&Array.isArray(page.boxes),'Invalid page')
   if(draft.targetPages)draft.pages.splice(draft.targetPages++,0,page)
   else draft.pages.push(page)
   return {selection:[page.id]}
  }
  case 'remove': {
   check(Array.isArray(command.ids)&&new Set(command.ids).size===command.ids.length,'Invalid selection')
   // Validate the explicit scope before making any change.
   for(const id of command.ids)record(draft,id)
   for(const id of command.ids){
    const o=find(draft,id)
    check(o,'Overlapping removal scope')
    if(locked(draft,o)||o.boxes&&draft.pages.length===1)continue
    const list=siblings(draft,o)
    list.splice(list.indexOf(o),1)
    if(o.boxes&&draft.targetPages>=draft.pages.length)delete draft.targetPages
   }
   return {selection:[]}
  }
  case 'reorder': {
   const {object:o}=record(draft,command.id),list=siblings(draft,o),i=list.indexOf(o)
   check(['earlier','later','front','back'].includes(command.direction),'Invalid ordering direction')
   if(locked(draft,o))return {}
   const to=command.direction==='front'?list.length-1:command.direction==='back'?0:i+(command.direction==='earlier'?-1:1)
   if(to>=0&&to<list.length){list.splice(i,1);list.splice(to,0,o)}
   return {}
  }
  case 'set-box-group': {
   const {object:topic,kind}=record(draft,command.id)
   check(kind==='topic','Select a topic')
   const {label,groupId,foundation}=command.values
   check(!groupId||draft.groups?.some(g=>g.id===groupId),'Unknown group '+groupId)
   // Legacy Box settings clears any previous foundation, even if it is locked.
   if(foundation&&groupId)boxes(draft).filter(t=>t.groupId===groupId).forEach(t=>t.foundation=false)
   Object.assign(topic,{label,groupId,foundation})
   return {}
  }
  case 'set-group': {
   const {id,create,ids,title,reference,order,inside,divider}=command
   const item=create?{id}:draft.groups?.find(g=>g.id===id)
   check(item,'Unknown group '+id)
   const members=create?ids.map(target=>record(draft,target)):[]
   check(!create||members.length&&members.every(r=>r.kind==='topic'&&!locked(draft,r.object)),'Select unlocked topics')
   if(create)check(!draft.groups?.some(g=>g.id===id),'Invalid group '+id)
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
  default:throw Error('Unsupported structural command '+command.type)
 }
}
