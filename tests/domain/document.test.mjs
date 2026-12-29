import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {fresh,page,box,element,baseStyle} from '../../src/domain/document/defaults.mjs'
import {contentTypes,importSchema,validateData,imported} from '../../src/domain/document/content.mjs'
import {validateProject,prepareProject,normalizeProjectDraft} from '../../src/domain/document/validation.mjs'
import {documentIndex,find,style,locked,safe,groupFor,layoutOf,targetCount,excess,resolveSelection} from '../../src/domain/document/queries.mjs'

function fixture(){
 let n=0;const id=()=> 'u'+ ++n
 const doc=fresh(id),p=doc.pages[0],b=box(id),e=element(id,'text')
 p.boxes.push(b);b.elements.push(e);return {doc,p,b,e,id}
}
test('factories and content schema retain native defaults without sharing nested arrays',()=>{
 const {doc,id}=fixture(),one=element(id,'table'),two=element(id,'table')
 one.data.rows[0][0]='changed';assert.equal(two.data.rows[0][0],'$V$')
 const metadata=contentTypes();metadata.procedure.steps.push('changed')
 assert.equal(contentTypes().procedure.steps.length,2)
 assert.equal(doc.style.body,6);assert.deepEqual(doc.style,baseStyle())
 assert.deepEqual(Object.keys(contentTypes()),importSchema().properties.topics.items.properties.elements.items.oneOf.map(i=>i.properties.type.const))
 assert.deepEqual(imported({type:'example',problem:'P'}),{problem:'P',given:'',formulas:'',calculations:'',answer:'',name:'',type:'example'})
})
test('explicit identity, containment, scope, style and group lookup',()=>{
 const {doc,p,b,e,id}=fixture()
 doc.groups=[{id:'group',title:'G',layout:{inside:2,columns:1}}]
 b.groupId='group';b.foundation=true;doc.layout={inside:1,columnGap:4}
 p.layout={columns:3};b.layout={columns:2}
 p.style={body:8};b.style={formula:7};e.style={body:9}
 assert.equal(documentIndex(doc).get(e.id).parent,b)
 assert.equal(documentIndex(doc).get(p.id).kind,'page')
 assert.equal(find(doc,'missing'),undefined)
 assert.equal(style(doc,e).body,9);assert.equal(style(doc,e).formula,7)
 assert.equal(groupFor(doc,b),doc.groups[0]);assert.equal(layoutOf(doc,b).inside,2)
 assert.equal(layoutOf(doc,b).columns,2);assert.equal(layoutOf(doc,b).columnGap,4)
 p.locked=true;assert.equal(locked(doc,e),true)
 p.locked=false;b.locked=true;assert.equal(locked(doc,e),true)
 doc.pages.push(page(id));doc.even=[.2,.3,.4,.5];doc.targetPages=1
 assert.equal(safe(doc,doc.pages[1]).x,48);assert.equal(targetCount(doc),1);assert.equal(excess(doc),1)
})
test('validation is read-only, normalization is explicit and no invalid candidate is partly defaulted',()=>{
 const {doc,b,e}=fixture()
 delete b.overlap;delete e.data.name
 const before=JSON.stringify(doc)
 validateProject(doc);assert.equal(JSON.stringify(doc),before)
 const ready=prepareProject(doc);assert.equal(JSON.stringify(doc),before)
 assert.equal(ready.pages[0].boxes[0].overlap,true)
 assert.equal(ready.pages[0].boxes[0].elements[0].data.name,'')
 e.w=0;const rejected=JSON.stringify(doc)
 assert.throws(()=>normalizeProjectDraft(doc),/Invalid geometry/);assert.equal(JSON.stringify(doc),rejected)
})
const invalid=[
 ['duplicate ID',({b,e})=>e.id=b.id,/Invalid project ID/],
 ['invalid ID',({e})=>e.id='1 bad',/Invalid project ID/],
 ['unsupported type',({e})=>e.data.type='other',/Unsupported type/],
 ['required content',({e})=>delete e.data.text,/Missing text/],
 ['invalid dimensions',({e})=>e.h=-1,/Invalid geometry/],
 ['missing group',({b})=>b.groupId='missing',/Unknown group/],
 ['duplicate group',({doc})=>doc.groups=[{id:'g',title:'G'},{id:'g',title:'G'}],/Invalid group/],
 ['multiple foundations',({doc,p,b,id})=>{doc.groups=[{id:'g',title:'G'}];b.groupId='g';b.foundation=true;p.boxes.push({...box(id),groupId:'g',foundation:true})},/Multiple foundations/],
 ['invalid columns',({b})=>b.layout={columns:33},/Invalid page columns/],
 ['invalid target',({doc})=>doc.targetPages=2,/Invalid page target/],
 ['invalid image',({e})=>e.data={type:'image',src:'https://example.com/image.png'},/Use embedded image data/]
]
for(const [name,modify,error] of invalid)test('reject '+name,()=>{const f=fixture();modify(f);assert.throws(()=>validateProject(f.doc),error)})
test('malformed native files are rejected',()=>{
 for(const value of [null,{},[],{version:1,pages:[]}])assert.throws(()=>prepareProject(value))
 assert.throws(()=>JSON.parse('{bad'))
})
test('manual overlap and off-paper placements remain warning-level rather than structural errors',()=>{
 const {doc,p,b,id}=fixture();b.x=-15;b.overlap=false;p.boxes.push({...box(id),x:-15,overlap:false})
 assert.doesNotThrow(()=>validateProject(doc))
})
test('round-trip native drawing, group, image and unknown metadata',()=>{
 const {doc,p,b,e}=fixture()
 doc.groups=[{id:'g',title:'Group',divider:{color:'#223e56',weight:1,inset:2}}];b.groupId='g';b.foundation=true
 p.ink=[{id:'drawing',color:'#123456',weight:2,points:[[1,2],[3,4]]}]
 e.data=imported({type:'image',src:'data:image/png;base64,AAAA',caption:'embedded'})
 b.meta={custom:'retain'};doc.subject='Test'
 const normalized=prepareProject(doc),raw=JSON.stringify(normalized)
 assert.equal(JSON.stringify(prepareProject(JSON.parse(raw))),raw)
 for(const file of ['circuit','signals','final']){
  const existing=JSON.parse(fs.readFileSync(new URL('../../examples/'+file+'.project.json',import.meta.url),'utf8'))
  const raw=JSON.stringify(existing)
  assert.equal(JSON.stringify(prepareProject(existing)),raw,file+' native round-trip')
 }
})

test('selection scope distinguishes document, page, topic, sub-box, element, multiple and missing IDs',()=>{
 const {doc,p,b,e,id}=fixture()
 assert.equal(resolveSelection(doc,[]).kind,'document')
 assert.equal(resolveSelection(doc,[p.id]).kind,'page')
 assert.equal(resolveSelection(doc,[b.id]).kind,'topic')
 doc.groups=[{id:'g',title:'Group'}];b.groupId='g';b.foundation=false
 assert.equal(resolveSelection(doc,[b.id]).kind,'sub-box')
 assert.equal(resolveSelection(doc,[e.id]).kind,'element')
 assert.equal(resolveSelection(doc,[e.id]).page,p)
 assert.equal(resolveSelection(doc,[b.id,e.id]).kind,'multiple')
 assert.equal(resolveSelection(doc,['missing']).kind,'missing')
})
