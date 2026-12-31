import {boxes,style,parent,locked} from '../../domain/document/queries.mjs'

import {selectionForFormatting,applyInspectorFields,validateImageDimensions,applyGlobalStyle} from '../../domain/document/formatting.mjs'
import {adjustment} from '../../domain/typography/points.mjs'
import {tenth,adjustmentProblem,adjustmentBelowMinimum,setAdjustment,selectedSizeValues,applySelectedSize} from '../../domain/typography/manual.mjs'
import {guard} from '../../domain/shared/diagnostics.mjs'
const check=guard('document.format-command')

// Both review workflows own tokens here. A preview is a detached candidate
// and can be rendered independently of the immutable staged commit.
export function createFormatCommands({session,geometry,manual,resize}){
 const reviews=new WeakMap()
 function begin(kind,ids=[],natural=null){
  const {source,token}=session.begin(kind),handle=Object.freeze({})
  reviews.set(handle,{source,token,kind,ids:[...ids],natural:natural&&structuredClone(natural),ready:false})
  return handle
 }
 function cancel(handle){const review=reviews.get(handle);if(!review)return false;reviews.delete(handle);return session.cancel(review.token)}
 function requireReview(handle,kind,message){
  const review=reviews.get(handle)
  check(review&&review.kind===kind&&session.isCurrent(review.token),'STALE_REQUEST',message)
  return review
 }
 function previewInspector(handle,entries){
  const review=requireReview(handle,'inspector','The document changed. Reopen these settings.')
  review.ready=false
  const draft=structuredClone(review.source),pending=new Map(entries),objects=selectionForFormatting(draft,review.ids)
  const baseline=new Map(objects.map(t=>[t.id,structuredClone(t)])),keys=[...pending.keys()],moves=['w','h','x','y'].some(k=>pending.has(k))
  for(const target of objects){
   applyInspectorFields(target,pending)
   if(['image','diagram'].includes(target.data?.type)&&pending.has('image')){
    const [w,h,mode]=pending.get('image');validateImageDimensions(w,h)
    manual.shapeImage(target,w,h,mode,draft,review.natural)
   }else if(target.data&&!target.sizeLock&&!pending.has('h')&&keys.some(k=>k.startsWith('style.')||k.startsWith('frame.')||k==='clear'||k==='w'))target.h=geometry.measure(target,style(draft,target),draft).h
   if(!target.boxes&&moves)resize(target,baseline.get(target.id),draft)
   if(target.elements&&(pending.has('inside')||pending.has('style.spacing')))geometry.fitTopic(target,draft)
   if(target.boxes&&pending.has('pageLayout'))geometry.packPage(target,draft)
  }
  if(objects[0]?.elements&&moves){
   const plan=manual.pushPlan(parent(draft,objects[0]),objects,draft)
   check(plan,'LAYOUT_CONSTRAINT','No room at this position or size. Check locked boxes and margins.')
   manual.applyPush(plan)
  }
  if(!session.stage(review.token,draft)){reviews.delete(handle);return null}
  review.ready=true
  return draft
 }
 function applyInspector(handle){
  const review=requireReview(handle,'inspector','The document changed. Reopen these settings.')
  check(review.ready,'REVIEW_REQUIRED','No reviewed settings to apply.')
  try{return session.apply(review.token)}finally{cancel(handle)}
 }
 function remeasureAll(project){
  for(const b of boxes(project))if(!locked(project,b)){
   for(const e of b.elements)if(!e.locked)manual.remeasure(e,project)
   const r=geometry.room(b,project);b.h=Math.max(b.h,r.extra+Math.max(0,...b.elements.map(e=>e.y+e.h)))
  }
 }
 function typeDraft(handle,a,includeLocked){
  const review=requireReview(handle,'type-adjustment','Document changed. Reopen sizes.')
  const draft=structuredClone(review.source)
  setAdjustment(draft,a,includeLocked);remeasureAll(draft)
  return {review,draft}
 }
 function previewType(handle,a,includeLocked){return typeDraft(handle,a,includeLocked).draft}
 function applyType(handle,a,includeLocked,allowBelowMinimum=false){
  const review=requireReview(handle,'type-adjustment','Document changed. Reopen sizes.')
  check(!adjustmentProblem(review.source,a),'TYPE_MINIMUM','Each effective size must be positive.')
  check(allowBelowMinimum||!adjustmentBelowMinimum(review.source,a),'TYPE_MINIMUM','This goes below the minimum type size.')
  const {draft}=typeDraft(handle,a,includeLocked)
  try{return session.commit(review.token,draft)}catch(error){session.cancel(review.token);throw error}finally{reviews.delete(handle)}
 }
 function transaction(operation){
  const {token,draft}=session.begin()
  try{operation(draft);return {commit:session.commit(token,draft)}}catch(error){session.cancel(token);throw error}
 }
 function quickSize(ids,key,n){
  return transaction(project=>{
   if(!ids.length){
    const a={...adjustment(project),[key==='body'?'text':'formula']:tenth(n)}
    check(!adjustmentProblem(project,a),'TYPE_MINIMUM','Sizes must stay positive.')
    setAdjustment(project,a);remeasureAll(project);return
   }
   const list=applySelectedSize(project,ids,key,n)
   for(const e of list)if(e.data&&!e.sizeLock)e.h=geometry.measure(e,style(project,e),project).h
  })
 }
 return Object.freeze({beginInspector:(ids,natural)=>begin('inspector',ids,natural),previewInspector,applyInspector,cancel,
  beginType:()=>begin('type-adjustment'),previewType,applyType,adjustmentProblem,adjustmentBelowMinimum,quickSize,selectedSizeValues,
  globalStyle:(style,palette)=>transaction(project=>applyGlobalStyle(project,style,palette)),setAdjustment})
}
