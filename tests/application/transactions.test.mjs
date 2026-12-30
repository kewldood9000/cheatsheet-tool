import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh} from '../../src/domain/document/defaults.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'

function setup(options={}){
 let id=0,initial=fresh(()=> 'o'+ ++id),writes=0,saves=0
 const store=createDocumentStore({
  initial,onGeneration:()=>writes++,
  persist:value=>{saves++;return options.persist?.(value)},
  historyLimit:options.historyLimit??55
 })
 const rename=title=>{const {token,draft}=store.begin();draft.title=title;return store.commit(token,draft)}
 return {store,rename,initial,current:store.snapshot,writes:()=>writes,saves:()=>saves}
}
test('review is detached, immutable, and commits exactly once',()=>{
 const f=setup(),before=f.current(),{token,source,draft}=f.store.begin('layout')
 assert.throws(()=>source.title='edit',TypeError)
 draft.title='reviewed'
 const staged=f.store.stage(token,draft)
 assert.equal(f.current(),before)
 assert.equal(f.writes(),0);assert.equal(f.saves(),0);assert.equal(f.store.history().undo,0)
 assert.throws(()=>staged.title='edit',TypeError)
 draft.title='changed after review'
 const result=f.store.apply(token)
 assert.equal(f.current().title,'reviewed')
 assert.equal(result.undo,1);assert.equal(result.generation,1);assert.equal(f.writes(),1);assert.equal(f.saves(),1)
 assert.throws(()=>f.store.apply(token),/changed|canceled/)
})
test('an edit and undo back to identical content still invalidate a review',()=>{
 const f=setup(),{token,source,draft}=f.store.begin('layout')
 draft.title='reviewed';f.store.stage(token,draft)
 f.rename('other')
 f.store.step('undo')
 assert.deepEqual(f.current(),source)
 assert.equal(f.store.history().generation,2)
 assert.throws(()=>f.store.apply(token),/changed|canceled/)
 assert.equal(f.store.history().redo,1)
 assert.equal(f.writes(),2);assert.equal(f.saves(),2)
})
test('latest request on the same channel supersedes old work; cancellation is atomic',()=>{
 const f=setup(),a=f.store.begin('open'),b=f.store.begin('open')
 a.draft.title='old';b.draft.title='new'
 assert.equal(f.store.isCurrent(a.token),false)
 assert.throws(()=>f.store.commit(a.token,a.draft))
 assert.equal(f.store.cancel(b.token),true)
 assert.throws(()=>f.store.commit(b.token,b.draft))
 assert.equal(f.store.history().undo,0);assert.equal(f.writes(),0);assert.equal(f.saves(),0)
})
test('no-op and failed validation preserve document, history, persistence and generation',()=>{
 const f=setup();f.rename('one');f.store.step('undo')
 const before=f.current(),history=f.store.history(),counts=[f.writes(),f.saves()]
 let a=f.store.begin()
 assert.equal(f.store.commit(a.token,a.draft).changed,false)
 a=f.store.begin();assert.equal(f.store.stage(a.token,a.draft),null)
 a=f.store.begin();a.draft.pages=[]
 assert.throws(()=>f.store.commit(a.token,a.draft))
 assert.equal(f.current(),before);assert.deepEqual(f.store.history(),history)
 assert.deepEqual([f.writes(),f.saves()],counts)
})
test('failed persistence leaves accepted state available and history recoverable',()=>{
 let fail=true
 const f=setup({persist:()=>{if(fail)throw Error('quota');return true}})
 const a=f.rename('unsaved')
 assert.equal(a.saved,false);assert.equal(a.saveError,'quota');assert.equal(a.dirty,true)
 assert.equal(f.current().title,'unsaved');assert.equal(a.undo,1)
 fail=false
 const b=f.store.step('undo')
 assert.equal(b.saved,true);assert.equal(b.dirty,false);assert.equal(b.redo,1)
})
test('history is bounded and a new accepted operation discards redo',()=>{
 const f=setup({historyLimit:2})
 for(const title of ['one','two','three'])f.rename(title)
 assert.equal(f.store.history().undo,2)
 f.store.step('undo');f.store.step('undo')
 assert.equal(f.current().title,'one')
 assert.equal(f.store.step('undo').changed,false)
 f.store.step('redo');assert.equal(f.current().title,'two')
 f.rename('four');assert.equal(f.store.history().redo,0)
})
test('the store owns its source and cannot be changed through an external reference',()=>{
 const f=setup(),pending=f.store.begin('layout'),before=f.current()
 f.initial.title='external fixture mutation'
 f.initial.pages[0].title='mutated page'
 assert.throws(()=>f.current().title='overwrite',TypeError)
 assert.throws(()=>f.current().pages[0].boxes.push({}),TypeError)
 assert.throws(()=>f.current().pages[0].title='overwrite',TypeError)
 assert.equal(f.current(),before)
 assert.equal(f.store.isCurrent(pending.token),true)
 f.store.cancel(pending.token)
 assert.equal(f.store.history().undo,0);assert.equal(f.saves(),0)
 assert.equal(f.store.recordLegacy,undefined)
})
test('generation resumes at the supplied tab value and notifies only accepted changes',()=>{
 const current=fresh(()=> 'pageid'),events=[]
 const store=createDocumentStore({initial:current,initialGeneration:12,onGeneration:n=>events.push(n)})
 const request=store.begin();request.draft.title='updated';store.commit(request.token,request.draft)
 const noChange=store.begin();store.commit(noChange.token,noChange.draft)
 store.step('undo');store.step('redo')
 assert.deepEqual(events,[13,14,15]);assert.equal(store.history().generation,15)
})
test('accepted state and history are detached from caller-owned drafts and persistence values',()=>{
 let persisted
 const store=createDocumentStore({initial:fresh(()=> 'id'),persist:value=>{persisted=value}})
 const {token,draft}=store.begin();draft.title='Accepted';store.commit(token,draft)
 const accepted=store.snapshot()
 draft.title='Changed after commit';persisted.pages[0].title='Changed by adapter'
 assert.equal(accepted.title,'Accepted');assert.notEqual(accepted.pages[0].title,persisted.pages[0].title)
 store.step('undo');store.step('redo');assert.equal(store.snapshot(),accepted)
})
