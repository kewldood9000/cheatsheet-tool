import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,box,element} from '../../src/domain/document/defaults.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createImportOperations} from '../../src/application/exchange/import-operations.mjs'

const legacy={schemaVersion:'1.0',document:{title:'Imported'},topics:[{id:'topic',title:'Incoming',elements:[{id:'text',type:'text',text:'Content'}]}]}
const group={schemaVersion:'2.0',document:{title:'Grouped'},groups:[{id:'group',title:'Group',boxes:[{id:'topic',title:'Incoming',elements:[{id:'text',type:'text',text:'Content'}]}]}]}
function fixture({ready=async()=>{},seat,inspect=()=>[],before=()=>[],occupied=false}={}){
 let id=0,clears=0;const uid=()=> 'u'+ ++id,writes=[],calls=[]
 const p=fresh(uid)
 if(occupied){const b=box(uid),e=element(uid,'text');b.id='topic';e.id='text';b.elements.push(e);p.pages[0].boxes.push(b)}
 const session=createDocumentStore({initial:p,persist:project=>writes.push(project)})
 const placement={
  room:()=>({w:100}),measure:()=>({h:10}),fit:(...args)=>calls.push(['fit',args[0].id]),
  pack:(targets,pages)=>calls.push(['pack',targets.length,pages.length]),placeGrouped:state=>calls.push(['grouped',state.freshBoxes.length]),
  seatSupplement:seat||((b,areas)=>{const [dest]=areas.keys();if(!dest)return false;dest.boxes.push(b);return true})
 }
 const operations=createImportOperations({session,uid,placement,ready,measurements:()=>({}),readWarnings:before,inspectCandidate:inspect,clearFileAssociation:()=>clears++})
 function edit(title){const {token,draft}=session.begin();draft.title=title;session.commit(token,draft)}
 return {session,operations,writes,calls,edit,clears:()=>clears}
}
test('replace builds a detached legacy candidate then commits and clears file association once',async()=>{
 const f=fixture(),before=f.session.snapshot(),r=await f.operations.apply(legacy,'Replace')
 assert.equal(r.kind,'legacy');assert.equal(r.commit.changed,true);assert.equal(f.session.snapshot().title,'Imported');assert.notEqual(f.session.snapshot().documentId,before.documentId)
 assert.equal(f.writes.length,1);assert.equal(f.clears(),1);assert.deepEqual(f.calls,[['pack',1,1]])
 assert.equal(f.session.history().undo,1);f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
})
test('grouped replacement delegates the correct placement and commits once',async()=>{
 const f=fixture();const r=await f.operations.apply(group,'New document')
 assert.equal(r.kind,'grouped');assert.equal(f.session.snapshot().groups[0].id,'group');assert.equal(f.session.snapshot().pages[0].boxes[0].groupId,'group');assert.deepEqual(f.calls,[['grouped',1]]);assert.equal(f.session.history().undo,1)
})
test('append and selected-topic import preserve identity and do not clear the file association',async()=>{
 const f=fixture({occupied:true}),original=f.session.snapshot(),r=await f.operations.apply(legacy,'Append')
 assert.equal(r.kind,'supplemental');assert.equal(r.total,1);assert.equal(r.extra,0)
 assert.notEqual(r.firstId,'topic');assert.deepEqual(f.session.snapshot().pages[0].boxes[0],original.pages[0].boxes[0]);assert.equal(f.clears(),0)
 await f.operations.apply(legacy,'Selected topic',{topicId:'topic',pageId:original.pages[0].id})
 assert.equal(f.session.snapshot().documentId,original.documentId);assert.equal(f.session.snapshot().pages[0].boxes[0].elements.length,2);assert.deepEqual(f.calls.at(-1),['fit','topic']);assert.equal(f.session.history().undo,2)
})
test('fill requests overflow consent before committing, and cancellation changes nothing',async()=>{
 const f=fixture({occupied:true,seat:(b,areas)=>{const [p]=areas.keys();if(!p||p.boxes.length)return false;p.boxes.push(b);return true}}),original=f.session.snapshot(),consents=[]
 await assert.rejects(f.operations.apply(legacy,'Fill Empty Space',{}, {approveOverflow:info=>{consents.push(info);return false}}),/Import canceled/)
 assert.equal(f.session.snapshot(),original);assert.deepEqual(f.writes,[]);assert.equal(f.session.history().undo,0)
 const result=await f.operations.apply(legacy,'Fill Empty Space',{}, {approveOverflow:info=>{consents.push(info);return true}})
 assert.deepEqual(consents,[{waiting:1,total:1},{waiting:1,total:1}]);assert.equal(result.extra,1);assert.equal(f.session.snapshot().pages.length,2);assert.equal(f.session.snapshot().targetPages,1);assert.equal(f.writes.length,1)
})
test('supplemental warning contract rejects newly introduced layout errors, but accepts historical warnings',async()=>{
 const warning=['topic','Overlap'],f=fixture({occupied:true,before:()=>[warning],inspect:()=>[warning,['text','Below minimum font']]})
 assert.equal((await f.operations.apply(legacy,'Append')).kind,'supplemental')
 const bad=fixture({occupied:true,inspect:()=>[['text','Formula overflow']]}),original=bad.session.snapshot()
 await assert.rejects(bad.operations.apply(legacy,'Append'),/Cannot safely place incoming content: Formula overflow/)
 assert.equal(bad.session.snapshot(),original);assert.equal(bad.session.history().undo,0)
})
test('supplemental import cannot mutate existing records even if the placement adapter does',async()=>{
 const f=fixture({occupied:true,seat:(b,areas)=>{const [p]=areas.keys();p.boxes[0].x++;p.boxes.push(b);return true}}),original=f.session.snapshot()
 await assert.rejects(f.operations.apply(legacy,'Append'),/Supplemental import changed existing content/)
 assert.equal(f.session.snapshot(),original);assert.equal(f.writes.length,0)
})
test('readiness races and closed import surfaces reject candidates without changing storage or history',async()=>{
 let release;const f=fixture({ready:()=>new Promise(resolve=>{release=resolve})}),original=f.session.snapshot()
 const pending=f.operations.apply(legacy,'New document');assert.equal(typeof release,'function');assert.equal(f.session.snapshot(),original)
 f.edit('Active edit');release();await assert.rejects(pending,/document changed/);assert.equal(f.session.snapshot().title,'Active edit');assert.equal(f.writes.length,1);assert.equal(f.clears(),0)
 const active=f.session.snapshot(),cancelled=f.operations.apply(group,'New document',{}, {isActive:()=>false});release();await assert.rejects(cancelled,/Import canceled/)
 assert.equal(f.session.snapshot(),active);assert.equal(f.session.history().undo,1);assert.equal(f.clears(),0)
})
