import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {autoScope,autoOptions} from '../../src/domain/layout/policy.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createCandidateLayout} from '../../src/application/layout/candidate-operations.mjs'
import {createExchangeOperations} from '../../src/application/exchange/exchange-operations.mjs'
import {createScopedTicketRegistry} from '../../src/application/session/scoped-tickets.mjs'
import {documentKey,revisionKey} from '../../src/domain/document/revision.mjs'
import {exportSheet} from '../../src/domain/document/editable-codec.mjs'

function fixture({warning=()=>[],onReflow=()=>{},onSearch=()=>{},onSolve=()=>{}}={}){
 let n=0;const uid=()=>`id${++n}`
 const project=fresh(uid),first=project.pages[0],second=page(uid),a=box(uid),b=box(uid),e=element(uid,'text'),f=element(uid,'text')
 first.boxes.push(a);second.boxes.push(b);project.pages.push(second);a.elements.push(e);b.elements.push(f)
 const session=createDocumentStore({initial:project}),calls=[]
 const geometry={uid,room:()=>({w:300}),measure:()=>({h:24}),pageObstacles:(p,items)=>items,clamp:()=>{}}
 const layout=createCandidateLayout({
  measurements:()=>({}),reflow:(b,s,w,p)=>{calls.push(['reflow',b.id]);onReflow(b,p)},
  search:function*(scope,mode,opts,warnings,p){calls.push(['search',mode,scope.kind,scope.roots.map(o=>o.id),opts.target]);onSearch(p,mode);yield 'measuring'},
  solveElements:function*(scope,opts,measure,warnings,p){calls.push(['elements',scope.roots.map(o=>o.id)]);onSolve(p);yield 'measuring'},
  contractFor:()=>({assert:()=>calls.push(['contract'])}),readRenderedWarnings:warning,inspectCandidate:warning
 })
 const registry=createScopedTicketRegistry({snapshot:session.snapshot,generation:()=>session.history().generation,tabStorage:{getItem:()=>null,setItem:()=>{}},randomBytes:n=>new Uint8Array(n)})
 const exchange=createExchangeOperations({geometry,layout,session,ticketRegistry:registry})
 return {session,calls,exchange,layout,first,second,a,b,e,f,registry}
}
const update=(e,text='Edited')=>({operation:'updateElement',elementId:e.id,changes:{text}})
const envelope=operations=>({fileType:'scoped',schemaVersion:'1.0',documentId:'d',baseRevision:'r',targetIds:[],requestId:'q',operations})
const revision=(session,operations)=>({fileType:'revision',schemaVersion:'1.0',documentId:documentKey(session.snapshot()),baseRevision:revisionKey(session.snapshot()),operations})
function scoped({session,registry,a,e},operations){
 const file={...revision(session,operations),fileType:'scoped',requestId:'request',targetIds:[a.id]}
 registry.rememberAI({...file,session:registry.aiSession,generation:session.history().generation,kind:'topic',task:'edit',method:'Edit in place',fit:false})
 return file
}

test('revision review owns selection, immutable prepared candidate and atomic undo',()=>{
 const {session,exchange,e,f}=fixture(),original=session.snapshot(),file=revision(session,[update(e),update(f,'Other')])
 const review=exchange.beginRevision(file)
 file.operations[0].changes.text='External mutation';review.operations[0].changes.text='View mutation'
 assert.throws(()=>review.apply(),/Preview the revision again/)
 const preview=review.prepare([0],'Preserve existing layout')
 preview.pages[0].boxes[0].elements[0].data.text='Preview mutation'
 assert.equal(session.snapshot(),original);assert.equal(session.history().undo,0)
 assert.equal(review.apply().changed,true)
 assert.equal(session.snapshot().pages[0].boxes[0].elements[0].data.text,'Edited')
 assert.deepEqual(session.snapshot().pages[1],original.pages[1])
 assert.throws(()=>review.apply(),/document changed/);session.step('undo');assert.deepEqual(session.snapshot(),original)
})
test('invalid selection, operation, cancellation and superseded revision cannot commit',()=>{
 const {session,exchange,e}=fixture(),original=session.snapshot(),file=revision(session,[update(e)])
 assert.throws(()=>exchange.beginRevision({...file,operations:[{operation:'invalid'}]}),/Unknown operation/)
 assert.throws(()=>exchange.beginRevision({...file,baseRevision:'wrong'}),/out of date/)
 const review=exchange.beginRevision(file)
 review.prepare([0],'Preserve existing layout')
 assert.throws(()=>review.prepare([1],'Preserve existing layout'),/Invalid selected/)
 assert.throws(()=>review.apply(),/Preview the revision again/)
 assert.throws(()=>review.prepare([0],'made up'),/Unknown revision layout/)
 const next=exchange.beginRevision(file);assert.throws(()=>review.prepare([0],'Preserve existing layout'),/document changed/)
 next.prepare([0],'Preserve existing layout');next.cancel();assert.throws(()=>next.apply(),/document changed/)
 assert.equal(session.snapshot(),original);assert.equal(session.history().undo,0)
})
test('editable revisions use selected changes; no-op review creates no history',()=>{
 const {session,exchange,e}=fixture(),file=exportSheet(session.snapshot(),{embed:true})
 file.topics[0].elements[0].text='Editable update'
 const review=exchange.beginRevision(file)
 assert.equal(review.operations.length,1)
 review.prepare([0],'Preserve existing layout');review.apply()
 assert.equal(session.snapshot().pages[0].boxes[0].elements[0].data.text,'Editable update')
 const same=exchange.beginRevision(revision(session,[update(e,'Editable update')]))
 same.prepare([0],'Preserve existing layout');assert.equal(same.apply().changed,false);assert.equal(session.history().undo,1)
})
test('scoped review uses the issued ticket and commits only its exact staged candidate',()=>{
 const f=fixture(),{session,exchange,e}=f,original=session.snapshot(),file=scoped(f,[update(e)])
 assert.throws(()=>exchange.beginScoped({...file,requestId:'forged'},new Set()),/Unknown or expired/)
 const review=exchange.beginScoped(file,new Set())
 review.draft.pages[0].boxes[0].elements[0].data.text='Tampered'
 review.ticket.targetIds.push('forged');file.operations[0].changes.text='Other'
 assert.equal(session.snapshot(),original);assert.equal(session.history().undo,0)
 assert.equal(review.apply().changed,true);assert.equal(session.snapshot().pages[0].boxes[0].elements[0].data.text,'Edited')
 session.step('undo');assert.throws(()=>review.apply(),/out of date/);assert.deepEqual(session.snapshot(),original)
})
test('cancelled and rejected scoped reviews leave the committed snapshot unchanged',()=>{
 let warn=false
 const f=fixture({warning:()=>warn?[[f.b.id,'Overlap']]:[]}),{session,exchange,e}=f,original=session.snapshot()
 const file=scoped(f,[update(e)]),review=exchange.beginScoped(file,new Set())
 review.cancel();assert.throws(()=>review.apply(),/canceled/)
 warn=true;assert.throws(()=>exchange.beginScoped(file,new Set()),/Cannot fit this update safely/)
 warn=false;assert.throws(()=>exchange.beginScoped(scoped(f,[update(e,'Text')]),new Set()),/makes no changes/)
 assert.equal(session.snapshot(),original);assert.equal(session.history().undo,0)
})

test('revision fit mutates an isolated draft, reflows only the affected topic and commits one undo',()=>{
 const {session,exchange,calls,a,b,e}=fixture(),original=session.snapshot(),{token,draft}=session.begin('revision')
 assert.equal(exchange.applyRevision([update(e)],'Fit affected topics',draft),draft)
 assert.deepEqual(calls,[['reflow',a.id]])
 assert.deepEqual(draft.pages[1].boxes[0],original.pages[1].boxes[0]);assert.equal(original.pages[0].boxes[0].elements[0].data.text,'Text')
 session.commit(token,draft);assert.equal(session.history().undo,1);assert.equal(session.snapshot().pages[0].boxes[0].elements[0].data.text,'Edited')
 session.step('undo');assert.deepEqual(session.snapshot(),original)
})
test('revision optimization is page-scoped; cram/fill use a detached document candidate and shared contract',()=>{
 const {session,exchange,calls,first,e}=fixture(),r=session.begin('revision')
 exchange.applyRevision([update(e)],'Optimize affected pages',r.draft)
 assert.deepEqual(calls,[['search','pack','page',[first.id],2],['contract']]);session.cancel(r.token)
 for(const [mode,searchMode] of [['Auto-Cram','cram'],['Auto-Fill','fill']]){
  calls.length=0;const request=session.begin('revision'),candidate=exchange.applyRevision([update(e)],mode,request.draft)
  assert.notEqual(candidate,request.draft);assert.equal(candidate.pages[0].boxes[0].elements[0].data.text,'Edited')
  assert.equal(calls[0][1],searchMode);assert.equal(calls[0][2],'document');assert.deepEqual(calls[1],['contract']);session.cancel(request.token)
 }
 assert.equal(session.history().undo,0)
})
test('scoped fit rejects new neighbor warnings without touching committed state; no-op is rejected',()=>{
 let issue=false
 const {session,exchange,a,b,e}=fixture({warning:()=>issue?[[b.id,'Overlap']]:[]}),original=session.snapshot(),t={kind:'topic',targetIds:[a.id],task:'edit',method:'Edit in place',fit:false}
 const r=session.begin('scoped');issue=true
 assert.throws(()=>exchange.prepareScoped(envelope([update(e)]),t,r.draft,new Set(),r.source),/Cannot fit this update safely/)
 session.cancel(r.token);assert.equal(session.snapshot(),original);assert.equal(session.history().undo,0)
 issue=false;const same=session.begin('scoped');assert.throws(()=>exchange.prepareScoped(envelope([update(e,'Text')]),t,same.draft,new Set(),same.source),/makes no changes/);session.cancel(same.token)
})
test('scoped fitting uses authorized topic or element only; existing unrelated warnings are tolerated',()=>{
 let overflow=true
 const {session,exchange,calls,a,b,e}=fixture({warning:()=>[...(overflow?[[e.id,'Content overflow']]:[]),[b.id,'Overlap']],onReflow:()=>{overflow=false},onSolve:()=>{overflow=false}})
 const before=new Set([JSON.stringify([b.id,'Overlap'])]);let r=session.begin('scoped')
 const t={kind:'topic',targetIds:[a.id],task:'edit',method:'Edit in place',fit:true}
 exchange.prepareScoped(envelope([update(e)]),t,r.draft,before,r.source)
 assert.deepEqual(calls,[['reflow',a.id]]);session.cancel(r.token)
 overflow=true;calls.length=0;r=session.begin('scoped')
 exchange.prepareScoped(envelope([update(e)]),{...t,kind:'element',targetIds:[e.id],element:'text'},r.draft,before,r.source)
 assert.deepEqual(calls,[['elements',[e.id]]]);session.cancel(r.token)
})
test('automatic candidate validation rejects new warnings outside scope and below-minimum type',()=>{
 let warnings=[]
 const {session,layout,a,b}=fixture({warning:()=>warnings}),p=structuredClone(session.snapshot()),scope=autoScope(p,'topic',[a.id]),opts=autoOptions(p)
 warnings=[[b.id,'Overlap']]
 assert.deepEqual(layout.validateAutomatic(scope,'pack',opts,null,warnings,p),warnings)
 assert.throws(()=>layout.validateAutomatic(scope,'pack',opts,null,[],p),/Cannot apply this layout: Overlap/)
 warnings=[];p.pages[0].boxes[0].elements[0].style.body=2
 assert.throws(()=>layout.validateAutomatic(scope,'cram',opts,null,[],p),/below the selected minimum/)
})
