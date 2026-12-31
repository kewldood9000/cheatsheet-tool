import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh} from '../../src/domain/document/defaults.mjs'
import {documentKey,revisionKey} from '../../src/domain/document/revision.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createScopedTicketRegistry} from '../../src/application/session/scoped-tickets.mjs'

function fixture(){
 let n=0,entropy=0
 const project=fresh(()=>`id${++n}`),session=createDocumentStore({initial:project})
 const storage=new Map(),tabStorage={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}
 const create=(port=tabStorage)=>createScopedTicketRegistry({snapshot:session.snapshot,generation:()=>session.history().generation,tabStorage:port,randomBytes:length=>new Uint8Array(length).fill(++entropy)})
 const registry=create()
 const ticket=(requestId='request')=>({session:registry.aiSession,generation:session.history().generation,documentId:documentKey(session.snapshot()),baseRevision:revisionKey(session.snapshot()),requestId,targetIds:['topic','element'],task:'edit'})
 const response=t=>({schemaVersion:'1.0',fileType:'scoped',documentId:t.documentId,baseRevision:t.baseRevision,requestId:t.requestId,targetIds:[...t.targetIds]})
 return {session,storage,create,registry,ticket,response}
}
test('issued scoped request survives same-tab reload without exposing mutable authority',()=>{
 const {registry,storage,create,ticket,response}=fixture(),t=ticket(),file=response(t)
 registry.rememberAI(t)
 assert.equal(storage.get('sheet-ai-session-v1'),registry.aiSession)
 assert.equal(JSON.parse(storage.get('ai-scope/'+t.documentId)).length,1)
 assert.deepEqual(create().issuedAI(file),t)
 t.targetIds.reverse();assert.deepEqual(registry.issuedAI(file).targetIds,['topic','element'])
 const result=registry.issuedAI(file);result.targetIds.push('forged')
 assert.deepEqual(registry.issuedAI(file).targetIds,['topic','element'])
})
test('unknown, forged, reordered and cross-tab responses lack authority',()=>{
 const {registry,create,ticket,response}=fixture(),t=ticket(),file=response(t)
 assert.throws(()=>registry.issuedAI(file),/Unknown or expired/)
 registry.rememberAI(t)
 assert.throws(()=>registry.issuedAI({...file,targetIds:['element','topic']}),/returned target differs/)
 assert.throws(()=>registry.issuedAI({...file,fileType:'revision'}),/returned target differs/)
 assert.throws(()=>registry.issuedAI({...file,requestId:'forged'}),/Unknown or expired/)
 const emptyTab={getItem:()=>null,setItem:()=>{}}
 assert.throws(()=>create(emptyTab).issuedAI(file),/Unknown or expired/)
 assert.throws(()=>registry.issuedAI({...file,documentId:'another'}),/Different document/)
})
test('edit and undo invalidate old requests even once the source fingerprint returns',()=>{
 const {session,registry,ticket,response,create}=fixture(),t=ticket(),file=response(t)
 registry.rememberAI(t)
 const {token,draft}=session.begin('edit');draft.title='Edited';session.commit(token,draft)
 assert.throws(()=>registry.issuedAI(file),/out of date/)
 session.step('undo');assert.equal(revisionKey(session.snapshot()),t.baseRevision)
 assert.throws(()=>registry.issuedAI(file),/AI request is out of date/)
 assert.throws(()=>create().issuedAI(file),/AI request is out of date/)
 registry.rememberAI({...t,requestId:'stale'});assert.throws(()=>registry.issuedAI({...file,requestId:'stale'}),/Unknown or expired/)
})
test('bounded memory and tab history retain the same 80 and 24 request limits',()=>{
 const {registry,storage,create,ticket,response}=fixture()
 for(let i=0;i<81;i++)registry.rememberAI(ticket('r'+i))
 const stored=JSON.parse(storage.get('ai-scope/'+ticket().documentId))
 assert.equal(stored.length,24);assert.equal(stored[0].requestId,'r80');assert.equal(stored.at(-1).requestId,'r57')
 assert.throws(()=>registry.issuedAI(response(ticket('r0'))),/Unknown or expired/)
 assert.equal(registry.issuedAI(response(ticket('r1'))).requestId,'r1')
 const reloaded=create();assert.throws(()=>reloaded.issuedAI(response(ticket('r56'))),/Unknown or expired/)
 assert.equal(reloaded.issuedAI(response(ticket('r57'))).requestId,'r57')
})
test('unavailable tab storage falls back to session memory without granting authority to another session',()=>{
 const {create,ticket,response}=fixture(),fail={getItem:()=>{throw Error('unavailable')},setItem:()=>{throw Error('unavailable')}}
 const registry=create(fail),t={...ticket(),session:registry.aiSession},file=response(t)
 registry.rememberAI(t);assert.deepEqual(registry.issuedAI(file),t)
 assert.throws(()=>create(fail).issuedAI(file),/Unknown or expired/)
})
