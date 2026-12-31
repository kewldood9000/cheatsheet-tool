import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,box,page,element} from '../../src/domain/document/defaults.mjs'
import {find} from '../../src/domain/document/queries.mjs'
import {prepareLegacyImport,prepareGroupedImport,stageSupplement,reserveSupplement,assertSupplementPreserved} from '../../src/domain/document/import-commands.mjs'
import {createImportPlacement,supplementAreas} from '../../src/domain/layout/import-placement.mjs'

const ids=()=>{let n=0;return ()=> 'u'+ ++n}
const legacy={document:{title:'New',requestedPages:2},topics:[{id:'topic',title:'Topic',elements:[{id:'text',type:'text',text:'Incoming'}]}]}
const grouped={schemaVersion:'2.0',groups:[{id:'group',title:'Group',preferredPage:2,boxes:[{id:'topic',title:'Topic',elements:[{id:'text',type:'text',text:'Incoming'}]}]}]}
const port=uid=>({uid,room:()=>({w:120}),measure:()=>({h:15})})
test('legacy replacement preserves the source paper and style, applies the preset and creates a new identity',()=>{
 const uid=ids(),source=fresh(uid);source.width=11;source.height=8.5;source.style.body=9
 const input=structuredClone(legacy),before=structuredClone(source)
 const {project,added}=prepareLegacyImport(structuredClone(source),source,input,'New document',{preset:{layout:{columns:3},style:{body:8},mode:'Dense'}},port(uid))
 assert.notEqual(project.documentId,source.documentId);assert.equal(project.title,'New');assert.equal(project.pages.length,2)
 assert.deepEqual([project.width,project.height,project.style.body,project.layout.columns,project.mode],[11,8.5,8,3,'Dense'])
 assert.equal(added[0].elements[0].data.id,'text');assert.deepEqual(source,before);assert.deepEqual(input,legacy)
})
test('legacy selected-topic import reserves new IDs, keeps hierarchy, and respects topic locks',()=>{
 const uid=ids(),p=fresh(uid),b=box(uid),e=element(uid,'text');b.id='topic';e.id='text';b.elements.push(e);p.pages[0].boxes.push(b)
 const state=prepareLegacyImport(p,structuredClone(p),legacy,'Selected topic',{topicId:b.id},port(uid))
 assert.equal(state.target,b);assert.equal(b.elements.length,2);assert.notEqual(b.elements[1].id,'text');assert.equal(b.elements[1].data.id,b.elements[1].id)
 b.locked=true;assert.throws(()=>prepareLegacyImport(p,p,legacy,'Selected topic',{topicId:b.id},port(uid)),/Locked or incompatible/)
})
test('legacy update-by-ID measures new elements and rejects incompatible replacements',()=>{
 const uid=ids(),p=fresh(uid),b=box(uid),e=element(uid,'text');b.id='topic';e.id='text';e.x=0;e.y=5;e.h=20;b.elements.push(e);p.pages[0].boxes.push(b)
 const input=structuredClone(legacy);input.topics[0].elements.push({id:'new',type:'text',text:'Addition'})
 prepareLegacyImport(p,p,input,'Update by ID',{},port(uid))
 assert.equal(e.data.text,'Incoming');assert.deepEqual([b.elements[1].w,b.elements[1].h,b.elements[1].y],[120,15,29])
 input.topics[0].elements[0]={id:'text',type:'formula',latex:'x'}
 assert.throws(()=>prepareLegacyImport(p,p,input,'Update by ID',{},port(uid)),/Locked element or type mismatch/)
})
test('grouped preparation honors preferred pages and rejects duplicate or wrong-parent content',()=>{
 const uid=ids(),source=fresh(uid),state=prepareGroupedImport(source,grouped,'New document',uid),p=state.project
 assert.equal(p.pages.length,2);assert.equal(p.targetPages,1);assert.equal(p.pages[1].boxes[0].groupId,'group');assert.equal(state.freshBoxes.length,1);assert.equal(state.newElements.length,1)
 const update=structuredClone(grouped);update.groups[0].boxes[0].elements[0].text='Updated'
 prepareGroupedImport(p,update,'Update by ID',uid);assert.equal(find(p,'text').data.text,'Updated')
 update.groups[0].boxes[0].id='wrong';assert.throws(()=>prepareGroupedImport(structuredClone(p),update,'Update by ID',uid),/Wrong parent/)
 assert.throws(()=>prepareGroupedImport(structuredClone(p),grouped,'Append',uid),/ID already in use/)
})
test('supplement staging removes incoming placement hints and remaps colliding group, topic and element IDs',()=>{
 const uid=ids(),p=prepareGroupedImport(fresh(uid),grouped,'New document',uid).project,source=structuredClone(p)
 const input=structuredClone(grouped);Object.assign(input.groups[0].boxes[0],{page:2,x:50,y:20})
 const {a,staged}=stageSupplement(p,input,{},uid)
 assert.equal(a.groups[0].preferredPage,undefined);assert.equal(a.groups[0].boxes[0].page,undefined);assert.equal(a.groups[0].boxes[0].x,undefined);assert.equal(input.groups[0].preferredPage,2)
 const incoming=reserveSupplement(p,prepareGroupedImport(staged,a,'Append',uid).project,uid),b=incoming[0]
 assert.notEqual(b.id,'topic');assert.notEqual(b.groupId,'group');assert.notEqual(b.elements[0].id,'text');assert.equal(b.elements[0].id,b.elements[0].data.id)
 p.pages[0].boxes.push(b);assertSupplementPreserved(source,p)
 p.pages[1].boxes[0].x+=1;assert.throws(()=>assertSupplementPreserved(source,p),/changed existing content/)
})
test('append searches only after the last occupied edge while fill searches all unlocked pages',()=>{
 const uid=ids(),p=fresh(uid);p.pages.push(page(uid),page(uid),page(uid));p.pages[3].locked=true
 const b=box(uid);b.y=20;b.h=100;p.pages[1].boxes.push(b)
 const append=supplementAreas(p,false),fill=supplementAreas(p,true)
 assert.deepEqual([...append.keys()],p.pages.slice(1,3));assert.equal(append.get(p.pages[1]).y,126)
 assert.deepEqual([...fill.keys()],p.pages.slice(0,3));assert.equal(fill.get(p.pages[1]).y,9.600000000000001)
})
test('manual packing leaves locked records untouched and splits only long content on explicit spill',()=>{
 const uid=ids(),p=fresh(uid),b=box(uid),locked=box(uid);locked.locked=true;p.pages[0].boxes.push(locked,b)
 const x=element(uid,'text'),y=element(uid,'text');x.h=50;y.y=100;y.h=50;b.elements.push(x,y)
 const old=structuredClone(locked),fits=[]
 const placement=createImportPlacement({uid,room:()=>({h:80,w:100}),fit:(b)=>{fits.push(b.id);b.elements.forEach((e,i)=>e.y=i*100)},columnWidth:()=>100,shrinkBox:()=>{},sectionPlace:(b,p,used)=>({...b,x:10,y:used.length*160+10}),pageObstacles:()=>[]})
 placement.pack([locked,b],p.pages,true,true,false,p)
 assert.deepEqual(p.pages[0].boxes[0],old);assert.equal(p.pages[0].boxes.length,3);assert.equal(p.pages[0].boxes[2].title,'New topic · continued');assert.equal(p.pages[0].boxes[2].elements[0].id,y.id);assert(!fits.includes(locked.id))
})
