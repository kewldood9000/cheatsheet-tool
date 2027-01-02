import {logicalGroupLocked,groupLineage,hierarchyIndex} from './hierarchy.mjs'

// Explicit project inputs; returned records belong to the supplied snapshot or draft.
export const boxes=project=>project.pages.flatMap(p=>p.boxes)
export const objects=project=>project.pages.flatMap(p=>[p,...p.boxes.flatMap(b=>[b,...b.elements])])
export const find=(project,id)=>objects(project).find(o=>o.id===id)
export const parent=(project,o)=>o?.data?boxes(project).find(b=>b.elements.includes(o)):o?.elements?project.pages.find(p=>p.boxes.includes(o)):null
export const style=(project,o)=>Object.assign({},o?style(project,parent(project,o)):project.style,o?.style)
export const locked=(project,o)=>o&&(o.locked||o.elements&&logicalGroupLocked(project,o.groupId)||locked(project,parent(project,o)))
export const safe=(project,p)=>{let [t,r,b,l]=(project.pages.indexOf(p)%2&&project.even||project.margins).map(x=>96*x);return {x:l,y:t,w:project.width*96-l-r,h:project.height*96-t-b}}
export const targetCount=project=>project.targetPages??project.pages.length
export const excess=project=>project.pages.length-targetCount(project)
export const groupFor=(project,b)=>b?.groupId?project.groups?.find(g=>g.id===b.groupId):null
export const siblings=(project,o)=>o.boxes?project.pages:o.elements?parent(project,o).boxes:parent(project,o).elements
export const layoutDefaults=Object.freeze({columns:0,behavior:'Flexible',inside:0,columnGap:0,density:'Standard',order:'Auto',span:true,balance:'Sequential',reduce:false})
export function layoutOf(project,o){
 return Object.assign({},layoutDefaults,project.layout,o?.elements?parent(project,o)?.layout:null,...(o?.elements&&o.groupId?groupLineage(project,o.groupId).map(g=>g.layout):[]),o?.layout)
}
// Build once per operation. Index records remain private to the caller's draft.
export function visitDocument(project,visit){
 for(const p of project.pages){
  visit(p,null,p,'page')
  for(const b of p.boxes){
   visit(b,p,p,'topic')
   for(const e of b.elements)visit(e,b,p,'element')
  }
 }
}
export function documentIndex(project){
 const index=new Map()
 visitDocument(project,(object,parent,page,kind)=>index.set(object.id,{object,parent,kind}))
 return index
}

// Selection classification is domain policy; UI captions stay in the adapter.
export function resolveSelection(project,ids){
 const targets=ids.map(id=>find(project,id)||project.groups?.find(g=>g.id===id)),o=targets[0],multi=targets.length>1,branch=!!o&&project.groups?.includes(o)
 const kind=!targets.length?'document':targets.some(t=>!t)||multi&&targets.some(t=>project.groups?.includes(t))?'missing':multi?'multiple':branch?'branch':o.boxes?'page':o.elements?o.groupId&&!o.foundation?'sub-box':'topic':'element'
 const page=o&&(branch?project.pages.find(p=>p.id===hierarchyIndex(project).topics(o.id)[0]?.pageId):o.boxes?o:o.elements?parent(project,o):parent(project,parent(project,o)))
 return {kind,targets,page}
}
