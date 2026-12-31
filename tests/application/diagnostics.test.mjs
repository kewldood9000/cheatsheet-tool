import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh} from '../../src/domain/document/defaults.mjs'
import {documentKey,revisionKey} from '../../src/domain/document/revision.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createScopedTicketRegistry} from '../../src/application/session/scoped-tickets.mjs'
import {createProjectFiles} from '../../src/application/session/project-files.mjs'
import {createOverflowOperations} from '../../src/application/layout/overflow-operations.mjs'

const fixture=options=>{let n=0;const uid=()=>`u${++n}`,session=createDocumentStore({initial:fresh(uid),...options});return {uid,session}}
test('stale review, unchanged commit and failed persistence have distinct diagnostics without extra writes',()=>{
 const emitted=[],{session}=fixture({persist:()=>{throw Error('private quota details')},onGeneration:()=>{throw Error('private session data')},reportDiagnostic:r=>emitted.push(r)})
 const same=session.begin();assert.equal(session.commit(same.token,same.draft).diagnostic.code,'NO_CHANGES')
 const before=session.begin('preview'),edit=session.begin();edit.draft.title='Edited'
 const outcome=session.commit(edit.token,edit.draft)
 assert.equal(outcome.saved,false);assert.equal(outcome.saveError,'private quota details')
 assert.equal(outcome.diagnostic.code,'STORAGE_FAILURE');assert.equal(outcome.diagnostic.operation,'session.persist')
 assert.equal(emitted[0].code,'STORAGE_FAILURE');assert.equal(emitted[0].operation,'session.generation')
 assert(!JSON.stringify([outcome.diagnostic,...emitted]).includes('private'))
 assert.throws(()=>session.commit(before.token,before.draft),e=>e.diagnostic.code==='STALE_REQUEST')
 assert.equal(session.history().undo,1);assert.equal(session.snapshot().title,'Edited')
})
test('failure of the developer diagnostic sink cannot block a successful commit',()=>{
 const {session}=fixture({onGeneration:()=>{throw Error('generation')},reportDiagnostic:()=>{throw Error('sink')}})
 const {token,draft}=session.begin();draft.title='Saved'
 assert.equal(session.commit(token,draft).changed,true);assert.equal(session.snapshot().title,'Saved')
})
test('scoped authorization rejection distinguishes unknown ticket, unauthorized scope and stale generation',()=>{
 const {session}=fixture(),registry=createScopedTicketRegistry({snapshot:session.snapshot,generation:()=>session.history().generation,tabStorage:{getItem:()=>null,setItem:()=>{}},randomBytes:n=>new Uint8Array(n)})
 const source=session.snapshot(),file={schemaVersion:'1.0',fileType:'scoped',documentId:documentKey(source),baseRevision:revisionKey(source),requestId:'request',targetIds:['topic']}
 assert.throws(()=>registry.issuedAI(file),e=>e.diagnostic.code==='UNKNOWN_REQUEST')
 registry.rememberAI({...file,session:registry.aiSession,generation:0})
 assert.throws(()=>registry.issuedAI({...file,targetIds:['other']}),e=>e.diagnostic.code==='UNAUTHORIZED_SCOPE'&&e.diagnostic.targetIds[0]==='topic')
 const {token,draft}=session.begin();draft.title='Intervening edit';session.commit(token,draft);session.step('undo')
 assert.throws(()=>registry.issuedAI(file),e=>e.diagnostic.code==='STALE_REQUEST'&&e.diagnostic.constraint==='session-generation')
})
test('malformed editable file versus adapter failure retain different diagnostic categories',async()=>{
 const {session,uid}=fixture(),original=session.snapshot(),files={canOpen:()=>true,pickOpen:async()=>{throw Error('private path')},readText:async()=>'{broken'}
 const projectFiles=createProjectFiles({session,uid,files})
 const malformed=await projectFiles.openSelected({}),denied=await projectFiles.open()
 assert.equal(malformed.kind,'failed');assert.equal(malformed.diagnostic.code,'INVALID_SCHEMA');assert.equal(malformed.diagnostic.operation,'project.decode')
 assert.equal(denied.kind,'failed');assert.equal(denied.diagnostic.code,'FILE_FAILURE');assert(!JSON.stringify(denied.diagnostic).includes('private path'))
 assert.equal(session.snapshot(),original);assert.equal(session.history().undo,0)
})
test('unexpected overflow failure is distinct from expected readiness error and leaves the source untouched',async()=>{
 const {session}=fixture(),original=session.snapshot()
 const operations=createOverflowOperations({session,ready:async()=>{},readWarnings:()=>{throw Error('private unexpected failure')}})
 const result=await operations.repairAll()
 assert.equal(result.kind,'failed');assert.equal(result.diagnostic.code,'UNEXPECTED_FAILURE');assert.equal(result.diagnostic.operation,'overflow.repair')
 assert(!JSON.stringify(result.diagnostic).includes('private'))
 assert.equal(session.snapshot(),original);assert.equal(session.history().undo,0)
})
