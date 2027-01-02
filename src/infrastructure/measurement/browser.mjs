import {layoutClip,layoutUnionArea} from '../../domain/geometry/rectangles.mjs'
import {layoutKey,layoutWithout,groupLabel} from '../../domain/layout/policy.mjs'
import {layoutPageSpace,layoutDocumentSpace} from '../../domain/layout/space.mjs'
import {printedStyle,graphLabelPoints,graphLabelsFit} from '../../domain/typography/points.mjs'
import {graphLabelMetrics} from '../rendering/graph-metrics.mjs'
import {branchHeadingVisible,helperCaptions,topicHelperCaptions} from '../../domain/document/hierarchy.mjs'

const $=(q,n)=>n.querySelector(q),all=(q,n)=>[...n.querySelectorAll(q)]
export function layoutMeasurementKey(project,r,session){
 const o=r.o
 // Key data independently of the native identity. Only immutable automatic
 // searches may memoize a data object's encoding by reference; direct callers
 // still see in-place edits. Cache keys describe effective renderer inputs,
 // not the way local overrides and document adjustments happen to encode them.
 let dataKey
 if(!r.head){
   const memo=session?.immutableData?session.dataKeys.get(o.data):undefined
   if(memo!==undefined)dataKey=memo
   else{
     dataKey='data:'+layoutKey(layoutWithout(o.data,'id'))
     if(session){if(!session.contentKeys.has(dataKey))session.contentKeys.set(dataKey,session.contentKeys.size);dataKey=session.contentKeys.get(dataKey)}
     if(session?.immutableData)session.dataKeys.set(o.data,dataKey)
   }
 }
 const payload=layoutKey(r.head?
   [groupLabel(project,o),o.sectionTitle,o.section,o.foundation,branchHeadingVisible(project,o),topicHelperCaptions(project,o)]:
   [dataKey,o.boxed,o.imageMode,o.frame,helperCaptions(project,o)])
 // Intern large embedded assets only once per search, rather than including
 // their entire data URL in every width/type-size cache key.
 let key=payload
 if(session){if(!session.contentKeys.has(payload))session.contentKeys.set(payload,session.contentKeys.size);key=session.contentKeys.get(payload)}
 const s=printedStyle(project,o,r.s)
 if(r.head){return layoutKey(['head',r.w,s.font,s.heading,s.header,s.ink,key])}
 return layoutKey(['content',r.w,s.font,s.body,s.heading,s.formula,s.line,s.align,s.scale,s.ink,s.names,s.paragraph,s.cell,s.graphColor,key,...(o.data?.type==='graph'?[graphLabelPoints(project,o)]:[])])
}
export function createLayoutMeasurements(immutableData=false){
 return {cache:new Map(),contentKeys:new Map(),dataKeys:new WeakMap(),markup:new Map(),immutableData,requests:0,hits:0,measured:0,batches:0,markupHits:0,rendered:0}
}
export function layoutRenderedRects(page,root,scale){
 if(!root)return []
 const origin=root.getBoundingClientRect(),out=[]
 const rect=r=>({x:(r.left-origin.left)/scale,y:(r.top-origin.top)/scale,w:r.width/scale,h:r.height/scale})
 for(const b of page.boxes){
   const boxNode=$('[data-id="'+b.id+'"]',root);if(!boxNode)continue
   for(const c of all('.head,.content',boxNode)){
     const limit=rect((c.closest('.el')||boxNode).getBoundingClientRect())
     const add=r=>{const clipped=layoutClip(rect(r),limit),inside=clipped&&layoutClip(clipped,rect(boxNode.getBoundingClientRect()));if(inside)out.push(inside)}
     const walker=document.createTreeWalker(c,NodeFilter.SHOW_TEXT),range=document.createRange()
     let t;while(t=walker.nextNode())if(t.textContent.trim()&&!t.parentElement.closest('.katex,svg')){
       range.selectNodeContents(t);for(const r of range.getClientRects())add(r)
     }
     for(const n of all('.katex,img,svg.plot',c))add(n.getBoundingClientRect())
   }
 }
 return out
}

// Renderer functions accept an explicit candidate project. The adapter owns
// the hidden DOM host and measurement lifecycle, not document mutation.
export function createBrowserMeasurements({host,head,content,boxMarkup,rootForPage,scaleForPage}){
function layoutMeasurementMarkup(project,r,session){
 // KaTeX/typesetting is independent of the proposed CSS width except for
 // graphs, which explicitly generate their SVG from that width. Reuse the
 // identical renderer markup with its measurement width substituted, then
 // still let the browser measure every distinct width.
 if(!session.immutableData||r.o.data?.type==='graph'){session.rendered++;return r.head?head(r.o,r.s,project):content({...r.o,w:r.w},r.s,project)}
 const key=layoutMeasurementKey(project,{...r,w:0},session)
 let html=session.markup.get(key)
 if(html!==undefined)session.markupHits++
 else{
   html=r.head?head(r.o,r.s,project):content({...r.o,w:0},r.s,project);session.rendered++
   if(html.length<200000){if(session.markup.size>=3000)session.markup.delete(session.markup.keys().next().value);session.markup.set(key,html)}
 }
 return r.head?html:html.replace('width:0px;transform:scale(','width:'+r.w/r.s.scale+'px;transform:scale(')
}
function readLayoutMeasurement(c,r){
 const h=Math.ceil(c.getBoundingClientRect().height)+(r.head?0:1)
 const widthOverflow=!r.head&&(c.scrollWidth*r.s.scale>r.w+1||all('td,th',c).some(t=>t.scrollWidth>t.clientWidth+1)||!graphLabelsFit(graphLabelMetrics(c)))
 const formulaOverflow=!r.head&&all('.katex',c).some(m=>m.getBoundingClientRect().width>r.w+1)
 const invalid=!r.head&&!!($('.bad',c)||all('img',c).some(i=>i.complete&&!i.naturalWidth))
 return {h,widthOverflow,formulaOverflow,invalid,wide:widthOverflow||formulaOverflow||invalid}
}
function* layoutMeasureBatch(project,requests,session=createLayoutMeasurements(),batchSize=80){
 for(let i=0;i<requests.length;i+=batchSize){
   const pending=new Map(),chunk=requests.slice(i,i+batchSize)
   for(const r of chunk){
     session.requests++
     const key=layoutMeasurementKey(project,r,session),cached=session.cache.get(key)
     if(cached){session.hits++;Object.assign(r,cached);continue}
     if(pending.has(key)){session.hits++;pending.get(key).push(r)}
     else pending.set(key,[r])
   }
   if(pending.size){
     const entries=[...pending],previousWidth=host.style.width
     try{
       host.innerHTML=entries.map(([,list])=>{const r=list[0];return '<div style="width:'+r.w+'px">'+layoutMeasurementMarkup(project,r,session)+'</div>'}).join('')
       const nodes=[...host.children];session.batches++
       entries.forEach(([key,list],j)=>{
         const result=readLayoutMeasurement(nodes[j].firstElementChild,list[0])
         if(session.cache.size>=12000)session.cache.delete(session.cache.keys().next().value)
         session.cache.set(key,result);session.measured++
         list.forEach(r=>Object.assign(r,result))
       })
     }finally{host.replaceChildren();host.style.width=previousWidth}
   }
   yield
 }
}
function layoutMeasureOne(project,o,s,head=false,width=o.w){
 const r={o,s,w:width,head}
 for(const _ of layoutMeasureBatch(project,[r])){}
 return r
}


function measureLabel(text,size){
 const ctx=document.createElement('canvas').getContext('2d')
 ctx.font=size+'px "Segoe UI", sans-serif'
 return ctx.measureText(text)
}
function measureHeading(project,b,s,width){
 host.style.width=width+'px';host.innerHTML=head(b,s,project)
 return Math.ceil(host.firstChild.getBoundingClientRect().height)
}
const renderedRects=p=>layoutRenderedRects(p,rootForPage(p),scaleForPage())
const pageSpace=(project,p,opts)=>layoutPageSpace(project,p,opts,measureLabel,renderedRects)
const documentSpace=(project,pages,opts)=>layoutDocumentSpace(project,pages,opts,measureLabel,renderedRects)
function measureCandidate(project,pages){
 const width=host.style.width
 try{
  const totals={usable:0,boxed:0,free:0,content:0}
  for(const p of pages){
   host.innerHTML='<div class="page" style="width:'+project.width*96+'px;height:'+project.height*96+'px">'+p.boxes.map(b=>boxMarkup(b,project)).join('')+'</div>'
   const space=layoutPageSpace(project,p,{},measureLabel),content=layoutUnionArea(layoutRenderedRects(p,host.firstElementChild,1),space.area)
   for(const k of ['usable','boxed','free'])totals[k]+=space[k]
   totals.content+=content
  }
  return totals
 }finally{host.replaceChildren();host.style.width=width}
}
// A resize probe changes all widths before reading any bounds. This keeps
// the original batched rendering cost while leaving the search in the domain.
function beginTrim(project,rows){
 const previous=host.style.width,close=()=>{host.replaceChildren();host.style.width=previous}
 try{
  host.innerHTML=rows.map(r=>'<div style="width:'+r.w+'px">'+content(r.o,r.s,project)+'</div>').join('')
  const nodes=new Map(rows.map((r,i)=>[r.o.id,host.children[i].firstElementChild]))
  const initial=rows.map(r=>readLayoutMeasurement(nodes.get(r.o.id),r))
  const probe=requests=>{
   for(const r of requests)nodes.get(r.o.id).style.width=r.w/r.s.scale+'px'
   return requests.map(r=>readLayoutMeasurement(nodes.get(r.o.id),r))
  }
  return {initial,probe,close}
 }catch(error){close();throw error}
}
function beginManualTrim(project,o,s){
 const previous=host.style.width
 const close=()=>{host.replaceChildren();host.style.width=previous}
 try{
  host.style.width=o.w+'px';host.innerHTML=content(o,s,project)
  const node=host.firstChild,read=()=>({h:Math.ceil(node.getBoundingClientRect().height)+1,width:node.scrollWidth*s.scale})
  return {initial:read(),at:w=>{node.style.width=w/s.scale+'px';return read()},close}
 }catch(error){close();throw error}
}
function measureHeadingWidth(project,b,s){
 const previous=host.style.width
 try{
  host.innerHTML=head(b,s,project);const title=host.firstChild
  title.style.width='max-content';return Math.ceil(title.getBoundingClientRect().width)
 }finally{host.replaceChildren();host.style.width=previous}
}
return Object.freeze({beginManualTrim,measureHeadingWidth,measureBatch:layoutMeasureBatch,measureOne:layoutMeasureOne,measureLabel,measureHeading,pageSpace,documentSpace,measureCandidate,beginTrim,renderedRects})
}
