import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,box,element,page} from '../../src/domain/document/defaults.mjs'
import {graphExpression} from '../../src/domain/document/graph.mjs'
import {exportGrouped} from '../../src/domain/document/grouped-codec.mjs'
import {defaultImportMode,routeImportPreview,possibleImportRepeats} from '../../src/domain/document/import-preview.mjs'
import {collectLayoutWarnings} from '../../src/domain/layout/warnings.mjs'

const ids=()=>{let n=0;return ()=> 'u'+ ++n}
test('restricted graph expressions retain operator precedence and reject arbitrary names',()=>{
 assert.equal(graphExpression('-2^2')(0),-4)
 assert.equal(graphExpression('2^3^2')(0),512)
 assert.equal(graphExpression('2*x+sin(pi/2)')(3),7)
 assert.equal(graphExpression('sqrt(abs(-9))')(0),3)
 for(const raw of ['random()','constructor(1)','x + alert(1)','sin(1','2x'])assert.throws(()=>graphExpression(raw))
})
test('grouped export preserves explicit geometry and stable IDs without mutating input',()=>{
 const uid=ids(),p=fresh(uid),b=box(uid),e=element(uid,'formula');b.id='topic';b.section='Section';e.id='eq';e.data.latex='x';e.role='main';b.elements.push(e);p.pages[0].boxes.push(b)
 p.groups=[{id:'g_topic',title:'Existing'}];p.adjustments={text:1,formula:2}
 const before=structuredClone(p),out=exportGrouped(p,uid)
 assert.equal(out.groups.length,2);assert.notEqual(out.groups[1].id,'g_topic');assert.equal(out.groups[1].title,'Section');assert.equal(out.groups[1].boxes[0].id,'topic');assert.equal(out.groups[1].boxes[0].elements[0].role,'main');assert.deepEqual(out.document.adjustments,p.adjustments);assert.deepEqual(p,before)
 out.groups[1].boxes[0].style.body=9;assert.equal(b.style.body,undefined)
})
test('preview mode respects explicit user choice, occupied pages and AI envelope expectations',()=>{
 const uid=ids(),p=fresh(uid),raw=JSON.stringify({schemaVersion:'2.0',document:{importMode:'new'}})
 assert.equal(defaultImportMode(p),'New document');p.pages.push(page(uid));assert.equal(defaultImportMode(p),'Append')
 assert.equal(routeImportPreview(p,raw,'full','Append',false).mode,'New document')
 assert.equal(routeImportPreview(p,raw,'full','Append',true).mode,'Append')
 p.pages[0].boxes.push(box(uid));assert.equal(routeImportPreview(p,raw,null,'Append',false).mode,'Append')
 const modern=JSON.stringify({schemaVersion:'2.1',document:{importMode:'new'},groups:[]})
 assert.deepEqual(routeImportPreview(p,modern,'full','Append',false),{kind:'grouped',incoming:JSON.parse(modern),mode:'New document'})
 assert.equal(routeImportPreview(p,modern,'full','Append',true).mode,'Append')
 assert.equal(routeImportPreview(p,modern,null,'Append',false).mode,'Append')
 assert.throws(()=>routeImportPreview(p,JSON.stringify({schemaVersion:'2.1',fileType:'scoped'}),'full','Append',false),/Expected a complete/)
 assert.equal(routeImportPreview(p,JSON.stringify({document:{importMode:'fill'}}),null,'Append',false).mode,'Fill Empty Space')
 assert.throws(()=>routeImportPreview(p,'# Notes','full','Append',false),/Expected a complete/)
 assert.throws(()=>routeImportPreview(p,'{"fileType":"scoped","requestId":"other"}','ticket','Append',false),/does not match/)
 assert.equal(routeImportPreview(p,'{"fileType":"scoped","requestId":"ticket"}','ticket','Append',false).kind,'scoped')
 assert.equal(routeImportPreview(p,'{"fileType":"revision"}',null,'Append',false).kind,'revision')
})
test('duplicate warnings report repeated incoming text and preserve all material',()=>{
 const uid=ids(),p=fresh(uid),b=box(uid),e=element(uid,'text');e.data.text=' A   B ';b.elements.push(e);p.pages[0].boxes.push(b)
 const a={topics:[{elements:[{text:'A B'},{latex:'z'},{latex:'z'},{steps:['A','B']}]}]},prior=structuredClone(a)
 assert.deepEqual(possibleImportRepeats(p,a),['A B','z','A B']);assert.deepEqual(a,prior)
})
test('render warning domain owns geometry, physical type and measured overflow thresholds',()=>{
 const uid=ids(),p=fresh(uid),b=box(uid),e=element(uid,'formula');b.id='topic';e.id='eq';Object.assign(b,{x:10,y:10,w:100,h:50});b.style.heading=5
 Object.assign(e,{x:0,y:0,w:90,h:21});e.style.formula=5;e.data.latex='x';b.elements.push(e);p.pages[0].boxes.push(b)
 p.layout={behavior:'Strict',columns:2};p.style.minimum=6
 const facts={headingHeight:()=>30,elementMetrics:()=>({formulas:[{width:91,cell:{scrollWidth:22,clientWidth:20}}],scrollWidth:92,height:22,invalid:true}),drawingObstacles:()=>[]}
 assert.deepEqual(collectLayoutWarnings(p,facts),[['topic','Outside column grid'],['topic','Small heading'],['eq','Outside topic'],['eq','Formula overflow - widen the box or reduce formula size'],['eq','Content overflow'],['eq','Check math, graph or image'],['eq','Below minimum font']])
 const before=structuredClone(p);collectLayoutWarnings(p,facts);assert.deepEqual(p,before)
})
test('page numbering and drawing collisions are checked with explicit obstacle facts',()=>{
 const uid=ids(),p=fresh(uid),b=box(uid);Object.assign(b,{x:10,y:10,w:120,h:100});b.elements=[];p.pages[0].boxes.push(b)
 p.pages[0].ink=[{points:[[0,0],[20,20]]}];p.numbers={enabled:true,corner:'Top left',format:'1',size:6,start:1,offset:3}
 const warnings=collectLayoutWarnings(p,{headingHeight:()=>10,elementMetrics:()=>{throw Error('unexpected')},drawingObstacles:()=>[{x:20,y:20,w:10,h:10}]})
 assert.deepEqual(warnings,[[b.id,'Empty topic'],[b.id,'Page number collision'],[b.id,'Drawing collision'],[p.pages[0].id,'Drawing outside margins']])
})
