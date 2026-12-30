import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,box,element} from '../../src/domain/document/defaults.mjs'
import {openDocumentSession} from '../../src/application/session/open-session.mjs'
import {createDocumentView} from '../../src/presentation/document/document-view.mjs'
import {createBrowserProjectStorage} from '../../src/infrastructure/storage/browser-project.mjs'

function fixture({saved,preset,generation=0,failSave=false,failRead=false}={}){
 let n=0
 const uid=()=> 'u'+ ++n, writes=[],generations=[]
 const storage={
  readProject:()=>{if(failRead)throw Error('Cannot recover');return saved},
  readDefaultPreset:()=>preset,
  readGeneration:()=>generation,
  writeGeneration:value=>generations.push(value),
  persist:project=>{if(failSave)throw Error('Quota');writes.push(project)}
 }
 return {...openDocumentSession({uid,storage}),storage,uid,writes,generations}
}
test('new session uses the default preset without saving or adding history',()=>{
 const preset={layout:{columns:3},style:{body:7},mode:'Balanced'}
 const f=fixture({preset,generation:9})
 assert.equal(f.recoveryFailed,false)
 assert.equal(f.session.snapshot().layout.columns,3)
 assert.equal(f.session.snapshot().layout.behavior,'Flexible')
 assert.equal(f.session.snapshot().style.body,7)
 assert.deepEqual(f.session.history(),{undo:0,redo:0,generation:9,dirty:false})
 assert.deepEqual(f.writes,[]);assert.deepEqual(f.generations,[])
})
test('stored document takes precedence over the default and recovery is detached',()=>{
 let n=0;const saved=fresh(()=> 'original'+ ++n)
 saved.title='Saved';saved.style.body=11
 const f=fixture({saved,preset:{style:{body:7},mode:'Balanced'},generation:7})
 assert.equal(f.recoveryFailed,false)
 assert.equal(f.session.snapshot().title,'Saved')
 assert.equal(f.session.snapshot().style.body,11)
 assert.notEqual(f.session.snapshot(),saved)
 saved.title='External';assert.equal(f.session.snapshot().title,'Saved')
 assert.deepEqual(f.writes,[]);assert.deepEqual(f.generations,[])
})
test('corrupt recovery or invalid preset returns the original blank without overwriting storage',()=>{
 for(const input of [{saved:null},{saved:{}},{failRead:true},{preset:{layout:{columns:99}}}]){
  const f=fixture(input)
  assert.equal(f.recoveryFailed,true)
  assert.equal(f.session.snapshot().title,'Untitled cheatsheet')
  assert.equal(f.session.snapshot().pages.length,1)
  assert.equal(f.session.snapshot().layout,undefined)
  assert.equal(f.session.history().undo,0)
  assert.deepEqual(f.writes,[])
 }
})
test('restored generation advances only on commit and failed save leaves accepted changes dirty',()=>{
 const f=fixture({generation:12,failSave:true})
 const {token,draft}=f.session.begin('edit');draft.title='Accepted'
 const result=f.session.commit(token,draft)
 assert.equal(result.saved,false)
 assert.equal(result.dirty,true)
 assert.equal(f.session.snapshot().title,'Accepted')
 assert.deepEqual(f.generations,[13])
 assert.equal(f.session.history().undo,1)
})
test('document view binds immutable reads to current session and explicit drafts to their own queries',()=>{
 const f=fixture(),view=createDocumentView({session:f.session,uid:f.uid,readDefaultPreset:f.storage.readDefaultPreset})
 const {token,draft}=f.session.begin()
 const b=box(f.uid),e=element(f.uid,'text')
 b.elements.push(e);draft.pages[0].boxes.push(b)
 const candidate=view.projectQueries(draft)
 assert.equal(candidate.find(e.id),e)
 assert.equal(view.find(e.id),undefined)
 assert.equal(candidate.parent(e),b)
 f.session.commit(token,draft)
 assert.equal(view.find(e.id).id,e.id)
 assert.ok(Object.isFrozen(view.find(e.id)))
 assert.ok(Object.isFrozen(view.types.table.rows))
 assert.equal(view.resolveSelection([e.id]).kind,'element')
 assert.equal(view.validId.test('bad id'),false)
 assert.notEqual(view.page().id,view.page().id)
})
test('browser project storage preserves storage keys and distinguishes absence from corrupt data',()=>{
 const memory=()=>{const map=new Map();return {getItem:key=>map.has(key)?map.get(key):null,setItem:(key,value)=>map.set(key,value)}}
 const local=memory(),tab=memory(),adapter=createBrowserProjectStorage({local:()=>local,tab:()=>tab})
 assert.equal(adapter.readProject(),undefined)
 local.setItem('sheet-v1','null')
 assert.equal(adapter.readProject(),null)
 local.setItem('sheet-v1','{bad')
 assert.throws(()=>adapter.readProject())
 local.setItem('defaultLayout','not json')
 assert.equal(adapter.readDefaultPreset(),null)
 adapter.persist({title:'Stored'})
 assert.equal(local.getItem('sheet-v1'),'{"title":"Stored"}')
 assert.deepEqual(adapter.readProject(),{title:'Stored'})
 adapter.writeGeneration(13)
 assert.equal(tab.getItem('sheet-ai-generation-v1'),'13')
 assert.equal(adapter.readGeneration(),13)
 tab.setItem('sheet-ai-generation-v1','-1');assert.equal(adapter.readGeneration(),0)
 const blocked=createBrowserProjectStorage({local:()=>{throw Error('Denied')},tab:()=>{throw Error('Denied')}})
 assert.throws(()=>blocked.readProject());assert.throws(()=>blocked.persist({}))
 assert.equal(blocked.readDefaultPreset(),null);assert.equal(blocked.readGeneration(),0)
})
