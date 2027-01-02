import {baseStyle} from '../document/defaults.mjs'
import {branchHeadingVisible,topicHelperCaptions} from '../document/hierarchy.mjs'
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
// Graph text is physical printed type, not ordinary body text or an element
// scaling channel. Old files use the unadjusted document baseline (at least
// the document minimum); a supplied graph label size is an explicit override.
export const graphLabelPoints=(project,o)=>o.data.labelPoints??Math.max(project.style.minimum,project.style.body)
export const proceduralContent=o=>['procedure','example'].includes(o.data?.type)
const defaultSpacing=baseStyle()
// Numbered rows retain the renderer's separate blocks and hanging indent.
// Only default spacing may compact to the established dense-print floor;
// an authored local/inherited override must survive automatic reflow.
export function proceduralSpacing(project,record,compact){
 const {s,o,page,parent}=record
 const authored=key=>[o,parent,page].some(v=>v?.style?.[key]!==undefined)||project.style[key]!==defaultSpacing[key]
 return {
  line:compact&&!authored('line')?Math.min(s.line,1.08):s.line,
  paragraph:compact&&!authored('paragraph')?0:s.paragraph
 }
}
export function graphLabelsFit(metrics){
 if(!metrics)return true
 const {area:a,labels}=metrics,tolerance=.5
 return labels.every((r,i)=>r.x>=a.x-tolerance&&r.y>=a.y-tolerance&&r.x+r.w<=a.x+a.w+tolerance&&r.y+r.h<=a.y+a.h+tolerance&&
   labels.slice(0,i).every(t=>r.x>=t.x+t.w-tolerance||t.x>=r.x+r.w-tolerance||r.y>=t.y+t.h-tolerance||t.y>=r.y+r.h-tolerance))
}
// Physical sizes of fields that actually print. A main equation or foundation
// heading has a renderer bonus; unused style fields are not minimum-size blockers.
export function layoutTypeChannels(record,project){
 const {o,s,kind}=record,p=layoutPrintedPoints(record,project)
 const channel=(key,i)=>({key,category:key==='formula'?'formula':'text',points:p[i]})
 if(kind==='box')return branchHeadingVisible(project,o)||topicHelperCaptions(project,o).length?[channel('heading',2)]:[]
 if(kind!=='element'||o.data.type==='divider')return []
 const d=o.data,list=[],name=!!d.name&&(d.type!=='formula'||s.names)
 const strings=Object.entries(d).filter(([k])=>!['id','src','latex'].includes(k)).map(([,v])=>String(v))
 const math=d.type==='formula'||strings.some(v=>/\$[^$\n]+\$/.test(v))
 const text=d.type==='formula'?name||d.description||d.variables||d.conditions:
   d.type==='graph'?name:
   ['image','diagram'].includes(d.type)?name||d.caption:d.type==='subheading'?name:true
 if(text||o.helperRefs?.length)list.push(channel('body',0))
 if(d.type==='graph')list.push({key:'graphLabel',category:'text',points:graphLabelPoints(project,o),protected:true})
 if(d.type==='subheading')list.push(channel('heading',2))
 if(math)list.push(channel('formula',1))
 return list
}
export const smallestType=(project,e,s)=>Math.min(Infinity,...layoutTypeChannels({o:e,s,kind:'element'},project).map(ch=>ch.points))
export function fillCeiling(r,project,ch,boost){
 if(ch.protected)return ch.points
 const scale=r.kind==='element'?r.s.scale:1
 // A main equation's role allowance is stable even when a preceding Cram
 // materialized its implicit bonus as an explicit formula style.
 const bonus=r.kind==='box'&&r.o.foundation&&ch.key==='heading'?1.5:
   r.kind==='element'&&r.o.role==='main'&&ch.key==='formula'?1.5*scale:0
 return project.style[ch.key]*scale+bonus+boost
}
