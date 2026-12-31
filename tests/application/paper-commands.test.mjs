import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,box} from '../../src/domain/document/defaults.mjs'
import {inkDefaults,numberingDefaults} from '../../src/domain/document/drawing.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createPaperCommands} from '../../src/application/document/paper-commands.mjs'
function fixture(){
 let n=0;const uid=()=>`paper${++n}`,doc=fresh(uid),p=doc.pages[0]
 p.boxes.push({...box(uid),x:50,y:60,w:100,h:100})
 const writes=[],session=createDocumentStore({initial:doc,persist:doc=>writes.push(doc)})
 const commands=createPaperCommands({session,uid})
 return {p,session,commands,writes,ink:()=>session.snapshot().pages[0].ink}
}
test('drawing creation uses bounds, snap and axis rules; previews remain detached until single commit',()=>{
 const f=fixture(),before=f.session.snapshot(),a=f.commands.begin(f.p.id,[-100,-100],{options:{...inkDefaults,kind:'Horizontal'}})
 assert.deepEqual(a.points[0],[9.600000000000001,9.600000000000001])
 f.commands.update([148,159],{snap:true});assert.deepEqual(a.points[1],[150,9.600000000000001])
 assert.equal(f.session.snapshot(),before);assert.equal(f.writes.length,0)
 f.commands.finish();assert.deepEqual(f.ink()[0].points,a.points);assert.equal(f.session.history().undo,1)
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
})
test('pen and endpoint adjustments, cancel and stale rejection preserve drawing history and source',()=>{
 const f=fixture(),a=f.commands.begin(f.p.id,[20,20],{options:{...inkDefaults,kind:'Pen'}})
 f.commands.update([30,40]);f.commands.update([40,60]);f.commands.finish()
 const before=f.session.snapshot(),id=a.id
 const moving=f.commands.begin(f.p.id,[40,60],{id});f.commands.update([70,80]);assert.deepEqual(moving.points.at(-1),[70,80])
 f.commands.cancel();assert.equal(f.session.snapshot(),before)
 f.commands.begin(f.p.id,[40,60],{id});f.commands.update([65,80])
 f.commands.numbering({...numberingDefaults});assert.throws(()=>f.commands.finish(),/document changed/i)
 assert.deepEqual(f.ink()[0].points,a.points)
})
test('drawing duplication renews identity, lock prevents dragging, edit/delete remain undoable',()=>{
 const f=fixture(),a=f.commands.begin(f.p.id,[20,20],{options:{...inkDefaults,kind:'Line'}})
 f.commands.update([30,40],{shift:true});f.commands.finish();assert.deepEqual(f.ink()[0].points[1],[20,40])
 f.commands.edit(f.p.id,a.id,'duplicate');const [first,clone]=f.ink()
 assert.notEqual(first.id,clone.id);assert.deepEqual(clone.points,first.points.map(([x,y])=>[x+6,y+6]))
 f.commands.edit(f.p.id,a.id,'edit',{...inkDefaults,locked:true});assert.throws(()=>f.commands.begin(f.p.id,[20,20],{id:a.id}),/locked/)
 f.commands.edit(f.p.id,a.id,'delete');assert.equal(f.ink().length,1)
 f.session.step('undo');assert.equal(f.ink().length,2)
})
test('invalid numbering and stroke options reject without persistence; valid numbering is atomic',()=>{
 const f=fixture(),before=f.session.snapshot()
 assert.throws(()=>f.commands.numbering({...numberingDefaults,size:0}),/Check size/)
 assert.throws(()=>f.commands.begin(f.p.id,[20,20],{options:{...inkDefaults,weight:100}}),/0.5-80/)
 assert.equal(f.session.snapshot(),before);assert.deepEqual(f.writes,[])
 f.commands.numbering({...numberingDefaults,corner:'Top left',start:5})
 assert.equal(f.session.snapshot().numbers.start,5);assert.equal(f.session.history().undo,1)
})
