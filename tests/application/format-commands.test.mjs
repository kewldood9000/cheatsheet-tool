import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {find,style,parent} from '../../src/domain/document/queries.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createFormatCommands} from '../../src/application/document/format-commands.mjs'
import {imageDimensions} from '../../src/domain/document/formatting.mjs'
import {printed} from '../../src/domain/typography/points.mjs'

function fixture({blocked=false}={}){
 let n=0;const uid=()=>`format${++n}`,doc=fresh(uid),p=doc.pages[0],p2=page(uid)
 const a=box(uid),b=box(uid),c=box(uid),t=element(uid,'text'),f=element(uid,'formula'),i=element(uid,'image'),l=element(uid,'text'),sub=element(uid,'subheading')
 a.elements.push(t,f,i,sub);b.elements.push(l);p.boxes.push(a,b);p2.boxes.push(c);doc.pages.push(p2)
 l.locked=true;i.originalSize=[80,40];i.data.ratio=2;t.style.scale=2;sub.style.heading=8
 const writes=[],calls=[],session=createDocumentStore({initial:doc,persist:doc=>writes.push(doc)})
 const geometry={measure:(o,s)=>{calls.push(['measure',o.id,s.body]);return {h:42}},room:()=>({extra:10}),fitTopic:b=>calls.push(['fit',b.id]),packPage:p=>calls.push(['pack',p.id])}
 const manual={shapeImage:(o,w,h,mode,project,natural)=>{calls.push(['shape',o.id,w,h,mode,natural.ratio]);o.w=w;o.h=h;o.data.ratio=w/h;o.imageMode=mode;o.originalSize=[natural.w,natural.h]},pushPlan:(p,targets)=>blocked?null:new Map(p.boxes.filter(b=>!targets.includes(b)).map(b=>[b,{x:200,y:50}])),applyPush:plan=>{for(const [b,xy] of plan)Object.assign(b,xy)},remeasure:e=>{calls.push(['remeasure',e.id]);e.h=42}}
 const commands=createFormatCommands({session,geometry,manual,resize:(o,old)=>calls.push(['resize',o.id,old.w,o.w])})
 return {uid,p,p2,a,b,c,t,f,i,l,sub,session,commands,calls,writes,read:id=>find(session.snapshot(),id)}
}
test('inspector preview uses frozen baseline for successive edits and commits once',()=>{
 const f=fixture(),before=f.session.snapshot(),review=f.commands.beginInspector([f.t.id])
 const first=f.commands.previewInspector(review,[['style.body',9],['w',80]])
 assert.equal(find(first,f.t.id).style.body,9);assert.equal(find(first,f.t.id).w,80);assert.equal(find(first,f.t.id).h,42)
 const second=f.commands.previewInspector(review,[['style.body',8]])
 assert.equal(find(second,f.t.id).style.body,8);assert.equal(find(second,f.t.id).w,f.t.w);assert.equal(f.session.snapshot(),before)
 // Rendering only sees a detached candidate; changing it cannot change reviewed commit.
 find(second,f.t.id).style.body=99
 f.commands.applyInspector(review);assert.equal(f.read(f.t.id).style.body,8);assert.equal(f.writes.length,1);assert.equal(f.session.history().undo,1)
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
})
test('selection review skips inherited locks, validates values and refuses to apply an invalid preview',()=>{
 const f=fixture(),before=f.session.snapshot(),review=f.commands.beginInspector([f.t.id,f.l.id])
 f.commands.previewInspector(review,[['style.body',7]])
 assert.throws(()=>f.commands.previewInspector(review,[['style.body',-1]]),/Check size/)
 assert.throws(()=>f.commands.applyInspector(review),/No reviewed settings/)
 assert.equal(f.session.snapshot(),before);assert.deepEqual(f.writes,[])
 const valid=f.commands.previewInspector(review,[['style.body',7]])
 assert.equal(find(valid,f.l.id).style.body,undefined)
 f.commands.applyInspector(review);assert.equal(f.read(f.t.id).style.body,7);assert.equal(f.read(f.l.id).style.body,undefined)
 const locked=f.commands.beginInspector([f.l.id])
 assert.throws(()=>f.commands.previewInspector(locked,[['style.body',8]]),/locked/)
})
test('inspector cancellation, supersession and no-op do not add history',()=>{
 const f=fixture(),before=f.session.snapshot(),review=f.commands.beginInspector([f.t.id])
 f.commands.previewInspector(review,[['style.body',9]]);f.commands.cancel(review)
 assert.throws(()=>f.commands.applyInspector(review),/document changed/i)
 const stale=f.commands.beginInspector([f.t.id]),newer=f.commands.beginInspector([f.t.id])
 assert.throws(()=>f.commands.previewInspector(stale,[['style.body',8]]),/document changed/i)
 assert.equal(f.commands.previewInspector(newer,[]),null)
 assert.equal(f.session.snapshot(),before);assert.equal(f.session.history().undo,0)
 const after=f.commands.beginInspector([f.t.id]);f.commands.previewInspector(after,[['style.body',8]])
 f.commands.quickSize([],'body',1)
 assert.throws(()=>f.commands.applyInspector(after),/document changed/i);assert.equal(f.read(f.t.id).style.body,undefined)
})
test('geometry review uses shared resize, collision and page-layout ports and rejects blocked moves atomically',()=>{
 const f=fixture(),review=f.commands.beginInspector([f.a.id])
 f.commands.previewInspector(review,[['w',400],['inside',2],['style.spacing',2]])
 assert.ok(f.calls.some(c=>c[0]==='resize'&&c[2]===340&&c[3]===400))
 assert.equal(f.calls.filter(c=>c[0]==='fit').length,1)
 f.commands.applyInspector(review);assert.equal(f.read(f.b.id).x,200);assert.equal(f.read(f.a.id).layout.inside,2)
 const pageReview=f.commands.beginInspector([f.p.id])
 f.commands.previewInspector(pageReview,[['pageLayout',{columns:2}]])
 assert.ok(f.calls.some(c=>c[0]==='pack'));f.commands.cancel(pageReview)
 const noRoom=fixture({blocked:true}),before=noRoom.session.snapshot(),r=noRoom.commands.beginInspector([noRoom.a.id])
 assert.throws(()=>noRoom.commands.previewInspector(r,[['w',400]]),/No room/)
 assert.equal(noRoom.session.snapshot(),before);assert.deepEqual(noRoom.writes,[])
})
test('image sizing preserves ratio choice, validates inputs and uses explicit natural size facts',()=>{
 const f=fixture(),natural={w:80,h:40,ratio:2},review=f.commands.beginInspector([f.i.id],natural)
 assert.deepEqual(imageDimensions(100,30,'Contain','imageWidth',true,natural),{width:100,height:50,mode:'Contain'})
 assert.deepEqual(imageDimensions(100,30,'Contain','imageWidth',false,natural),{width:100,height:30,mode:'Stretch'})
 assert.throws(()=>f.commands.previewInspector(review,[['image',[0,20,'Crop']]]),/Check image size/)
 f.commands.previewInspector(review,[['image',[100,50,'Contain']],['aspectLocked',true]])
 assert.ok(f.calls.some(c=>c[0]==='shape'&&c[5]===2))
 f.commands.applyInspector(review);assert.equal(f.read(f.i.id).data.ratio,2);assert.equal(f.read(f.i.id).aspectLocked,true)
})
test('type preview preserves frozen locked type, applies the latest input and requires minimum confirmation',()=>{
 const f=fixture(),before=f.session.snapshot(),review=f.commands.beginType()
 const preview=f.commands.previewType(review,{text:1,formula:1},false)
 assert.deepEqual(find(preview,f.l.id).frozenType,{text:0,formula:0});assert.equal(find(preview,f.t.id).frozenType,undefined)
 assert.equal(f.session.snapshot(),before)
 assert.throws(()=>f.commands.applyType(review,{text:-1,formula:0},false),/minimum type size/)
 assert.throws(()=>f.commands.applyType(review,{text:-6,formula:1},false,true),/positive/)
 f.commands.applyType(review,{text:2,formula:3},false)
 assert.deepEqual(f.session.snapshot().adjustments,{text:2,formula:3});assert.equal(f.read(f.l.id).frozenType.text,0)
 assert.equal(f.writes.length,1);f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
})
test('type cancellation/stale rejection and including locked type preserve transaction boundaries',()=>{
 const f=fixture(),before=f.session.snapshot(),review=f.commands.beginType()
 f.commands.previewType(review,{text:2,formula:2},false);f.commands.cancel(review)
 assert.equal(f.session.snapshot(),before)
 f.commands.quickSize([],'body',1)
 assert.deepEqual(f.read(f.l.id).frozenType,{text:0,formula:0})
 const next=f.commands.beginType(),stale=f.commands.beginType()
 assert.throws(()=>f.commands.previewType(next,{text:2,formula:2},true),/Document changed/)
 f.commands.applyType(stale,{text:2,formula:2},true)
 assert.equal(f.read(f.l.id).frozenType,undefined)
})
test('selected quick sizes preserve effective physical sizes, skip locked branches and never alter baseline document style',()=>{
 const f=fixture(),before=f.session.snapshot(),body=f.commands.selectedSizeValues(before,[f.t.id],'body')
 assert.deepEqual(body,[12])
 f.commands.quickSize([f.t.id],'body',16);const after=f.session.snapshot(),t=f.read(f.t.id)
 assert.equal(t.style.body,8);assert.equal(printed(after,t,style(after,t)).body*style(after,t).scale,16)
 assert.deepEqual(after.style,before.style)
 assert.deepEqual(f.commands.selectedSizeValues(after,[f.b.id],'body'),[])
 assert.throws(()=>f.commands.quickSize([f.b.id],'body',7),/unlocked/)
 f.commands.quickSize([f.sub.id],'body',10);assert.equal(f.read(f.sub.id).style.heading,10)
 assert.equal(f.read(f.sub.id).style.body,undefined)
})
test('global style and palette change atomically without overwriting authored topic header overrides',()=>{
 const f=fixture(),before=f.session.snapshot(),style={...before.style,padding:2}
 f.commands.globalStyle(style,'Color-Coded Topics')
 assert.equal(f.session.snapshot().style.padding,2);assert.equal(f.read(f.a.id).style.header,'#e5dbff');assert.equal(f.read(f.b.id).style.header,'#d2f0ed')
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
})
