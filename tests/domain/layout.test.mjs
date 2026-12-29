import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {style,find,safe} from '../../src/domain/document/queries.mjs'
import {layoutIndex,autoScope,autoOptions} from '../../src/domain/layout/policy.mjs'
import {layoutContract} from '../../src/domain/layout/contract.mjs'
import {layoutPageSpace} from '../../src/domain/layout/space.mjs'
import {layoutPrintedPoints,layoutTypeChannels,printedStyle,fillCeiling} from '../../src/domain/typography/points.mjs'
import {createLayoutEngine} from '../../src/domain/layout/engine.mjs'
import {repairScaleFloor} from '../../src/domain/layout/repair.mjs'
import {layoutFits,layoutUnionArea} from '../../src/domain/geometry/rectangles.mjs'

// Deterministic synthetic metrics, not a second renderer or a prediction of
// browser font metrics. All geometry and physical-size decisions stay in domain.
function port(){
 const measure=(project,{o,s,w,head})=>{
  const type=printedStyle(project,o,s),scale=head?1:s.scale
  const pt=head?type.heading:o.data.type==='formula'?type.formula:type.body
  const len=head?o.title.length:o.data.type==='formula'?o.data.latex.length:(o.data.text||o.data.name||'text').length
  const width=Math.max(1,len*pt*scale*.72),unbroken=!head&&o.data.type==='formula'
  const rows=unbroken?1:Math.max(1,Math.ceil(width/Math.max(1,w)))
  const h=Math.ceil(rows*pt*scale*1.5)+(head?0:1),wide=unbroken&&width>w+.001
  return {h,wide,widthOverflow:wide,formulaOverflow:wide,invalid:false}
 }
 const measureOne=(project,o,s,head=false,w=o.w)=>measure(project,{o,s,w,head})
 const measureLabel=(text,size)=>({width:text.length*size,actualBoundingBoxRight:text.length*size})
 return {
  measureOne,measureLabel,measureHeading:(project,b,s,w)=>measureOne(project,b,s,true,w).h,
  *measureBatch(project,requests){for(const r of requests)Object.assign(r,measure(project,r));yield},
  beginTrim(project,rows){return {initial:rows.map(r=>measure(project,r)),probe:rs=>rs.map(r=>measure(project,r)),close(){}}},
  measureCandidate(project,pages){
   const totals={usable:0,boxed:0,free:0,content:0}
   for(const p of pages){
    const x=layoutPageSpace(project,p,{},measureLabel)
    for(const k of ['usable','boxed','free'])totals[k]+=x[k]
    const rects=p.boxes.flatMap(b=>{
     const s=style(project,b),top=measureOne(project,b,s,true,b.w-2*s.border).h
     return [{...b,h:top},...b.elements.map(e=>{
      const m=measureOne(project,e,style(project,e))
      return {x:b.x+s.padding+s.border+e.x,y:b.y+top+s.padding+s.border+e.y,w:e.w,h:Math.min(e.h,m.h)}
     })]
    })
    totals.content+=layoutUnionArea(rects,x.area)
   }
   return totals
  }
 }
}
function fixture(){
 let n=0;const id=()=> 'case'+ ++n
 const source=fresh(id),p=source.pages[0],b=box(id),e=element(id,'text')
 source.style.minimum=4;Object.assign(b,{x:15,y:15,w:240,h:190,title:'Reference'});Object.assign(e,{x:0,y:0,w:200,h:120})
 e.data.text='Short reference';p.boxes=[b];b.elements=[e]
 return {source,p,b,e,id}
}
function run(source,mode,kind,ids,options={},warnings=[]){
 const measurement=port(),draft=structuredClone(source),scope=autoScope(draft,kind,ids),opts={...autoOptions(draft),...options}
 const contract=layoutContract(source,scope,mode,opts,measurement.measureOne)
 const gen=createLayoutEngine(draft,measurement).searchLayout(scope,mode,opts,warnings,{})
 let r;do{r=gen.next()}while(!r.done)
 contract.assert(draft)
 return {draft,note:r.value}
}
const points=(project,id)=>layoutPrintedPoints(layoutIndex(project).get(id),project)

test('Pack consolidates pages through explicit inputs, preserves content and physical type',()=>{
 const {source,b,e,id}=fixture(),second=page(id),b2=structuredClone(b)
 b2.id=id();b2.elements[0].id=id();second.boxes=[b2];source.pages.push(second)
 const before=structuredClone(source),{draft}=run(source,'pack','document',[])
 assert.equal(draft.pages.length,2);assert.equal(draft.pages.filter(p=>p.boxes.length).length,1)
 assert.deepEqual(points(draft,e.id),points(source,e.id));assert.deepEqual(find(draft,e.id).data,e.data)
 assert.deepEqual(source,before)
})
test('Fit trims an element without enlarging or moving the surrounding frame',()=>{
 const {source,b,e}=fixture(),before=structuredClone(source),{draft}=run(source,'fit','element',[e.id])
 const fitted=find(draft,e.id);assert(fitted.w<e.w);assert(fitted.h<=e.h)
 assert.deepEqual({...find(draft,b.id),elements:[]},{...b,elements:[]})
 assert.deepEqual(source,before)
})
test('Fill grows selected text up to its physical cap and leaves unrelated locked content unchanged',()=>{
 const {source,p,b,e,id}=fixture(),other=box(id);other.locked=true;other.x=350;other.y=15;other.elements=[element(id,'text')];p.boxes.push(other)
 const before=structuredClone(source),{draft}=run(source,'fill','element',[e.id],{boost:2,formula:false})
 const size=points(draft,e.id)[0]
 assert(size>6&&size<=8.001);assert.deepEqual(find(draft,other.id),other);assert.deepEqual(source,before)
})
test('Cram reduces constrained equation while respecting actual scale and formula-only floor',()=>{
 const {source,b,e}=fixture();b.w=110;b.h=100;e.w=98;e.h=48;e.data={type:'formula',name:'',latex:'x'.repeat(22)};e.role='main';e.style.formula=10
 const before=structuredClone(source),{draft}=run(source,'cram','element',[e.id],{text:false,formula:true,minimum:4},[[e.id,'Formula overflow']])
 const actual=points(draft,e.id)[1]
 assert(actual<10&&actual>=4);assert.deepEqual(source,before)
})
test('impossible and cancelled searches leave the committed source untouched',()=>{
 const {source,b,e}=fixture();b.w=90;e.w=70;e.data={type:'formula',name:'',latex:'x'.repeat(100)}
 const before=structuredClone(source)
 assert.throws(()=>run(source,'cram','element',[e.id],{minimum:6},[[e.id,'Formula overflow']]),/No safe fit/)
 const draft=structuredClone(source),engine=createLayoutEngine(draft,port()),gen=engine.searchLayout(autoScope(draft,'document',[]),'pack',autoOptions(draft),[],{})
 gen.next();gen.return()
 assert.deepEqual(source,before)
})
test('scope and drawing obstacles prevent unsafe placement; contract rejects tampering',()=>{
 const {source,p,b,e}=fixture()
 p.ink=[{id:'drawing',kind:'Rectangle',points:[[9.6,9.6],[120,160]],weight:2}]
 const {draft}=run(source,'pack','document',[])
 const pg=draft.pages[0],region=safe(draft,pg),draw={x:8.6,y:8.6,w:112.4,h:152.4}
 assert(layoutFits(pg.boxes[0],region,[draw],0))
 const scope=autoScope(source,'element',[e.id]),contract=layoutContract(source,scope,'fit',autoOptions(source),port().measureOne)
 const invalid=structuredClone(source);find(invalid,b.id).x++
 assert.throws(()=>contract.assert(invalid),/protected or out-of-scope/)
 b.locked=true;assert.equal(autoScope(source,'element',[e.id]).mutable.length,0)
})
test('physical point math, frozen overrides, role bonus and repair floor use shared rules',()=>{
 const {source,b,e}=fixture();e.data={type:'formula',name:'',latex:'x'};e.role='main';e.style={formula:14,scale:.8};source.adjustments={text:-1,formula:-2};b.foundation=true
 const r=layoutIndex(source).get(e.id)
 assert(Math.abs(layoutTypeChannels(r,source).find(c=>c.key==='formula').points-9.2)<.00001)
 assert(Math.abs(repairScaleFloor(source,e,style(source,e))-6/14)<.00001)
 assert.equal(fillCeiling(r,source,{key:'formula'},2),6*.8+1.5*.8+2)
 e.frozenType={text:0,formula:1};assert.equal(repairScaleFloor(source,e,style(source,e)),.8)
 assert.equal(points(source,b.id)[2],8.5)
})
