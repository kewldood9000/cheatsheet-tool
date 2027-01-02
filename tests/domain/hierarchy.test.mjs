import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {hierarchyIndex,academicLocations,logicalGroupLocked,hasLogicalFields} from '../../src/domain/document/hierarchy.mjs'
import {applyHierarchyCommand} from '../../src/domain/document/hierarchy-commands.mjs'
import {validateProject,prepareProject} from '../../src/domain/document/validation.mjs'
import {copiedRecord,insertRecord,relocateRecord} from '../../src/domain/document/editing.mjs'
import {find,parent,locked} from '../../src/domain/document/queries.mjs'
import {exportGrouped,schema2,validateV2} from '../../src/domain/document/grouped-codec.mjs'
import {parseContent} from '../../src/domain/document/content-codec.mjs'
import {prepareGroupedImport,stageSupplement,reserveSupplement} from '../../src/domain/document/import-commands.mjs'
import {exportSheet,restoreSheet,fullChanges} from '../../src/domain/document/editable-codec.mjs'
import {revisionKey} from '../../src/domain/document/revision.mjs'
import {layoutIndex,autoScope,autoOptions} from '../../src/domain/layout/policy.mjs'
import {layoutContract} from '../../src/domain/layout/contract.mjs'
import {applyScopedMutations} from '../../src/domain/document/scoped-commands.mjs'
import {createImportPlacement} from '../../src/domain/layout/import-placement.mjs'

function fixture(){
 let n=0;const uid=()=> 'h'+ ++n,p=fresh(uid),pg=p.pages[0],pg2=page(uid)
 p.pages.push(pg2)
 p.groups=[{id:'convolution',title:'Convolution',order:1},{id:'discrete',title:'Discrete time',parentId:'convolution',order:2},
  {id:'circular',title:'Circular',parentId:'discrete',order:1},{id:'dft',title:'DFT',parentId:'circular',order:2,presentation:{headingVisible:false,compact:true}},
  {id:'helper',title:'Supporting math',order:2},{id:'planned',title:'Planned',parentId:'circular',order:3}]
 const make=(id,owner,pg,methods,order)=>{
  const b={...box(uid),id,title:id,groupId:owner,logicalOrder:order,methodIds:methods}
  const e={...element(uid,'text'),id:id+'Text'};b.elements.push(e);pg.boxes.push(b);return b
 }
 const direct=make('definition','convolution',pg,[],1),variation=make('variation','dft',pg,['CONV-02','CONV-03'],1)
 const example=make('worked','dft',pg2,['CONV-03'],2),helper=make('math','helper',pg2,[],1)
 variation.elements[0].helperRefs=[{targetId:helper.id,label:'DFT helper'}]
 example.helperRefs=[{targetId:helper.id,label:'DFT helper'}]
 variation.elements[0].methodIds=['CONV-02']
 p.groups[3].methodIds=['CONV-03']
 return {p,uid,pg,pg2,direct,variation,example,helper}
}
const ids=rows=>rows.map(r=>r.object.id)
const cmd=(p,type,v)=>applyHierarchyCommand(p,{type,...v})
const code=c=>e=>e?.diagnostic?.code===c

test('mixed optional depths, direct content and planned branches are independent of physical pages',()=>{
 const {p,variation,example,pg2}=fixture();validateProject(p)
 let h=hierarchyIndex(p)
 assert.deepEqual(ids(h.path(variation.id)),['convolution','discrete','circular','dft','variation'])
 assert.deepEqual(ids(h.members('convolution')),['definition','discrete'])
 assert.deepEqual(ids(h.members('circular')),['dft','planned'])
 assert.deepEqual(ids(h.topics('dft')),['variation','worked'])
 assert.equal(h.members('planned').length,0)
 const locations=academicLocations(p)
 assert.deepEqual(locations.get('CONV-02').map(x=>x.id),['variation','variationText'])
 assert.deepEqual(locations.get('CONV-03').map(x=>x.id),['dft','variation','worked'])
 assert.deepEqual(locations.get('CONV-03')[0].pageIds,p.pages.map(pg=>pg.id))
 const before=ids(h.path(example.id));relocateRecord(p,variation.id,pg2.id);h=hierarchyIndex(p)
 assert.deepEqual(ids(h.path(example.id)),before);assert.equal(parent(p,variation),pg2)
 assert.deepEqual(ids(h.topics('dft')),['variation','worked']);validateProject(p)
})

test('branch reparent, promote, demote and rename change only the semantic path and preserve subtree content',()=>{
 const {p,variation}=fixture(),before=structuredClone(p.pages),oldRev=revisionKey(p)
 cmd(p,'reparent-branch',{id:'dft',parentId:'helper',index:1})
 assert.deepEqual(ids(hierarchyIndex(p).path(variation.id)),['helper','dft','variation'])
 assert.deepEqual(p.pages,before)
 cmd(p,'promote-branch',{id:'dft'})
 assert.deepEqual(ids(hierarchyIndex(p).path(variation.id)),['dft','variation'])
 cmd(p,'demote-branch',{id:'dft',parentId:'convolution'})
 cmd(p,'set-branch',{id:'dft',values:{title:'Same name',presentation:{headingVisible:false,borderVisible:false,compact:true}}})
 assert.deepEqual(ids(hierarchyIndex(p).path(variation.id)),['convolution','dft','variation'])
 assert.deepEqual(p.pages,before);assert.notEqual(revisionKey(p),oldRev)
 assert.equal(hierarchyIndex(p).records.get('dft').object.title,'Same name')
})

test('wrap an existing box or create empty roots without recreating content IDs or frames',()=>{
 const {p,direct}=fixture(),copy=structuredClone(direct)
 cmd(p,'wrap-topic',{topicId:direct.id,id:'concept',title:'Concept'})
 assert.deepEqual(ids(hierarchyIndex(p).path(direct.id)),['convolution','concept','definition'])
 assert.deepEqual(direct.elements,copy.elements);assert.equal(direct.x,copy.x)
 cmd(p,'create-branch',{id:'freeOutline',title:'One-level plan',parentId:null,presentation:{headingVisible:true}})
 assert.deepEqual(ids(hierarchyIndex(p).path('freeOutline')),['freeOutline'])
 assert.equal(hierarchyIndex(p).topics('freeOutline').length,0)
 cmd(p,'reparent-topic',{id:'definition',parentId:'freeOutline',index:0})
 assert.deepEqual(ids(hierarchyIndex(p).path('definition')),['freeOutline','definition'])
 assert.deepEqual(direct.elements,copy.elements)
})

test('invalid parent, cycle, forbidden depth move, duplicate technical/method IDs and malformed fields reject',()=>{
 const {p}=fixture()
 for(const mutate of [
  d=>d.groups[0].parentId='dft',
  d=>d.groups[0].parentId='missing',
  d=>d.groups[0].parentId='variation',
  d=>d.groups[0].parentId=null,
  d=>d.groups[0].presentation={headingVisible:'yes'},
  d=>d.groups[0].order=Infinity,
  d=>find(d,'variation').methodIds=['M','M'],
  d=>find(d,'variation').methodIds=['invalid id'],
  d=>find(d,'variation').helperRefs=[{targetId:'missing'}],
  d=>find(d,'variation').helperRefs=[{targetId:'math',unresolved:false}],
  d=>find(d,'variation').elements[0].logicalOrder=1
 ]){const d=structuredClone(p);mutate(d);assert.throws(()=>validateProject(d),e=>!!e.diagnostic)}
 assert.throws(()=>cmd(structuredClone(p),'reparent-branch',{id:'convolution',parentId:'dft'}),code('INVALID_SELECTION'))
 assert.throws(()=>cmd(structuredClone(p),'promote-branch',{id:'convolution'}),code('INVALID_SELECTION'))
 assert.throws(()=>cmd(structuredClone(p),'demote-branch',{id:'convolution',parentId:'circular'}),code('INVALID_SELECTION'))
 assert.throws(()=>cmd(structuredClone(p),'create-branch',{id:'variation',title:'Duplicate'}),code('INVALID_ID'))
})

test('logical locks inherit through branches and physical page locks still protect subtree edits and layout',()=>{
 const {p,variation,pg2}=fixture()
 p.groups[1].locked=true
 assert.equal(logicalGroupLocked(p,'dft'),true);assert.equal(locked(p,variation),true)
 assert.equal(layoutIndex(p).get(variation.id).locked,true)
 assert.equal(autoScope(p,'document',[]).mutable.some(b=>b.id===variation.id),false)
 assert.throws(()=>cmd(p,'reparent-branch',{id:'dft',parentId:'helper'}),code('LOCKED_TARGET'))
 assert.throws(()=>cmd(p,'set-academic-links',{id:variation.id,values:{methodIds:[]}}),code('LOCKED_TARGET'))
 assert.throws(()=>relocateRecord(p,variation.id,pg2.id),code('LOCKED_TARGET'))
 cmd(p,'set-branch',{id:'discrete',values:{locked:false}})
 pg2.locked=true
 assert.throws(()=>cmd(p,'reparent-branch',{id:'dft',parentId:'helper'}),code('LOCKED_TARGET'))
})

test('academic links distinguish object IDs and external method IDs, preserve exact copies, and reject false resolution',()=>{
 const {p,variation,uid}=fixture()
 cmd(p,'set-academic-links',{id:variation.id,values:{methodIds:['CONV-02','MATH/01'],helperRefs:[{targetId:variation.elements[0].id,label:'Steps'}]}})
 const copy=copiedRecord(variation,uid)
 assert.deepEqual(copy.methodIds,variation.methodIds);assert.notEqual(copy.id,variation.id)
 assert.equal(copy.helperRefs[0].targetId,copy.elements[0].id)
 assert.equal(copy.elements[0].helperRefs[0].targetId,'math')
 assert.throws(()=>cmd(p,'set-academic-links',{id:variation.id,values:{helperRefs:[{targetId:'gone',unresolved:true}]}}),code('INVALID_INPUT'))
})

test('deleting a branch explicitly marks surviving inbound references unresolved and retains other association facts',()=>{
 const {p,variation,example}=fixture()
 const result=cmd(p,'remove-branch',{id:'helper'})
 assert.equal(result.warnings.length,2);assert(result.warnings.every(w=>w.code==='UNRESOLVED_HELPER'))
 assert.equal(variation.elements[0].helperRefs[0].unresolved,true)
 assert.equal(example.helperRefs[0].unresolved,true);assert.equal(find(p,'math'),undefined)
 assert.deepEqual(example.methodIds,['CONV-03']);validateProject(p)
 assert.throws(()=>cmd(p,'set-academic-links',{id:example.id,values:{helperRefs:[{targetId:'math'}]}}),code('MISSING_TARGET'))
})

test('grouped 2.1 coordinate-free import preserves hierarchy and academic links, old 2.0 remains strict',()=>{
 const {p,uid}=fixture(),a=exportGrouped(p,uid,{coordinateFree:true})
 assert.equal(a.schemaVersion,'2.1');assert.equal(a.groups.find(g=>g.id==='planned').boxes.length,0)
 assert.equal(a.groups.flatMap(g=>g.boxes).every(b=>b.x===undefined&&b.page===undefined),true)
 assert.equal(schema2('2.0').properties.groups.items.properties.parentId,undefined)
 assert.equal(schema2('2.1').properties.groups.items.properties.parentId.type,'string')
 assert.throws(()=>validateV2({...a,schemaVersion:'2.0'}),code('INVALID_SCHEMA'))
 const x=structuredClone(a);x.groups[0].parentId='dft';assert.throws(()=>validateV2(x),code('INVALID_SCHEMA'))
 const decoded=parseContent(JSON.stringify(a),uid),imported=prepareGroupedImport(fresh(uid),decoded,'New document',uid).project
 assert.deepEqual(ids(hierarchyIndex(imported).path('variation')),ids(hierarchyIndex(p).path('variation')))
 assert.deepEqual(find(imported,'variation').methodIds,['CONV-02','CONV-03'])
 assert.equal(find(imported,'variationText').helperRefs[0].targetId,'math')
 assert.deepEqual(exportGrouped(imported,uid,{coordinateFree:true}),a)
})

test('supplemental import remaps colliding parent and helper object IDs, never external method IDs',()=>{
 const {p,uid}=fixture(),before=structuredClone(p),input=exportGrouped(p,uid,{coordinateFree:true})
 const {a,staged}=stageSupplement(p,input,{},uid)
 const incoming=reserveSupplement(p,prepareGroupedImport(staged,a,'Append',uid).project,uid,{allowPlanned:true})
 p.pages[0].boxes.push(...incoming);validateProject(p)
 const b=incoming.find(o=>o.title==='variation'),math=incoming.find(o=>o.title==='math'),h=hierarchyIndex(p)
 assert.notEqual(b.id,'variation');assert.notEqual(math.id,'math')
 assert.equal(b.elements[0].helperRefs[0].targetId,math.id)
 assert.deepEqual(b.methodIds,['CONV-02','CONV-03'])
 assert.equal(h.path(b.id).length,5);assert.notEqual(h.path(b.id)[0].object.id,'convolution')
 assert.deepEqual(find(p,'variation'),find(before,'variation'))
 assert.deepEqual(p.groups.slice(0,before.groups.length),before.groups)
})

test('native JSON, full editable and content-only exports preserve logical fields; editable revisions cannot alter them',()=>{
 const {p}=fixture(),before=revisionKey(p),f=exportSheet(p,{embed:true})
 assert.equal(revisionKey(prepareProject(JSON.parse(JSON.stringify(p)))),before)
 assert.equal(revisionKey(restoreSheet(f)),before);assert.deepEqual(fullChanges(p,f),[])
 assert.equal(exportSheet(p,{full:false}).schemaVersion,'2.1')
 const changed=structuredClone(f);changed.topics.find(t=>t.id==='variation').placement.methodIds=[]
 assert.throws(()=>fullChanges(p,changed),code('UNAUTHORIZED_SCOPE'))
 changed.settings.groups[3].parentId='helper';assert.throws(()=>fullChanges(p,changed),code('UNAUTHORIZED_SCOPE'))
})

test('legacy native and grouped forms retain original fingerprints and do not invent fields',()=>{
 const uid=(()=>{let i=0;return ()=> 'legacy'+ ++i})(),p=fresh(uid),b=box(uid);b.elements.push(element(uid,'text'));p.pages[0].boxes.push(b)
 const before=JSON.stringify(p),key=revisionKey(p)
 assert.equal(hasLogicalFields(p),false);assert.equal(JSON.stringify(prepareProject(p)),before)
 assert.equal(revisionKey(restoreSheet(exportSheet(p,{embed:true}))),key)
 assert.equal(exportGrouped(p,uid).schemaVersion,'2.0');assert.equal(exportSheet(p,{full:false}).schemaVersion,'1.0')
})

test('automatic geometry contract accepts safe page transfer but rejects alterations to hierarchy or academic identities',()=>{
 const {p,variation,pg2}=fixture(),draft=structuredClone(p),scope=autoScope(draft,'document',[]),opts=autoOptions(draft)
 const contract=layoutContract(p,scope,'pack',opts)
 relocateRecord(draft,variation.id,pg2.id);assert.equal(contract.assert(draft),true)
 find(draft,variation.id).methodIds=[];assert.throws(()=>contract.assert(draft),code('UNSAFE_LAYOUT'))
 const other=structuredClone(p);other.groups[3].parentId='helper';assert.throws(()=>contract.assert(other),code('UNSAFE_LAYOUT'))
})

test('explicit import spill creates a logically adjacent continuation without losing method or helper identity',()=>{
 const {p,pg,variation,example,helper,uid}=fixture(),first=variation.elements[0],second=element(uid,'text')
 first.h=50;second.y=100;second.h=50;variation.elements.push(second)
 variation.foundation=true;variation.helperRefs=[{targetId:helper.id}]
 const placement=createImportPlacement({uid,room:()=>({h:80,w:100}),fit:b=>b.elements.forEach((e,i)=>e.y=i*100),columnWidth:()=>100,shrinkBox:()=>{},sectionPlace:(b,page,used)=>({...b,x:10,y:used.length*160+10}),pageObstacles:()=>[]})
 placement.pack([variation],p.pages,true,true,false,p)
 const members=hierarchyIndex(p).topics('dft').map(r=>r.object),continuation=members[1]
 assert.deepEqual(members.map(b=>b.id),[variation.id,continuation.id,example.id])
 assert.notEqual(continuation.id,variation.id);assert.equal(continuation.logicalOrder,1.5)
 assert.equal(continuation.foundation,false);assert.deepEqual(continuation.methodIds,variation.methodIds)
 assert.deepEqual(continuation.helperRefs,variation.helperRefs)
 assert.deepEqual(members.slice(0,2).flatMap(b=>b.elements.map(e=>e.id)),[first.id,second.id]);validateProject(p)
})

test('paste appends copied content to the logical branch and cannot insert into a locked branch',()=>{
 const {p,pg2,variation,example,uid}=fixture(),copy=copiedRecord(variation,uid)
 insertRecord(p,copy,pg2.id)
 assert.deepEqual(ids(hierarchyIndex(p).topics('dft')),[variation.id,example.id,copy.id])
 assert.equal(parent(p,copy),pg2);assert(copy.logicalOrder>example.logicalOrder)
 assert.deepEqual(copy.methodIds,variation.methodIds);assert.deepEqual(copy.elements[0].helperRefs,variation.elements[0].helperRefs)
 validateProject(p);p.groups.find(g=>g.id==='convolution').locked=true
 assert.throws(()=>insertRecord(p,copiedRecord(variation,uid),pg2.id),code('LOCKED_TARGET'))
})

const envelope=ops=>({fileType:'scoped',schemaVersion:'1.0',documentId:'d',baseRevision:'r',targetIds:[],requestId:'q',operations:ops})
test('scoped merge retains valid method associations, but removal cannot implicitly mutate unauthorized helper owners',()=>{
 const {p,variation,example,helper,uid}=fixture()
 const geometry={uid,room:()=>({w:200}),measure:()=>({h:20}),pageObstacles:()=>[],clamp:()=>{}}
 applyScopedMutations(p,envelope([{operation:'mergeTopic',topicId:variation.id,destinationId:example.id}]),{kind:'topic',task:'merge',targetIds:[variation.id],destination:example.id},geometry)
 assert.equal(find(p,variation.id),undefined);assert.deepEqual(example.methodIds,['CONV-03','CONV-02'])
 assert.equal(find(p,'variationText').helperRefs[0].targetId,'math')
 assert.throws(()=>applyScopedMutations(p,envelope([{operation:'removeTopic',topicId:helper.id}]),{kind:'topic',task:'edit',method:'Edit in place',remove:true,targetIds:[helper.id]},geometry),code('UNAUTHORIZED_SCOPE'))
})
