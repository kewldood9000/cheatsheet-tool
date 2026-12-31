import test from 'node:test'
import assert from 'node:assert/strict'
import {diagnostic,describeFailure,diagnosticLogRecord,failure} from '../../src/domain/shared/diagnostics.mjs'
import {fresh,box,element} from '../../src/domain/document/defaults.mjs'
import {normalizeProjectDraft} from '../../src/domain/document/validation.mjs'
import {parseContent} from '../../src/domain/document/content-codec.mjs'
import {routeImportPreview} from '../../src/domain/document/import-preview.mjs'
import {applyRevisionMutations} from '../../src/domain/document/revision-commands.mjs'
import {checkRevision,documentKey,revisionKey} from '../../src/domain/document/revision.mjs'
import {autoOptions,autoScope} from '../../src/domain/layout/policy.mjs'
import {layoutContract} from '../../src/domain/layout/contract.mjs'
import {collectLayoutDiagnostics,warningTuples,collectLayoutWarnings} from '../../src/domain/layout/warnings.mjs'

const fixture=()=>{let n=0;const uid=()=>`id${++n}`,project=fresh(uid),topic=box(uid),text=element(uid,'text');topic.elements.push(text);project.pages[0].boxes.push(topic);return {project,topic,text,uid}}
test('diagnostic code and safe developer record are independent of private UI detail',()=>{
 const err=failure('LOCKED_TARGET','revision.apply','Private topic: exam answer',{targetIds:['id17','not safe title'],constraint:'effective-lock'})
 assert.equal(err.message,'Private topic: exam answer')
 const record=describeFailure(err,'exchange.review')
 assert.deepEqual(record,{code:'LOCKED_TARGET',category:'constraint',severity:'error',operation:'revision.apply',targetIds:['id17'],constraint:'effective-lock',message:'The target is locked or protected.'})
 assert(Object.isFrozen(record));assert(Object.isFrozen(record.targetIds))
 assert.deepEqual(diagnosticLogRecord(record),{code:'LOCKED_TARGET',category:'constraint',severity:'error',operation:'revision.apply',constraint:'effective-lock'})
 assert(!JSON.stringify(record).includes('exam answer'))
 const unexpected=describeFailure(new Error('Private source / secret file path'),'layout.preview')
 assert.equal(unexpected.code,'UNEXPECTED_FAILURE');assert.equal(unexpected.category,'unexpected')
 assert(!JSON.stringify(diagnosticLogRecord(unexpected)).includes('secret'))
 assert.throws(()=>diagnostic('NOT_A_CODE','test'),/Unknown diagnostic code/)
})
test('invalid schema and geometry keep the old message with stable validation metadata',()=>{
 const {project,text,uid}=fixture();text.w=0
 assert.throws(()=>normalizeProjectDraft(project),e=>e.message==='Invalid geometry'&&e.diagnostic.code==='INVALID_GEOMETRY'&&e.diagnostic.constraint==='positive-frame'&&e.diagnostic.targetIds[0]===text.id)
 assert.throws(()=>parseContent('{broken',uid),e=>e.diagnostic?.code==='INVALID_SCHEMA'&&e.diagnostic.operation==='content.decode')
 assert.throws(()=>routeImportPreview(project,'{broken',null,'New document',false),e=>e.diagnostic?.code==='INVALID_SCHEMA'&&e.diagnostic.operation==='import.preview')
})
test('revision locks and stale/wrong-document requests identify the rejected policy',()=>{
 const {project,text,uid}=fixture();text.locked=true
 const before=structuredClone(project)
 assert.throws(()=>applyRevisionMutations(project,[{operation:'updateElement',elementId:text.id,changes:{text:'New'}}],{uid}),e=>e.message==='Locked target '+text.id&&e.diagnostic.code==='LOCKED_TARGET'&&e.diagnostic.targetIds[0]===text.id)
 assert.deepEqual(project,before)
 const file={schemaVersion:'1.0',documentId:documentKey(project),baseRevision:revisionKey(project)}
 assert.throws(()=>checkRevision(project,{...file,documentId:'other'}),e=>e.diagnostic.code==='WRONG_DOCUMENT')
 assert.throws(()=>checkRevision(project,{...file,baseRevision:'stale'}),e=>e.diagnostic.code==='STALE_REQUEST'&&e.diagnostic.constraint==='base-revision')
})
test('layout contract violations retain target ID and exact constraint without reading message text',()=>{
 const {project,topic}=fixture();topic.locked=true
 const scope=autoScope(project,'document',[]),contract=layoutContract(project,scope,'pack',autoOptions(project)),candidate=structuredClone(project)
 candidate.pages[0].boxes[0].x+=10
 assert.throws(()=>contract.assert(candidate),e=>e.diagnostic.code==='UNSAFE_LAYOUT'&&e.diagnostic.constraint==='protected-object'&&e.diagnostic.targetIds[0]===topic.id)
})
test('structured warnings project to the exact original ordered UI and export tuples',()=>{
 const {project,topic,text}=fixture();topic.x=-3;topic.y=12;text.x=-3;text.w=100;text.h=1
 const facts={headingHeight:()=>10,elementMetrics:()=>({formulas:[],scrollWidth:101,height:25,invalid:true}),drawingObstacles:()=>[]}
 const before=structuredClone(project),records=collectLayoutDiagnostics(project,facts)
 assert(records.every(record=>record.operation==='layout.validate'&&record.severity==='warning'&&record.constraint))
 assert.deepEqual(records.map(r=>r.code),['OUTSIDE_MARGINS','OUTSIDE_TOPIC','CONTENT_OVERFLOW','INVALID_RENDERED_CONTENT'])
 assert.deepEqual(warningTuples(records),[[topic.id,'Outside margins'],[text.id,'Outside topic'],[text.id,'Content overflow'],[text.id,'Check math, graph or image']])
 assert.deepEqual(collectLayoutWarnings(project,facts),warningTuples(records))
 assert.deepEqual(project,before)
})
