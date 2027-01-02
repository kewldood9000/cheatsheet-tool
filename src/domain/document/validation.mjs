import {isValidId} from './identity.mjs'
import {validateData,imported} from './content.mjs'
import {baseStyle} from './defaults.mjs'
import {guard} from '../shared/diagnostics.mjs'
import {validateHierarchy} from './hierarchy.mjs'
const check=guard('document.validate')

export function checkLayout(v){
 if(!v)return
 if(v.columns!==undefined)check(Number.isInteger(v.columns)&&v.columns>=0&&v.columns<=32,'INVALID_INPUT','Invalid page columns')
 if(v.inside!==undefined)check([0,1,2,3].includes(v.inside),'INVALID_INPUT','Invalid internal columns')
 if(v.columnGap!==undefined)check(Number.isFinite(v.columnGap)&&v.columnGap>=0,'INVALID_INPUT','Invalid column gap')
}
export function validateProject(a){
 const base=baseStyle()
 if(a.adjustments)check(['text','formula'].every(k=>Number.isFinite(a.adjustments[k])),'INVALID_INPUT','Invalid type adjustment')
 if(a.documentId!==undefined)check(isValidId(a.documentId),'INVALID_ID','Invalid document ID')
 checkLayout(a.layout)
 const foundations=new Map()
 for(const p of a.pages||[])for(const b of p.boxes||[])if(b.groupId&&b.foundation)foundations.set(b.groupId,(foundations.get(b.groupId)||0)+1)
 const groupIds=new Set()
 for(const g of a.groups||[]){
 check(typeof g.title==='string'&&isValidId(g.id)&&!groupIds.has(g.id),'INVALID_ID','Invalid group '+g.id)
 groupIds.add(g.id);checkLayout(g.layout)
 if(g.divider)check(/^#[0-9a-f]{6}$/i.test(g.divider.color||'#223e56')&&['offset','weight','inset'].every(k=>g.divider[k]===undefined||Number.isFinite(g.divider[k])),'INVALID_INPUT','Invalid divider')
 check((foundations.get(g.id)||0)<=1,'INVALID_SCHEMA','Multiple foundations for '+g.title)
 }
 if(a.view)check([2,4,8,16].includes(a.view.sensitivity)&&typeof a.view.grid==='boolean'&&typeof a.view.snap==='boolean','INVALID_INPUT','Invalid grid preferences')
 if(a.targetPages!==undefined)check(Number.isInteger(a.targetPages)&&a.targetPages>=1&&a.targetPages<=a.pages.length,'INVALID_INPUT','Invalid page target')
 check(a.version===1&&a.pages?.length&&[a.width,a.height].every(n=>Number.isFinite(n)&&n>=2&&n<=50),'INVALID_SCHEMA','Invalid project version or size')
 for(let m of [a.margins,a.even||a.margins])check(m.length===4&&m.every(n=>Number.isFinite(n)&&n>=0)&&m[0]+m[2]<a.height-.5&&m[1]+m[3]<a.width-.5,'INVALID_GEOMETRY','Margins leave insufficient space')
 if(a.numbers)check(['Top left','Top right','Bottom left','Bottom right'].includes(a.numbers.corner)&&['1','1/4','Page 1','Page 1 of 4'].includes(a.numbers.format)&&Number.isInteger(a.numbers.start)&&Number.isFinite(a.numbers.size)&&Number.isFinite(a.numbers.offset),'INVALID_INPUT','Invalid page numbering')
 for(let [key,v] of Object.entries(a.style))check(Object.hasOwn(base,key)&&typeof v===typeof base[key]&&(typeof v!=='string'||/^[#\w ,.-]+$/.test(v)),'INVALID_INPUT','Invalid document style')
 let ids=new Set(groupIds)
 for(let p of a.pages)for(let drawing of p.ink||[]){
 check(isValidId(drawing.id)&&/^#[\da-f]{6}$/i.test(drawing.color)&&Number.isFinite(drawing.weight)&&drawing.points?.length&&drawing.points.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(Number.isFinite)),'INVALID_INPUT','Invalid drawing')
 }
 for(let p of a.pages)for(let o of [p,...p.boxes.flatMap(b=>[b,...b.elements])]){
 checkLayout(o.layout)
 if(o.groupId)check(groupIds.has(o.groupId),'INVALID_ID','Unknown group '+o.groupId,{targetIds:[o.id,o.groupId],constraint:'group-reference'})
 if(o.boxes||o.data)check(o.groupId===undefined||!o.groupId,'INVALID_SCHEMA','A logical owner belongs to a topic',{targetIds:[o.id],constraint:'logical-owner'})
 if(o.boxes)check(['parentId','logicalOrder','methodIds','helperRefs','presentation'].every(k=>o[k]===undefined),'INVALID_SCHEMA','Academic or logical metadata belongs to content or a branch',{targetIds:[o.id],constraint:'logical-owner'})
 check(typeof o.id==='string'&&isValidId(o.id)&&!ids.has(o.id),'INVALID_ID','Invalid project ID',{targetIds:[o.id],constraint:'unique-id'});ids.add(o.id)
 if(o!==p)check([o.x,o.y,o.w,o.h].every(Number.isFinite)&&o.w>0&&o.h>0,'INVALID_GEOMETRY','Invalid geometry',{targetIds:[o.id],constraint:'positive-frame'})
 check(Array.isArray(o.boxes)+Array.isArray(o.elements)+!!o.data===1,'INVALID_SCHEMA','Invalid project hierarchy',{targetIds:[o.id],constraint:'document-hierarchy'})
 if(o.section!==undefined)check(typeof o.section==='string','INVALID_INPUT','Invalid section')
 if(o.data)validateData(o.data)
 else check(typeof o.title==='string','INVALID_SCHEMA','Missing title')
 for(let [k,v] of Object.entries(o.style))check(Object.hasOwn(base,k)&&typeof v===typeof base[k]&&(typeof v!=='string'||/^[#\w ,.-]+$/.test(v)),'INVALID_INPUT','Invalid style '+k)
 }
 validateHierarchy(a)
 return a
}

// Normalization applies only to an explicitly caller-owned, fully validated draft.
// Preserve optional fields and property insertion order for native/revision parity.
export function normalizeProjectDraft(a){
 validateProject(a)
 for(const p of a.pages)for(const o of [p,...p.boxes.flatMap(b=>[b,...b.elements])]){
  if(o!==p)o.overlap??=true
  if(o.data)for(const [k,v] of Object.entries(imported(o.data)))if(!(k in o.data))o.data[k]=v
 }
 return a
}
export function prepareProject(a){return normalizeProjectDraft(structuredClone(a))}
