import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {find,parent,safe} from '../../src/domain/document/queries.mjs'
import {layoutHit,layoutOutside} from '../../src/domain/geometry/rectangles.mjs'
import {createManualGeometry} from '../../src/domain/layout/manual-geometry.mjs'
import {createGestureCommands} from '../../src/application/layout/gesture-commands.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'

function fixture({pin=false,contents=false}={}){
 let n=0;const uid=()=>`gesture${++n}`,doc=fresh(uid),p=doc.pages[0],p2=page(uid)
 doc.pages.push(p2)
 const [a,b,c]=[30,135,240].map(x=>({...box(uid),x,y:60,w:100,h:125,overlap:false}))
 p.boxes.push(a,b,c);b.positionLock=pin
 const table={...element(uid,'table'),x:5,y:5,w:80,h:30},image={...element(uid,'image'),x:5,y:45,w:70,h:35}
 image.data.ratio=2;image.originalSize=[70,35]
 if(contents)a.elements.push(table,image)
 const writes=[],session=createDocumentStore({initial:doc,persist:doc=>writes.push(doc)})
 const room=b=>({x:0,y:0,w:b.w-10,h:b.h-10,extra:10})
 const area=(o,project)=>o.data?room(parent(project,o)):safe(project,parent(project,o))
 const geometry={area,room,hit:layoutHit,outside:layoutOutside,layoutPageObstacles:(p,items)=>items,measure:o=>({h:o.data?.type==='image'?o.w/o.data.ratio:o.h,wide:false}),fixedGeometry:()=>false,fit:()=>{},
  clamp:(o,project)=>{const r=area(o,project);o.x=Math.max(r.x,Math.min(r.x+r.w-o.w,o.x));o.y=Math.max(r.y,Math.min(r.y+r.h-o.h,o.y))}}
 const manual=createManualGeometry(geometry),commands=createGestureCommands({session,geometry,manual})
 return {uid,p,p2,a,b,c,table,image,session,manual,commands,writes,coords:()=>session.snapshot().pages[0].boxes.map(o=>o.x)}
}
const opts={snap:false,grid:false,zoom:1,ids:[],alt:false}
function preview(f,s,x,pageId=f.p.id){return f.commands.moveTopic(s,pageId,{x,y:60},opts)}

test('topic drag computes displacement from original positions; release commits the complete chain once',()=>{
 const f=fixture(),before=f.session.snapshot(),s=f.commands.begin([f.a.id])
 const result=preview(f,s,70)
 assert.equal(result.best.dest.x,70);assert.deepEqual([...result.best.plan.values()].map(o=>o.x),[170,270])
 assert.equal(f.session.snapshot(),before);assert.deepEqual(f.writes,[]);assert.deepEqual(f.coords(),[30,135,240])
 preview(f,s,31);assert.equal(s.validMove.plan.size,0)
 preview(f,s,70);assert.equal(f.commands.finish(s,{topic:true}).commit.changed,true)
 assert.deepEqual(f.coords(),[70,170,270]);assert.equal(f.session.history().undo,1);assert.equal(f.writes.length,1)
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
})
test('locked neighbor bounds a topic move and cancellation does not change committed geometry',()=>{
 const f=fixture({pin:true}),before=f.session.snapshot(),s=f.commands.begin([f.a.id])
 const result=preview(f,s,70)
 assert.equal(result.plan,null);assert.ok(result.best.dest.x>=30&&result.best.dest.x<35.1)
 f.commands.cancel(s);assert.equal(f.session.snapshot(),before);assert.equal(f.commands.current(s),false)
 assert.equal(f.session.history().undo,0)
})
test('cross-page release preserves identity and cancellation of an invalid destination is atomic',()=>{
 const f=fixture(),before=f.session.snapshot(),s=f.commands.begin([f.a.id])
 preview(f,s,80,f.p2.id)
 const result=f.commands.finish(s,{topic:true})
 assert.equal(result.reveal.id,f.a.id);assert.deepEqual(f.session.snapshot().pages[1].boxes.map(o=>o.id),[f.a.id])
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
 const invalid=f.commands.begin([f.a.id]);preview(f,invalid,50,'missing')
 assert.throws(()=>f.commands.finish(invalid,{topic:true}),/Drop inside/);assert.deepEqual(f.session.snapshot(),before)
})
test('resize commits constrained size and chain atomically; stale and superseded tickets cannot commit',()=>{
 const f=fixture(),before=f.session.snapshot(),s=f.commands.begin([f.a.id],{handle:true})
 f.commands.resizeTopic(s,40,0);assert.equal(s.items[0][0].w,140);assert.equal(f.session.snapshot(),before)
 f.commands.finish(s);assert.deepEqual(f.coords(),[30,170,270]);assert.equal(find(f.session.snapshot(),f.a.id).w,140)
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
 const old=f.commands.begin([f.a.id]),newer=f.commands.begin([f.a.id]);assert.equal(f.commands.current(old),false)
 assert.throws(()=>preview(f,old,50),/Document changed/)
 preview(f,newer,50);f.commands.nudge([f.c.id],'x',10)
 assert.throws(()=>f.commands.finish(newer,{topic:true}),/Document changed/)
 assert.deepEqual(f.coords(),[30,135,250])
})
test('multi-selection and nudge preserve locked items and use the same displacement policy',()=>{
 const f=fixture(),s=f.commands.begin([f.a.id,f.b.id])
 f.commands.moveItems(s,40,0,opts)
 f.commands.finish(s)
 assert.deepEqual(f.coords(),[70,175,275])
 f.session.step('undo')
 f.commands.nudge([f.a.id],'x',40);assert.deepEqual(f.coords(),[70,170,270])
 const fixed=fixture({pin:true});fixed.commands.nudge([fixed.a.id,fixed.b.id],'x',40)
 assert.deepEqual(fixed.coords(),[30,135,240])
})
test('column widths preserve adjacent total/minimum and commit only once',()=>{
 const f=fixture({contents:true}),before=f.session.snapshot(),s=f.commands.begin([f.table.id],{handle:true,column:true})
 const widths=f.commands.column(s,[100,100],0,150,1)
 assert.deepEqual(widths,[94,6]);assert.equal(f.session.snapshot(),before)
 f.commands.finish(s);assert.deepEqual(find(f.session.snapshot(),f.table.id).data.widths,[94,6]);assert.equal(f.writes.length,1)
})
test('corner image resize keeps natural ratio; side resize stretches; transfer keeps content and identity',()=>{
 const f=fixture({contents:true}),before=f.session.snapshot(),natural={w:70,h:35,ratio:2},s=f.commands.begin([f.image.id],{handle:true,edge:'se',natural})
 f.commands.moveItems(s,10,0,opts);assert.equal(s.items[0][0].data.ratio,2)
 f.commands.finish(s);assert.equal(find(f.session.snapshot(),f.image.id).imageMode,'Contain')
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
 const side=f.commands.begin([f.image.id],{handle:true,edge:'e',natural})
 f.commands.moveItems(side,10,0,opts);f.commands.finish(side)
 assert.equal(find(f.session.snapshot(),f.image.id).imageMode,'Stretch')
 assert.ok(find(f.session.snapshot(),f.image.id).data.ratio>2)
 const move=f.commands.begin([f.table.id]);f.commands.moveItems(move,3,3,opts)
 f.commands.finish(move,{transfer:{id:f.b.id,x:5,y:5}})
 assert.equal(find(f.session.snapshot(),f.b.id).elements[0].id,f.table.id)
})
test('overlap prevention, no movement, and position-lock rejection preserve history',()=>{
 const f=fixture({pin:true,contents:true}),before=f.session.snapshot()
 assert.equal(f.commands.begin([f.b.id]),null)
 const s=f.commands.begin([f.a.id]);assert.equal(f.commands.finish(s),null)
 assert.equal(f.session.snapshot(),before)
 const {token,draft}=f.session.begin();find(draft,f.table.id).overlap=false;find(draft,f.image.id).overlap=false;f.session.commit(token,draft)
 const overlap=f.commands.begin([f.table.id]);f.commands.moveItems(overlap,0,40,opts)
 assert.throws(()=>f.commands.finish(overlap),/Overlap prevented/);assert.equal(f.session.history().undo,1)
})
