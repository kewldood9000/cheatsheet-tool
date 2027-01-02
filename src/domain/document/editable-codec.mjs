import {isValidId} from './identity.mjs'
import {dataFields,imported} from './content.mjs'
import {boxes,find,parent,safe,targetCount} from './queries.mjs'
import {normalizeProjectDraft} from './validation.mjs'
import {documentKey,revisionKey,stableJson} from './revision.mjs'
import {adjustment} from '../typography/points.mjs'
import {guard} from '../shared/diagnostics.mjs'
import {hasLogicalFields,logicalFields} from './hierarchy.mjs'
import {exportGrouped} from './grouped-codec.mjs'
const check=guard('editable.decode')

export const revisionOperations=Object.freeze({
 addTopic:'pageId, topic {id,title,elements}',updateTopic:'topicId, changes {title or section}',removeTopic:'topicId',
 addElement:'topicId, element {id,type,...}',updateElement:'elementId, changes {only changed data fields}',removeElement:'elementId',
 moveElement:'elementId, topicId, optional index',moveTopic:'topicId, pageId, optional section and index',
 updateFormatting:'targetId, changes {style fields}',updateLayout:'targetId, changes {x,y,w,h or columns,inside,columnGap}'
})

// Renderer-dependent metrics and warnings are supplied by the caller; the codec
// never queries a live renderer or session and returns detached exchange data.
export function exportSheet(project,{full=true,embed=false,metrics={},warnings=[]}={}){
 if(!full&&hasLogicalFields(project))return exportGrouped(project,undefined,{coordinateFree:true})
 const {pages,...settings}=project
 const sum=a=>a.reduce((x,y)=>x+y,0)
 const capacity=sum(pages.map(p=>safe(project,p).w*safe(project,p).h)),occupied=sum(boxes(project).map(b=>b.w*b.h))
 const fraction=Math.min(1,occupied/capacity)
 const topics=pages.flatMap(p=>p.boxes.map(b=>{
  const {elements,id,title,...placement}=b
  return {id,title,...(full?{pageId:p.id,placement}:{}),elements:elements.map(e=>{
   const {data,id,...placement}=e
   const d=dataFields(data)
   if(full&&!embed&&d.src){delete d.src;d.assetId=id}
   return {id,...d,...(full?{placement}:{})}
  })}
 }))
 const basic={schemaVersion:'1.0',document:{title:project.title,subject:project.subject,requestedPages:targetCount(project)},topics}
 if(!full)return structuredClone(basic)
 return structuredClone({...basic,fileType:'editable',appVersion:'3.0',documentId:documentKey(project),baseRevision:revisionKey(project),settings,
  pages:pages.map(({boxes,...rest})=>rest),layoutSummary:{averagePageUtilization:fraction,estimatedFreeSpace:1-fraction,adjustments:adjustment(project),targetPages:targetCount(project),currentPages:pages.length,...metrics,warnings},
  revisionOperations})
}

export function restoreSheet(input){
 const file=structuredClone(input)
 check(file.schemaVersion==='1.0'&&file.settings&&Array.isArray(file.pages),'INVALID_SCHEMA','Invalid editable document')
 const project={...file.settings,pages:file.pages.map(p=>({...p,boxes:[]}))}
 for(const t of file.topics){
  const p=project.pages.find(p=>p.id===t.pageId)
  check(p,'MISSING_TARGET','Unknown page '+t.pageId)
  p.boxes.push({...t.placement,id:t.id,title:t.title,elements:t.elements.map(e=>{
   check(!e.assetId||e.src,'INVALID_SCHEMA','This file references external image data. Reopen the original project to apply edits.')
   const data=imported(dataFields(e))
   return {...e.placement,id:e.id,data:{...data,id:e.id}}
  })})
 }
 return normalizeProjectDraft(project)
}

export function fullChanges(project,file){
 const ops=[],seen=new Set()
 const logical=hasLogicalFields(project)
 // Editable revisions are not authority to change relationships or academic
 // links. Explicit logical commands own those mutations. Legacy files remain
 // valid as before; full restoration preserves the optional native fields.
 if(logical||file.settings?.groups?.some(g=>Object.keys(logicalFields(g,'group')).length)){
  check(stableJson(file.settings?.groups)===stableJson(project.groups),'UNAUTHORIZED_SCOPE','Use logical branch commands to change the hierarchy',{constraint:'logical-revision'})
 }
 function associations(o,placement,kind){
  const a=logicalFields(o||{},kind),b=logicalFields(placement||{},kind)
  check(stableJson(a)===stableJson(b),'UNAUTHORIZED_SCOPE','Use explicit academic or logical commands to change associations',{constraint:'logical-revision'})
  if(kind==='topic'&&(o?.groupId||placement?.groupId))check(o?.groupId===placement?.groupId,'UNAUTHORIZED_SCOPE','Use logical branch commands to change ownership',{constraint:'logical-revision'})
 }
 function placement(o,p){
  if(!p)return
  const geo=Object.fromEntries(['x','y','w','h'].filter(k=>k in p&&p[k]!==o[k]).map(k=>[k,p[k]]))
  if(Object.keys(geo).length)ops.push({operation:'updateLayout',targetId:o.id,changes:geo})
  const formatting=Object.fromEntries(Object.entries(p.style||{}).filter(([k,v])=>o.style[k]!==v))
  if(Object.keys(formatting).length)ops.push({operation:'updateFormatting',targetId:o.id,changes:formatting})
 }
 function rememberId(id){check(isValidId(id)&&!seen.has(id),'INVALID_ID','Invalid or duplicate ID '+id);seen.add(id)}
 for(const t of file.topics){
  rememberId(t.id)
  const b=find(project,t.id)
  if(logical||Object.keys(logicalFields(t.placement||{},'topic')).length)associations(b,t.placement,'topic')
  if(!b)ops.push({operation:'addTopic',pageId:t.pageId,topic:{id:t.id,title:t.title,elements:[]}})
  else{
   check(b.elements,'MISSING_TARGET','ID is not a topic '+t.id)
   placement(b,t.placement)
   if(t.placement?.section!==undefined&&t.placement.section!==b.section)ops.push({operation:'updateTopic',topicId:t.id,changes:{section:t.placement.section}})
   if(t.title!==undefined&&t.title!==b.title)ops.push({operation:'updateTopic',topicId:t.id,changes:{title:t.title}})
   if(t.pageId&&parent(project,b).id!==t.pageId)ops.push({operation:'moveTopic',topicId:t.id,pageId:t.pageId})
  }
  for(const d of t.elements){
   rememberId(d.id)
   const e=find(project,d.id),data=dataFields(d)
   associations(e,d.placement,'element')
   if(!e){ops.push({operation:'addElement',topicId:t.id,element:{id:d.id,...data}});continue}
   check(e.data?.type===d.type,'INVALID_SCHEMA','Element type mismatch '+d.id)
   placement(e,d.placement)
   if(parent(project,e).id!==t.id)ops.push({operation:'moveElement',elementId:d.id,topicId:t.id})
   const changes=Object.fromEntries(Object.entries(data).filter(([k,v])=>stableJson(e.data[k])!==stableJson(v)))
   if(Object.keys(changes).length)ops.push({operation:'updateElement',elementId:d.id,changes})
  }
 }
 return ops
}
