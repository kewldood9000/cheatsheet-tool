import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {hierarchyIndex} from '../../src/domain/document/hierarchy.mjs'
import {find} from '../../src/domain/document/queries.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createImportOperations} from '../../src/application/exchange/import-operations.mjs'
import {createEditCommands} from '../../src/application/document/edit-commands.mjs'
import {revisionKey} from '../../src/domain/document/revision.mjs'
import {exportSheet,restoreSheet} from '../../src/domain/document/editable-codec.mjs'

function setup(){
 let n=0;const uid=()=> 'app'+ ++n,p=fresh(uid),pg=p.pages[0],other=page(uid)
 p.pages.push(other)
 p.groups=[{id:'root',title:'Root',order:1},{id:'family',title:'Family',parentId:'root',order:1},{id:'type',title:'Type',parentId:'family',order:1},{id:'variant',title:'Variant',parentId:'type',order:1},{id:'standalone',title:'Standalone',order:2}]
 const b={...box(uid),id:'topic',groupId:'variant',logicalOrder:1,methodIds:['METHOD:A']}
 const e={...element(uid,'text'),id:'procedure',methodIds:['METHOD:A']}
 const helper={...box(uid),id:'helper',groupId:'standalone',logicalOrder:1}
 e.helperRefs=[{targetId:helper.id,label:'Reference'}];b.elements.push(e);pg.boxes.push(b);other.boxes.push(helper)
 const writes=[],session=createDocumentStore({initial:p,persist:doc=>{writes.push(doc)}})
 return {p,pg,other,b,e,helper,uid,writes,session}
}
const path=(d,id)=>hierarchyIndex(d).path(id).map(r=>r.object.id)

test('branch commands use one owned commit, persist, undo, redo, and do not move physical content',()=>{
 const {session,writes}=setup(),before=session.snapshot(),raw=JSON.stringify(before.pages)
 const response=session.execute({type:'reparent-branch',id:'variant',parentId:'standalone',index:0})
 assert.equal(response.changed,true);assert.deepEqual(response.selection,['variant'])
 const after=session.snapshot();assert.deepEqual(path(after,'procedure'),['standalone','variant','topic','procedure'])
 assert.equal(JSON.stringify(after.pages),raw);assert.equal(session.history().undo,1);assert.equal(writes.length,1)
 assert.equal(revisionKey(restoreSheet(exportSheet(writes[0],{embed:true}))),revisionKey(after))
 session.step('undo');assert.equal(session.snapshot(),before)
 session.step('redo');assert.equal(session.snapshot(),after)
 assert.equal(writes.length,3)
})

test('invalid current or stale commands leave committed state and history untouched',()=>{
 const {session,writes}=setup(),before=session.snapshot(),history=session.history()
 for(const command of [
  {type:'reparent-branch',id:'root',parentId:'variant'},
  {type:'reparent-branch',id:'variant',parentId:'missing'},
  {type:'promote-branch',id:'root'},
  {type:'demote-branch',id:'root',parentId:'type'},
  {type:'set-academic-links',id:'procedure',values:{helperRefs:[{targetId:'missing'}]}},
  {type:'set-branch',id:'variant',values:{presentation:{compact:'yes'}}},
  {type:'create-branch',id:'topic',title:'Duplicate'}
 ]){
  assert.throws(()=>session.execute(command),e=>!!e.diagnostic)
  assert.equal(session.snapshot(),before);assert.deepEqual(session.history(),history)
 }
 assert.equal(writes.length,0)
 const ticket=session.begin()
 session.execute({type:'set-branch',id:'variant',values:{title:'Renamed'}})
 assert.throws(()=>session.commit(ticket.token,ticket.draft),e=>e.diagnostic.code==='STALE_REQUEST')
})

test('logical lock protects ancestors and descendants while a physical move preserves the new hierarchy',()=>{
 const {session,uid,other}=setup()
 session.execute({type:'set-branch',id:'family',values:{locked:true}})
 const before=session.snapshot(),h=session.history()
 assert.throws(()=>session.execute({type:'reparent-branch',id:'variant',parentId:null}),e=>e.diagnostic.code==='LOCKED_TARGET')
 const commands=createEditCommands({session,uid,geometry:{clamp:()=>{},place:()=>({x:20,y:30})}})
 assert.throws(()=>commands.move('topic',other.id),e=>e.diagnostic.code==='LOCKED_TARGET')
 assert.equal(session.snapshot(),before);assert.deepEqual(session.history(),h)
 session.execute({type:'set-branch',id:'family',values:{locked:false}})
 const old=path(session.snapshot(),'topic');commands.move('topic',other.id)
 assert.deepEqual(path(session.snapshot(),'topic'),old)
 assert.equal(session.snapshot().pages[1].boxes.at(-1).id,'topic')
})

test('branch deletion does not silently lose inbound helpers; undo restores mapping and references',()=>{
 const {session}=setup(),before=session.snapshot()
 const result=session.execute({type:'remove-branch',id:'standalone'})
 assert.equal(result.warnings[0].code,'UNRESOLVED_HELPER')
 assert.equal(find(session.snapshot(),'procedure').helperRefs[0].unresolved,true)
 assert.equal(find(session.snapshot(),'helper'),undefined)
 session.step('undo');assert.equal(session.snapshot(),before)
 assert.equal(find(session.snapshot(),'procedure').helperRefs[0].unresolved,undefined)
})

function imports(f){
 let clears=0
 const operations=createImportOperations({session:f.session,uid:f.uid,placement:{placeGrouped:()=>{},seatSupplement:(b,areas)=>{const p=areas.keys().next().value;p.boxes.push(b);return true}},ready:async()=>{},measurements:()=>({}),readWarnings:()=>[],inspectCandidate:()=>[],clearFileAssociation:()=>clears++})
 return {operations,clears:()=>clears}
}
const outline={schemaVersion:'2.1',document:{requestedPages:2},groups:[
 {id:'main',title:'Main',order:1,boxes:[]},
 {id:'child',title:'Child',parentId:'main',order:1,boxes:[]},
 {id:'kind',title:'Kind',parentId:'child',order:1,boxes:[]},
 {id:'leaf',title:'Leaf',parentId:'kind',order:1,boxes:[]}
]}
test('coordinate-free outline-only import and later population are separate atomic transactions',async()=>{
 const f=setup(),{operations,clears}=imports(f),original=f.session.snapshot()
 const r=await operations.apply(outline,'New document')
 assert.equal(r.kind,'grouped');assert.deepEqual(path(f.session.snapshot(),'leaf'),['main','child','kind','leaf'])
 assert.equal(f.session.snapshot().pages.flatMap(p=>p.boxes).length,0);assert.equal(clears(),1)
 // Populate the selected leaf without rebuilding content; parent is supplied
 // as existing outline context in this explicitly approved grouped update.
 const patch=structuredClone(outline)
 patch.groups[3].boxes.push({id:'step',title:'Step',logicalOrder:1,methodIds:['M:1'],elements:[{id:'card',type:'procedure',steps:['One','Two']}]})
 await operations.apply(patch,'Update by ID')
 assert.equal(f.session.history().undo,2);assert.deepEqual(path(f.session.snapshot(),'card'),['main','child','kind','leaf','step','card'])
 assert.deepEqual(find(f.session.snapshot(),'step').methodIds,['M:1'])
 f.session.step('undo');assert.equal(f.session.snapshot().pages.flatMap(p=>p.boxes).length,0)
 f.session.step('undo');assert.equal(f.session.snapshot(),original)
})

test('outline append and invalid input keep existing source relationships intact',async()=>{
 const f=setup(),{operations}=imports(f),original=f.session.snapshot()
 const malformed=structuredClone(outline);malformed.groups[0].parentId='leaf'
 await assert.rejects(operations.apply(malformed,'Append'),e=>!!e.diagnostic)
 assert.equal(f.session.snapshot(),original);assert.equal(f.session.history().undo,0)
 const r=await operations.apply(outline,'Append')
 assert.equal(r.total,0);assert.deepEqual(path(f.session.snapshot(),'leaf'),['main','child','kind','leaf'])
 assert.deepEqual(f.session.snapshot().pages,original.pages)
 assert.deepEqual(f.session.snapshot().groups.slice(0,original.groups.length),original.groups)
})
