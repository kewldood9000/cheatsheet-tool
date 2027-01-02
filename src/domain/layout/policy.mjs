import {visitDocument,targetCount,groupFor} from '../document/queries.mjs'
import {groupLockIndex,hierarchyIndex} from '../document/hierarchy.mjs'

import {layoutFits} from '../geometry/rectangles.mjs'
import {guard,diagnostic} from '../shared/diagnostics.mjs'
const check=guard('layout.scope')

export function layoutIndex(project){
 const records=new Map(),groupLocks=groupLockIndex(project)
 visitDocument(project,(o,parent,page,kind)=>{
  const inherited=parent?records.get(parent.id):null
  records.set(o.id,{o,kind:kind==='topic'?'box':kind,page,parent,s:{...inherited?.s||project.style,...o.style},locked:!!(inherited?.locked||o.locked||kind==='topic'&&groupLocks.get(o.groupId))})
 })
 return records
}
export function layoutPermissions(record){
 const o=record.o,locked=record.locked
 return {locked,move:!locked&&!o.manual&&!o.positionLock,resize:!locked&&!o.manual&&!o.sizeLock,format:!locked&&!o.manual}
}
export function layoutStable(value){
 if(Array.isArray(value))return value.map(layoutStable)
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,layoutStable(value[k])]))
 return value
}
export const layoutKey=value=>JSON.stringify(layoutStable(value))
export function layoutWithout(o,...keys){return Object.fromEntries(Object.entries(o).filter(([k])=>!keys.includes(k)))}
export function layoutContentRecord(o){
 const r=layoutWithout(o,'x','y','w','h','style','elements','fitted')
 if(o.data?.type==='table')r.data=layoutWithout(o.data,'widths')
 return r
}
export const fixedGeometry=o=>o?.positionLock||o?.sizeLock||o?.manual
export const pinned=o=>!!(o.locked||fixedGeometry(o))
export const anchored=b=>pinned(b)||b.elements.some(pinned)
export const fillDefaults=Object.freeze({text:true,formula:true,spacing:true,boost:2,goal:98})
export function autoOptions(project){
 return {gap:0,minimum:project.style.minimum,target:targetCount(project),...fillDefaults}
}
// Constraints shared by every automatic-tool settings action. Empty form
// inputs are a presentation concern; numerical and allocation limits are not.
export function automaticLimitProblem(project,mode,v){
 if(mode==='fill'){
  if(!v.text&&!v.formula)return diagnostic('FILL_CHANNEL_REQUIRED','layout.limits',{constraint:'expandable-type-channel'})
  if(v.boost<.1||v.boost>12||v.goal<1||v.goal>100)return diagnostic('FILL_LIMITS','layout.limits',{constraint:'fill-boost-utilization'})
 }else{
  if(v.gap<0||v.gap>24||v.minimum<project.style.minimum||v.minimum>100)return diagnostic('COMPRESSION_LIMITS','layout.limits',{constraint:'gap-minimum-points'})
  if('target' in v&&(!Number.isInteger(v.target)||v.target<1||v.target>project.pages.length))return diagnostic('PAGE_ALLOCATION','layout.limits',{constraint:'page-allocation'})
 }
 return null
}
export function autoScope(project,kind,ids){
 const index=layoutIndex(project),logical=kind==='branch'?hierarchyIndex(project):null
 if(logical)check(ids.length===1&&logical.records.get(ids[0])?.kind==='group','INVALID_SELECTION','Choose an existing branch.')
 const roots=kind==='document'?project.pages:logical?logical.topics(ids[0]).map(r=>r.object):ids.map(id=>index.get(id)?.o)
 check(roots.length&&roots.every(Boolean),'INVALID_SELECTION','Choose an existing target.')
 const items=roots[0].data?roots:[]
 const topics=items.length?[]:roots.flatMap(o=>o.boxes||[o])
 const pageIds=new Set(roots.map(t=>index.get(t.id).page.id))
 const pages=roots[0].boxes?roots:project.pages.filter(p=>pageIds.has(p.id))
 const editable=o=>{const p=layoutPermissions(index.get(o.id));return p.move&&p.resize&&p.format}
 const mutable=items.length?items.filter(editable):topics.filter(b=>editable(b)&&!anchored(b))
 const idsInScope=new Set([...roots,...topics,...topics.flatMap(b=>b.elements)].map(o=>o.id))
 return {kind,roots,items,topics,pages,mutable,idsInScope,global:kind==='document',container:!!roots[0].boxes}
}
export function tableChoices(e,mode){
 const d=e.data
 if(d.type!=='table'||mode==='pack'&&d.widths?.length)return [e]
 const rows=[d.headers,...d.rows],n=Math.max(...rows.map(r=>r.length))
 if(n<2)return [e]
 const weights=Array.from({length:n},(_,i)=>Math.sqrt(Math.max(2,...rows.map(r=>String(r[i]??'').length))))
 const widths=weights.map(x=>Math.floor(1000*x/sum(weights))/10)
 return [e,{...e,data:{...d,widths}}]
}
export function problems(scope,warnings){
 return warnings.filter(([id,m])=>scope.idsInScope.has(id)&&!['Small heading','Below minimum font','Empty topic'].includes(m))
}
export function place(o,a,used,g,vertical=false){
 let xs=[a.x,...used.map(u=>u.x+u.w+g)],ys=[a.y,...used.map(u=>u.y+u.h+g)]
 for(let arr of [xs,ys])arr.sort((x,y)=>x-y)
 for(let i of vertical?xs:ys)for(let j of vertical?ys:xs){
 let r={...o,x:vertical?i:j,y:vertical?j:i}
 if(layoutFits(r,a,used,g))return r
 }}
export function groupLabel(project,b){
 const g=groupFor(project,b)
 return [b.label||g?.label||g?.reference,b.title].filter(Boolean).join(' · ')
}
export const automaticColumns=Object.freeze({Readable:1,Balanced:2,Dense:3,'Maximum Density':4,Manual:0})
export const sum=a=>a.reduce((x,y)=>x+y,0)
