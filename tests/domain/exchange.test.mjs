import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {fresh,box,element} from '../../src/domain/document/defaults.mjs'
import {dataFields} from '../../src/domain/document/content.mjs'
import {documentKey,revisionKey,checkRevision} from '../../src/domain/document/revision.mjs'
import {exportSheet,restoreSheet,fullChanges} from '../../src/domain/document/editable-codec.mjs'
import {permittedAI,scopedFields,exactFields,validateNew,nativeData} from '../../src/domain/document/scoped-policy.mjs'

// These digests were captured using the Phase 4 implementation before extraction.
const historical=[
 ['circuit','rd43ae03d-546d3057','c5e4056767c844be5d604a7a89bd8e3ee2c26af92bd32c2b31e9adcd2cc1ceb0','d2026375888cba4cb876c8c0a843f1cb8370d231fc6278779802bbf6fa3c703c'],
 ['final','r346e17bf-2f0d2fdf','d018ef04edd1d97d1814be274c90e86d96a772af14c299f346752749bf32cc6c','5c699f3dce5ae75e9ac5d9d470bb2ef2f31fac091808412186be45d4b3f2b721'],
 ['signals','r8011275d-abd52683','ece6c36e994f8b53a48f91e629b4a29509fba82a79b79c977b8743a11e4ed541','6fe6ddf59c1a6c56ff568f44bd7e04f500ea80a3fc47f2129f0e3cdb9163e8b8']
]
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
for(const [name,revision,content,editable] of historical)test('Phase 4 exchange bytes and fingerprint: '+name,()=>{
 const p=JSON.parse(fs.readFileSync(new URL('../../examples/'+name+'.project.json',import.meta.url),'utf8'))
 const report={metrics:{testMetric:42},warnings:[['x','test warning']]}
 assert.equal(revisionKey(p),revision)
 assert.equal(digest(exportSheet(p,{full:false})),content)
 assert.equal(digest(exportSheet(p,report)),editable)
 assert.equal(digest(exportSheet(p,{...report,embed:true})),editable)
})

function fixture(){
 let n=0;const uid=()=>`record${++n}`
 const p=fresh(uid),b=box(uid),e=element(uid,'formula'),image=element(uid,'image')
 e.data.latex='V=IR';image.data.src='data:image/png;base64,AAAA';b.elements.push(e,image);p.pages[0].boxes.push(b)
 return {p,b,e,image}
}
test('revision identity preserves key order independence, nested ID exclusion and exact guards',()=>{
 const {p,e}=fixture(),original=revisionKey(p),reverse=o=>Object.fromEntries(Object.entries(o).reverse())
 assert.equal(revisionKey(reverse(p)),original)
 e.data.id='redundant';assert.equal(revisionKey(p),original)
 const envelope={schemaVersion:'1.0',documentId:documentKey(p),baseRevision:original}
 checkRevision(p,envelope)
 assert.throws(()=>checkRevision(p,{...envelope,schemaVersion:'2.0'}),/Unsupported revision schema/)
 assert.throws(()=>checkRevision(p,{...envelope,documentId:'different'}),/Different document/)
 p.pages[0].boxes[0].elements.reverse();assert.throws(()=>checkRevision(p,envelope),/out of date/)
 delete p.documentId;assert.equal(documentKey(p),p.pages[0].id)
})
test('editable image asset references, embedded restoration, content filtering and detachment',()=>{
 const {p,b,e,image}=fixture(),fingerprint=revisionKey(p)
 const referenced=exportSheet(p),embedded=exportSheet(p,{embed:true}),content=exportSheet(p,{full:false})
 assert.equal(referenced.topics[0].elements[1].assetId,image.id)
 assert.equal(referenced.topics[0].elements[1].src,undefined)
 assert.equal(content.topics[0].elements[1].src,image.data.src)
 assert.throws(()=>restoreSheet(referenced),/references external image data/)
 const restored=restoreSheet(embedded);assert.equal(revisionKey(restored),fingerprint)
 assert.deepEqual(fullChanges(p,embedded),[])
 restored.style.body=20;assert.equal(embedded.settings.style.body,p.style.body)
 embedded.topics[0].elements[0].latex='I=V/R';embedded.topics[0].placement.x=30
 assert.deepEqual(fullChanges(p,embedded),[
  {operation:'updateLayout',targetId:b.id,changes:{x:30}},
  {operation:'updateElement',elementId:e.id,changes:{latex:'I=V/R'}}
 ])
 assert.equal(revisionKey(p),fingerprint)
 embedded.topics[0].elements[1].id=e.id;assert.throws(()=>fullChanges(p,embedded),/duplicate ID/)
 assert.deepEqual(dataFields({type:'formula',id:'ignored',latex:'V',extra:123}),{type:'formula',latex:'V'})
 assert.throws(()=>dataFields({type:'unknown'}),/Unknown element type/)
})
test('scoped task permissions and native response constraints are independent of the UI',()=>{
 assert.deepEqual(permittedAI({task:'edit',method:'Append',kind:'topic'}),['addElement'])
 assert.deepEqual(permittedAI({task:'edit',method:'Replace contents',remove:true,format:true}),['replaceContents','updateFormatting','updateLayout','tableWidths'])
 assert.deepEqual(permittedAI({task:'organize',kind:'document'}),['moveElement','moveTopic','mergeTopic'])
 assert.deepEqual(permittedAI({task:'edit',method:'Edit in place',kind:'element',element:'formula',remove:true}),['updateElement','removeElement'])
 assert.throws(()=>scopedFields.addElement.push('unauthorized'),TypeError)
 exactFields({operation:'addElement',topicId:'t',element:{}},['operation',...scopedFields.addElement],'addElement')
 assert.throws(()=>exactFields({operation:'addTopic',other:1},['operation','topic'],'addTopic'),/Unsupported addTopic field/)
 assert.throws(()=>exactFields({operation:'addTopic'},['operation','topic'],'addTopic'),/Missing addTopic field/)
 validateNew({type:'formula',id:'valid',latex:'V'})
 assert.throws(()=>validateNew({type:'formula',id:'bad id',latex:'V'}),/unique ID/)
 assert.throws(()=>nativeData({type:'formula',latex:' '}),/cannot be empty/)
 assert.throws(()=>nativeData({type:'image',src:''}),/embedded image/)
 assert.throws(()=>nativeData({type:'table',headers:['a','b'],rows:[['a']],widths:[50,50]}),/rectangular table/)
 assert.throws(()=>nativeData({type:'table',rows:[['a','b']],widths:[60,60]}),/column percentages/)
})
