import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh} from '../../src/domain/document/defaults.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createProjectFiles} from '../../src/application/session/project-files.mjs'

const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve}}
const namedError=name=>Object.assign(Error(name),{name})
function fixture(overrides={}){
 let id=0;const uid=()=> 'id'+ ++id
 const initial=fresh(uid),writes=[],downloads=[],picks=[],persists=[]
 initial.title='A/B: sheet'
 const session=createDocumentStore({initial,persist:p=>persists.push(p)})
 const handle=Symbol('opaque file'),opened=fresh(uid);opened.title='Opened'
 const files={canSave:()=>true,canOpen:()=>true,pickSave:async name=>{picks.push(name);return Symbol('saved file')},
  pickOpen:async()=>handle,readHandle:async h=>{assert.equal(h,handle);return JSON.stringify(opened)},
  writeHandle:async(h,s)=>writes.push([h,s]),readText:async file=>file,download:(...args)=>downloads.push(args),...overrides}
 const service=createProjectFiles({session,files})
 const edit=()=>{const {token,draft}=session.begin();draft.title='Edited';session.commit(token,draft)}
 return {service,session,files,handle,opened,writes,downloads,picks,persists,edit}
}
test('download fallback serializes the current snapshot without editing history',async()=>{
 const f=fixture({canSave:()=>false}),before=f.session.snapshot()
 assert.deepEqual(await f.service.save(),{kind:'downloaded'})
 assert.deepEqual(f.downloads,[['A-B- sheet.project.json',JSON.stringify(before,null,2)]])
 assert.equal(f.session.snapshot(),before);assert.equal(f.session.history().undo,0);assert.equal(f.persists.length,0)
})
test('opaque Save handle is reused by Save and replaced by Save As',async()=>{
 const f=fixture();let saving=0
 assert.equal((await f.service.save(false,()=>saving++)).kind,'saved')
 const first=f.service.currentAssociation()
 assert.equal((await f.service.save()).kind,'saved');assert.equal(f.writes[1][0],first)
 assert.equal((await f.service.save(true)).kind,'saved');assert.notEqual(f.service.currentAssociation(),first)
 assert.equal(f.picks.length,2);assert.equal(saving,1);assert.equal(f.session.history().undo,0)
 f.service.clearAssociation();assert.equal(f.service.currentAssociation(),null)
})
test('single writer rejects overlapping saves and does not write after a stale picker',async()=>{
 const picker=deferred(),f=fixture({pickSave:()=>picker.promise})
 const pending=f.service.save();assert.equal((await f.service.save(true)).kind,'busy')
 f.edit();picker.resolve(Symbol('late'));assert.equal((await pending).kind,'stale')
 assert.deepEqual(f.writes,[]);assert.equal(f.service.currentAssociation(),null)
})
test('a completed stale write does not adopt the old document file association',async()=>{
 const write=deferred(),started=deferred(),f=fixture({writeHandle:()=>{started.resolve();return write.promise}})
 const pending=f.service.save();await started.promise;f.edit();write.resolve()
 assert.equal((await pending).kind,'saved-earlier');assert.equal(f.service.currentAssociation(),null)
 assert.equal(f.session.snapshot().title,'Edited');assert.equal(f.session.history().undo,1)
})
test('failed save returns the original download payload, whereas cancel produces no side effects',async()=>{
 const f=fixture({writeHandle:async()=>{throw Error('Denied')}}),before=f.session.snapshot()
 assert.deepEqual(await f.service.save(),{kind:'failed',name:'A-B- sheet.project.json',serial:JSON.stringify(before,null,2)})
 assert.deepEqual(f.downloads,[]);assert.equal(f.service.currentAssociation(),null);assert.equal(f.session.history().undo,0)
 f.files.pickSave=async()=>{throw namedError('AbortError')}
 assert.equal((await f.service.save()).kind,'cancelled');assert.equal(f.session.snapshot(),before)
})
test('native open commits once and selected-file open clears the association',async()=>{
 const f=fixture();assert.equal((await f.service.open()).kind,'opened')
 assert.equal(f.service.currentAssociation(),f.handle);assert.equal(f.session.snapshot().title,'Opened')
 assert.equal(f.session.history().undo,1);assert.equal(f.persists.length,1)
 const next={...f.opened,title:'Selected'}
 assert.equal((await f.service.openSelected(JSON.stringify(next))).kind,'opened')
 assert.equal(f.service.currentAssociation(),null);assert.equal(f.session.snapshot().title,'Selected');assert.equal(f.persists.length,2)
})
test('open cancellation, picker security fallback and malformed native files leave the session untouched',async()=>{
 const f=fixture(),before=f.session.snapshot()
 for(const [name,kind] of [['AbortError','cancelled'],['SecurityError','fallback'],['Error','failed']]){
  f.files.pickOpen=async()=>{throw namedError(name)};assert.equal((await f.service.open()).kind,kind)
 }
 f.files.canOpen=()=>false;assert.equal((await f.service.open()).kind,'fallback')
 assert.equal((await f.service.openSelected('{bad')).kind,'failed')
 assert.equal((await f.service.openSelected('{}')).kind,'failed')
 assert.equal(f.session.snapshot(),before);assert.deepEqual(f.persists,[])
})
test('stale or superseded file opens cannot replace the current document',async()=>{
 const read=deferred(),f=fixture({readHandle:()=>read.promise})
 const pending=f.service.open();f.edit();read.resolve(JSON.stringify(f.opened))
 assert.equal((await pending).kind,'stale');assert.equal(f.session.snapshot().title,'Edited')
 const {token}=f.session.begin('file-open');f.session.begin('file-open')
 assert.equal(f.service.acceptOpen(token,f.opened).kind,'stale');assert.equal(f.service.currentAssociation(),null)
})
