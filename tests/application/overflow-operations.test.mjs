import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,box,element} from '../../src/domain/document/defaults.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createOverflowOperations} from '../../src/application/layout/overflow-operations.mjs'

function fixture({ready=async()=>{},reject=false}={}){
 let n=0;const uid=()=> 'u'+ ++n,p=fresh(uid),b=box(uid),e=element(uid,'text');b.id='box';e.id='text';b.elements.push(e);p.pages[0].boxes.push(b)
 const writes=[],session=createDocumentStore({initial:p,persist:d=>writes.push(d)}),warnings=[['text','Content overflow']]
 const operations=createOverflowOperations({session,ready,readWarnings:()=>warnings,inspectCandidate:d=>{
  const e=d.pages[0].boxes[0].elements[0]
  return !e.style.scale?warnings:reject?[['text','Overlap']]:[]
 },contractFor:()=>({assert:()=>{}}),measurements:()=>({}),repairTopic:b=>{b.elements[0].style.scale=.9}})
 return {session,writes,operations}
}
test('safe overflow repair commits one candidate and reports the remaining warning count',async()=>{
 const f=fixture(),old=f.session.snapshot(),result=await f.operations.repairAll()
 assert.equal(result.kind,'repaired');assert.deepEqual([result.count,result.remaining,result.scaled],[1,0,1]);assert.equal(f.session.history().undo,1);assert.equal(f.writes.length,1);f.session.step('undo');assert.deepEqual(f.session.snapshot(),old)
})
test('new warning causes the affected box to revert and rejects unsafe repair',async()=>{
 const f=fixture({reject:true}),old=f.session.snapshot(),result=await f.operations.repairAll()
 assert.deepEqual(result,{kind:'unchanged',remaining:1,diagnostic:{code:'NO_CHANGES',category:'outcome',severity:'info',operation:'overflow.repair',targetIds:[],message:'The operation makes no changes.'}});assert.equal(f.session.snapshot(),old);assert.deepEqual(f.writes,[])
})
test('repair readiness errors and stale sessions do not commit',async()=>{
 const failed=fixture({ready:async()=>{throw Error('Fonts')}});assert.deepEqual(await failed.operations.repairAll(),{kind:'readiness-failed',message:'Fonts',diagnostic:{code:'READINESS_FAILURE',category:'adapter',severity:'error',operation:'overflow.ready',targetIds:[],message:'The renderer was not ready.'}});assert.deepEqual(failed.writes,[])
 let release;const f=fixture({ready:()=>new Promise(r=>{release=r})}),pending=f.operations.repairAll(),{token,draft}=f.session.begin();draft.title='Edited';f.session.commit(token,draft);release();assert.deepEqual(await pending,{kind:'stale',diagnostic:{code:'STALE_REQUEST',category:'conflict',severity:'error',operation:'overflow.repair',targetIds:[],message:'The source changed or the request was canceled.'}});assert.equal(f.writes.length,1);assert.equal(f.session.snapshot().title,'Edited')
})
