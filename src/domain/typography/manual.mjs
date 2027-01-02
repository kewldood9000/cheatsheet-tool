import {boxes,style,locked,find} from '../document/queries.mjs'

import {adjustment,printed} from './points.mjs'
import {guard} from '../shared/diagnostics.mjs'
const check=guard('typography.edit')

export const tenth=n=>Math.round(n*10)/10

export function adjustmentProblem(project,a){
 return !Number.isFinite(a.text)||!Number.isFinite(a.formula)||project.style.body+a.text<=0||project.style.heading+a.text<=0||project.style.formula+a.formula<=0
}
export function adjustmentBelowMinimum(project,a){
 return project.style.body+a.text<project.style.minimum||project.style.formula+a.formula<project.style.minimum
}
export function setAdjustment(project,a,includeLocked=false){
 for(const b of boxes(project))for(const o of [b,...b.elements]){
  if(!includeLocked&&locked(project,o))o.frozenType??={...adjustment(project)}
  else delete o.frozenType
 }
 project.adjustments={...a}
}
const sizeKey=(o,key)=>key==='body'&&o.data?.type==='subheading'?'heading':key
const containsLock=(project,t)=>locked(project,t)||(t.boxes||t.elements||[]).some(child=>containsLock(project,child))
function sizeTargets(project,ids,key){
 return ids.map(id=>find(project,id)).filter(Boolean).flatMap(o=>o.boxes?[o,...o.boxes.flatMap(b=>[b,...b.elements])]:o.elements?[o,...o.elements]:[o])
 .filter(t=>!locked(project,t)&&t.data?.type!=='divider'&&(key!=='formula'||!t.data||t.data.type==='formula'||Object.values(t.data).some(x=>String(x).includes('$')))&&!containsLock(project,t))
}
function points(project,t,key){
 const s=style(project,t)
 return tenth(printed(project,t,s)[sizeKey(t,key)]*(t.data?s.scale:1))
}
export function selectedSizeValues(project,ids,key){
 return sizeTargets(project,ids,key).map(t=>points(project,t,key))
}
export function applySelectedSize(project,ids,key,n){
 const list=sizeTargets(project,ids,key)
 check(list.length&&Number.isFinite(n)&&n>0,'INVALID_SELECTION','Choose a positive point size for an unlocked target.')
 // Resolve every inherited value before writing any new local style.
 const edits=list.map(t=>{
  const s=style(project,t),scale=t.data?s.scale:1,k=sizeKey(t,key),value=s[k]+(n-points(project,t,key))/scale
  check(value>0,'INVALID_INPUT','Reduce the document adjustment first.')
  return {t,k,value}
 })
 for(const {t,k,value} of edits)t.style[k]=value
 return list
}
