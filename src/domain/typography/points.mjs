// Physical type rules used by the renderer, proposal checks and solvers.
export const adjustment=project=>project.adjustments||{text:0,formula:0}
export function printed(project,o,s){
 const a=o.frozenType||adjustment(project),scale=o.data?s.scale:1
 return {...s,body:Math.max(.1,s.body+a.text/scale),heading:Math.max(.1,s.heading+a.text/scale),formula:Math.max(.1,s.formula+a.formula/scale)}
}
const roleBonus=(o,kind,key)=>kind==='box'&&o.foundation&&key==='heading'||kind==='element'&&o.role==='main'&&o.style.formula===undefined&&key==='formula'?1.5:0
export function printedStyle(project,o,s){
 const result=printed(project,o,s),kind=o.data?'element':'box'
 result.formula+=roleBonus(o,kind,'formula');result.heading+=roleBonus(o,kind,'heading')
 return result
}
export function layoutPrintedPoints(record,project){
 const {o,s,kind}=record,base=printed(project,o,s),scale=kind==='element'?s.scale:1
 return [base.body*scale,base.formula*scale+roleBonus(o,kind,'formula')*scale,base.heading*scale+roleBonus(o,kind,'heading')*scale]
}
// Physical sizes of fields that actually print. A main equation or foundation
// heading has a renderer bonus; unused style fields are not minimum-size blockers.
export function layoutTypeChannels(record,project){
 const {o,s,kind}=record,p=layoutPrintedPoints(record,project)
 const channel=(key,i)=>({key,category:key==='formula'?'formula':'text',points:p[i]})
 if(kind==='box')return [channel('heading',2)]
 if(kind!=='element'||o.data.type==='divider')return []
 const d=o.data,list=[],name=!!d.name&&(d.type!=='formula'||s.names)
 const strings=Object.entries(d).filter(([k])=>!['id','src','latex'].includes(k)).map(([,v])=>String(v))
 const math=d.type==='formula'||strings.some(v=>/\$[^$\n]+\$/.test(v))
 const text=d.type==='formula'?name||d.description||d.variables||d.conditions:
   ['image','diagram'].includes(d.type)?name||d.caption:d.type==='subheading'?name:true
 if(text)list.push(channel('body',0))
 if(d.type==='subheading')list.push(channel('heading',2))
 if(math)list.push(channel('formula',1))
 return list
}
export const smallestType=(project,e,s)=>Math.min(Infinity,...layoutTypeChannels({o:e,s,kind:'element'},project).map(ch=>ch.points))
export function fillCeiling(r,project,ch,boost){
 const scale=r.kind==='element'?r.s.scale:1
 // A main equation's role allowance is stable even when a preceding Cram
 // materialized its implicit bonus as an explicit formula style.
 const bonus=r.kind==='box'&&r.o.foundation&&ch.key==='heading'?1.5:
   r.kind==='element'&&r.o.role==='main'&&ch.key==='formula'?1.5*scale:0
 return project.style[ch.key]*scale+bonus+boost
}
