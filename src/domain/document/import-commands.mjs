import {fresh,box,page,element} from './defaults.mjs'
import {dataFields,imported} from './content.mjs'
import {objects,boxes,find,parent,locked,siblings,style} from './queries.mjs'
import {applyPreset} from './presets.mjs'
import {isGrouped,validateV2} from './grouped-codec.mjs'
import {hierarchyIndex,logicalFields,logicalGroupLocked,materializeLogicalOrder,remapHelperRefs} from './hierarchy.mjs'
import {normalizeProjectDraft} from './validation.mjs'
import {layoutIndex,layoutKey,layoutWithout} from '../layout/policy.mjs'
import {guard} from '../shared/diagnostics.mjs'
const check=guard('import.apply')

// Import commands operate only on caller-owned candidates. IDs and measured
// geometry are explicit inputs, independent of UI selection or browser APIs.
export function prepareLegacyImport(project,source,a,mode,opts,{uid,room,measure}){
 let p=find(project,opts.pageId)||project.pages[0],target=find(project,opts.topicId),added=[]
 if(opts.where&&mode!=='New document'){
  const dest=find(project,opts.where)
  if(dest?.boxes)p=dest;else if(dest?.elements){target=dest;p=parent(project,dest)}
 }
 if(mode==='New document'){
  const v=a.document||{}
  project={...fresh(uid),style:{...source.style},mode:source.mode,width:source.width,height:source.height,margins:source.margins,even:source.even,duplex:false,layout:structuredClone(source.layout),view:structuredClone(source.view),title:v.title||'Imported study sheet',subject:v.subject||'',pages:Array.from({length:v.requestedPages||source.targetPages||source.pages.length},()=>page(uid))}
  p=project.pages[0]
  if(opts.preset)applyPreset(project,opts.preset)
 }
 const ids=new Set(objects(project).map(o=>o.id))
 const unique=id=>{
  if(ids.has(id)&&['Append','Selected page','Selected topic'].includes(mode))id=uid()
  check(!ids.has(id),'INVALID_ID','ID already present: '+id+'. Use Update by ID or change the identifier.',{targetIds:[id],constraint:'unique-id'});ids.add(id);return id
 }
 for(const t of a.topics){
  const {elements,...meta}=t
  let b=mode==='Selected topic'?target:mode==='Update by ID'?find(project,t.id):null
  if(mode==='Selected topic')check(b,'INVALID_SELECTION','Select a topic first')
  if(!b){
   b={...box(uid),id:unique(t.id),title:t.title,meta};b.meta.id=b.id
   if(opts.preset&&mode!=='New document'){b.layout=structuredClone(opts.preset.layout);b.style=structuredClone(opts.preset.style)}
   if(opts.section)b.section=opts.section;p.boxes.push(b);added.push(b)
  }else{check(b.elements&&!locked(project,b),'LOCKED_TARGET','Locked or incompatible topic');if(mode==='Update by ID'){b.title=t.title;b.meta=meta}}
  for(const d of elements){
   const existing=mode==='Update by ID'&&b.elements.find(x=>x.id===d.id)
   if(existing){check(!existing.locked&&existing.data.type===d.type,'LOCKED_TARGET','Locked element or type mismatch '+d.id);existing.data={...existing.data,...d}}
   else{
    const e={...element(uid,d.type),id:unique(d.id),data:imported(d)};e.data.id=e.id
    if(!added.includes(b)&&mode==='Update by ID'){e.y=Math.max(0,...b.elements.map(x=>x.y+x.h+style(project,b).spacing));e.w=room(b,project).w;e.h=measure(e,style(project,b),project).h}
    b.elements.push(e)
   }
  }
 }
 normalizeProjectDraft(project)
 return {project,p,target,added}
}

function setGeometry(o,input,existing){
 for(const k of ['x','y','w','h','manual','locked','positionLock','sizeLock','vertical','boxed','role','foundation','resize','label']){
  if(input[k]===undefined)continue
  if(existing&&(['x','y'].includes(k)&&o.positionLock||['w','h'].includes(k)&&o.sizeLock))check(input[k]===o[k],'LOCKED_TARGET','Locked geometry '+o.id,{targetIds:[o.id],constraint:'geometry-lock'})
  o[k]=input[k]
 }
 if(input.style)Object.assign(o.style,input.style)
 if(input.layout)o.layout={...o.layout,...input.layout}
}

export function prepareGroupedImport(project,a,mode,uid){
 validateV2(a)
 check(['New document','Append','Update by ID'].includes(mode),'INVALID_OPERATION','Choose New document, Append or Update by ID for groups.')
 const v=a.document||{},update=mode==='Update by ID',empty=!project.groups?.length&&!boxes(project).length
 if(mode==='New document'){
  project=fresh(uid)
  for(const k of ['title','subject','width','height','margins','layout','adjustments'])if(v[k]!==undefined)project[k]=structuredClone(v[k])
  Object.assign(project.style,v.style)
  project.pages=Array.from({length:v.requestedPages||1},()=>page(uid))
 }
 project.groups??=[]
 const freshBoxes=[],newElements=[],reserved=new Set([...objects(project),...project.groups].map(o=>o.id))
 function reserve(id){check(!reserved.has(id),'INVALID_ID','ID already in use or wrong parent: '+id);reserved.add(id)}
 const getPage=n=>{
  if(n>project.pages.length)project.targetPages??=project.pages.length
  while(n>project.pages.length)project.pages.push(page(uid))
  return project.pages[n-1]
 }
 const specs=a.schemaVersion==='2.1'?a.groups:[...a.groups].sort((a,b)=>(a.order||0)-(b.order||0))
 for(const {boxes:list,...spec} of specs){
  let g=update&&project.groups.find(t=>t.id===spec.id)
  if(!g){reserve(spec.id);g=structuredClone(spec);project.groups.push(g)}
  else{
   check(!logicalGroupLocked(project,g.id),'LOCKED_TARGET','Logical branch is locked',{constraint:'logical-lock'})
   check(spec.parentId===undefined||spec.parentId===g.parentId,'UNAUTHORIZED_SCOPE','Use a logical branch command to change parentage',{constraint:'logical-parent'})
   check(spec.locked===undefined||spec.locked===g.locked,'UNAUTHORIZED_SCOPE','Use branch settings to change a logical lock',{constraint:'logical-lock'})
   const divider={...g.divider,...spec.divider},layout={...g.layout,...spec.layout};Object.assign(g,spec,{divider,layout})
  }
  for(const input of list){
   let b=update&&find(project,input.id),existing=!!b
   if(b?.elements&&!b.groupId&&spec.id===('g_'+b.id).slice(0,100))b.groupId=spec.id
   if(b){
    check(b.elements&&b.groupId===g.id&&!locked(project,b),'LOCKED_TARGET','Wrong group or locked box '+input.id)
    if(input.page&&parent(project,b)!==getPage(input.page)){
     check(!b.positionLock,'LOCKED_TARGET','Page locked '+b.id);siblings(project,b).splice(siblings(project,b).indexOf(b),1);getPage(input.page).boxes.push(b)
    }
   }else{
    reserve(input.id);b={...box(uid),id:input.id,groupId:g.id};getPage(input.page||g.preferredPage||1).boxes.push(b);freshBoxes.push([b,input])
   }
   b.title=input.title;setGeometry(b,input,existing);Object.assign(b,logicalFields(input,'topic'))
   for(const d of input.elements){
    let e=update&&find(project,d.id)
    if(e){check(e.data?.type===d.type&&parent(project,e)===b&&!locked(project,e),'LOCKED_TARGET','Wrong parent, type or locked element '+d.id);Object.assign(e.data,dataFields(d));setGeometry(e,d,true)}
    else{reserve(d.id);e={...element(uid,d.type),id:d.id,data:imported({...dataFields(d),id:d.id})};setGeometry(e,d,false);b.elements.push(e);newElements.push([b,e,d])}
    Object.assign(e,logicalFields(d,'element'))
   }
  }
 }
 if(a.schemaVersion==='2.1'&&(mode==='New document'||empty))materializeLogicalOrder(project)
 normalizeProjectDraft(project)
 return {project,freshBoxes,newElements}
}

// Stage supplemental content independently of every existing page. Incoming
// group hints cannot override the user's append/fill placement choice.
export function stageSupplement(project,data,opts,uid){
 const a=structuredClone(data)
 check(project.pages.some(p=>!p.locked),'LOCKED_TARGET','Unlock a page before importing supplemental content.')
 const stage=page(uid),staged={...project,pages:[stage],groups:[],targetPages:1}
 if(isGrouped(a)){
  for(const g of a.groups){
   delete g.preferredPage
   for(const b of g.boxes){
    delete b.page;delete b.x;delete b.y
    if(opts.preset){b.style={...opts.preset.style,...b.style};b.layout={...opts.preset.layout,...b.layout}}
    if(opts.section)b.section=opts.section
   }
  }
 }else for(const t of a.topics){
  const {elements,...meta}=t,b={...box(uid),title:t.title,id:t.id,meta,section:opts.section||''}
  if(opts.preset){b.layout=structuredClone(opts.preset.layout);b.style=structuredClone(opts.preset.style)}
  b.elements=elements.map(d=>({...element(uid,d.type),id:d.id,data:imported(d)}));stage.boxes.push(b)
 }
 return {a,staged,stage}
}

export function reserveSupplement(project,staged,uid,{allowPlanned=false}={}){
 const incoming=boxes(staged),groups=staged.groups
 check(incoming.length||allowPlanned&&groups.length,'NO_CHANGES','There are no boxes to import.')
 const taken=new Set([...objects(project),...(project.groups||[])].map(o=>o.id))
 if(allowPlanned){
  const roots=hierarchyIndex(project).members(null)
  let rank=Math.max(0,...roots.map((r,i)=>r.order??i+1))
  for(const r of hierarchyIndex(staged).members(null))r.object[r.kind==='group'?'order':'logicalOrder']=++rank
 }
 function unique(id){while(taken.has(id))id=uid();taken.add(id);return id}
 const map=new Map()
 for(const g of groups){const id=g.id;g.id=unique(id);map.set(id,g.id)}
 for(const g of groups)if(g.parentId)g.parentId=map.get(g.parentId)
 if(groups.length)(project.groups??=[]).push(...groups)
 for(const b of incoming){
  if(b.groupId)b.groupId=map.get(b.groupId)
  const old=b.id;b.id=unique(b.id);map.set(old,b.id);if(b.meta)b.meta.id=b.id
  for(const e of b.elements){const old=e.id;e.id=unique(e.id);map.set(old,e.id);e.data.id=e.id}
 }
 for(const o of [...groups,...incoming.flatMap(b=>[b,...b.elements])])remapHelperRefs(o,map)
 return incoming
}

export function assertSupplementPreserved(source,project){
 const existing=layoutIndex(project)
 for(const [id,previous] of layoutIndex(source)){
  const next=existing.get(id);check(next,'PROTECTED_CONTENT','Supplemental import removed existing content.',{targetIds:[id],constraint:'existing-content'})
  const record=o=>previous.kind==='page'?layoutWithout(o,'boxes'):o
  check(layoutKey(record(previous.o))===layoutKey(record(next.o))&&previous.page.id===next.page.id,'PROTECTED_CONTENT','Supplemental import changed existing content.',{targetIds:[id],constraint:'existing-content'})
 }
}
