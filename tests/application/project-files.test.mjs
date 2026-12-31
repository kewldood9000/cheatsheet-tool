import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,box} from '../../src/domain/document/defaults.mjs'
import {exportSheet} from '../../src/domain/document/editable-codec.mjs'
import {builtInLayoutPresets} from '../../src/domain/document/presets.mjs'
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
 const service=createProjectFiles({session,files,uid})
 const edit=()=>{const {token,draft}=session.begin();draft.title='Edited';session.commit(token,draft)}
 return {service,session,files,handle,opened,writes,downloads,picks,persists,edit,uid}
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
 assert.deepEqual(await f.service.save(),{kind:'failed',name:'A-B- sheet.project.json',serial:JSON.stringify(before,null,2),diagnostic:{code:'FILE_FAILURE',category:'adapter',severity:'error',operation:'project.save',targetIds:[],message:'The file operation could not be completed.'}})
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
 const superseded=f.service.open();const newer=f.service.openSelected(JSON.stringify(f.opened))
 assert.equal((await newer).kind,'opened')
 assert.equal((await superseded).kind,'stale');assert.equal(f.service.currentAssociation(),null)
})
test('new project validates page counts and atomically applies the selected preset and association',async()=>{
 const f=fixture();await f.service.open();const before=f.session.snapshot(),history=f.session.history()
 for(const pages of [0,101,1.5,NaN])assert.throws(()=>f.service.createNew({title:'Invalid',pages}),/Use 1.100 pages/)
 assert.equal(f.session.snapshot(),before);assert.deepEqual(f.session.history(),history);assert.equal(f.service.currentAssociation(),f.handle)
 const preset=builtInLayoutPresets().get('High Density')
 const result=f.service.createNew({title:'New project',pages:3,preset})
 assert.equal(result.kind,'opened');assert.equal(f.session.snapshot().title,'New project')
 assert.equal(f.session.snapshot().pages.length,3);assert.equal(f.session.snapshot().layout.columns,4)
 assert.equal(new Set(f.session.snapshot().pages.map(p=>p.id)).size,3)
 assert.equal(f.service.currentAssociation(),null);assert.equal(f.session.history().undo,history.undo+1)
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
})
test('editable restore is source-bound, detached, undoable and forbidden on populated or matching documents',async()=>{
 const f=fixture();await f.service.open();const original=f.session.snapshot()
 const imported=fresh(f.uid);imported.title='Restored';imported.pages[0].boxes.push(box(f.uid))
 const file=exportSheet(imported,{embed:true})
 assert.equal(f.service.previewRestore(exportSheet(original)),null)
 const stale=f.service.previewRestore(file);f.edit()
 assert.throws(()=>stale.apply(),/document changed/);assert.equal(f.service.currentAssociation(),f.handle)
 const review=f.service.previewRestore(file);file.settings.title='Mutated after preview'
 assert.equal(review.apply().kind,'opened');assert.equal(f.session.snapshot().title,'Restored')
 assert.equal(f.service.currentAssociation(),null);assert.equal(f.service.previewRestore(exportSheet(original)),null)
 f.session.step('undo');assert.equal(f.session.snapshot().title,'Edited')
})
test('cancelled or invalid editable restore preserves the original file association',async()=>{
 const f=fixture();await f.service.open();const before=f.session.snapshot(),bad={fileType:'editable',documentId:'other'}
 const cancelled=f.service.previewRestore(bad);cancelled.cancel()
 assert.throws(()=>cancelled.apply(),/document changed/)
 assert.throws(()=>f.service.previewRestore(bad).apply(),/Invalid editable document/)
 assert.equal(f.session.snapshot(),before);assert.equal(f.service.currentAssociation(),f.handle)
})
