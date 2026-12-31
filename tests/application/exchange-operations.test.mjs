import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {autoScope,autoOptions} from '../../src/domain/layout/policy.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createCandidateLayout} from '../../src/application/layout/candidate-operations.mjs'
import {createExchangeOperations} from '../../src/application/exchange/exchange-operations.mjs'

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
 const exchange=createExchangeOperations({geometry,layout})
 return {session,calls,exchange,layout,first,second,a,b,e,f}
}
const update=(e,text='Edited')=>({operation:'updateElement',elementId:e.id,changes:{text}})
const envelope=operations=>({fileType:'scoped',schemaVersion:'1.0',documentId:'d',baseRevision:'r',targetIds:[],requestId:'q',operations})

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
