import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {layoutOf} from '../../src/domain/document/queries.mjs'
import {createRegionPolicy,measuredRegion,seatRegion} from '../../src/domain/layout/regions.mjs'
import {autoScope,autoOptions,layoutIndex} from '../../src/domain/layout/policy.mjs'
import {layoutFits} from '../../src/domain/geometry/rectangles.mjs'
import {layoutContract} from '../../src/domain/layout/contract.mjs'
import {graphLabelPoints,graphLabelsFit,layoutTypeChannels,fillCeiling} from '../../src/domain/typography/points.mjs'
import {exportGrouped,validateV2} from '../../src/domain/document/grouped-codec.mjs'
import {exportSheet,restoreSheet} from '../../src/domain/document/editable-codec.mjs'
import {validateProject} from '../../src/domain/document/validation.mjs'
import {applyRevisionMutations} from '../../src/domain/document/revision-commands.mjs'
import {applyScopedMutations} from '../../src/domain/document/scoped-commands.mjs'

function fixture(){
 let n=0;const uid=()=>`region${++n}`,p=fresh(uid)
 p.groups=[{id:'root',title:'Main',order:1,preferredPage:2,layout:{columnGap:3}},{id:'family',title:'Family',parentId:'root',order:1},
 {id:'A',title:'Type A',parentId:'family',order:1},{id:'B',title:'Type B',parentId:'family',order:2},{id:'other',title:'Other',order:2}]
 const make=(id,group,x,y,w=100,h=60,order=1)=>({...box(uid),id,groupId:group,x,y,w,h,logicalOrder:order,elements:[element(uid,'text')]})
 const list=[make('a1','A',0,0,100,60,1),make('a2','A',100,0,100,60,2),make('b1','B',0,60,100,60,1),make('b2','B',100,60,100,60,2),make('foreign','other',240,0)]
 p.pages[0].boxes=list;return {p,list,uid}
}

test('cohesion distinguishes nested interleaving despite identical parent region and occupied area',()=>{
 const {p,list}=fixture(),policy=createRegionPolicy(p,autoScope(p,'document',[]))
 const good=policy.score([list]),bad=policy.score([[list[0],{...list[1],x:100,y:60},{...list[2],x:100,y:0},{...list[3],x:0,y:60},list[4]]])
 assert.equal(good.details.find(d=>d.id==='root').compactness,bad.details.find(d=>d.id==='root').compactness)
 assert(bad.details.find(d=>d.id==='A').interleaving>good.details.find(d=>d.id==='A').interleaving)
 assert(bad.cost>good.cost)
 assert.deepEqual(policy.parts(list.slice(0,4)).map(a=>a.map(b=>b.id)),[['a1','a2'],['b1','b2']])
 assert.equal(policy.preferred(list[0]),2);assert.equal(layoutOf(p,list[0]).columnGap,3)
})

test('region score identifies elongated and distant regions separately from page and box area',()=>{
 const {p,list}=fixture(),policy=createRegionPolicy(p,autoScope(p,'document',[])),good=policy.score([list])
 const strip=list.slice(0,4).map((b,i)=>({...b,x:100*i,y:0}))
 const long=policy.score([[...strip,{...list[4],x:450}]]),split=policy.score([[list[0],list[2]],[list[4]],[list[1],list[3]]])
 assert(long.cost>good.cost);assert(split.cost>long.cost)
 assert(split.details.find(d=>d.id==='A').distance>0)
})

test('measured alternatives handle uneven and wide shapes, group children and avoid reserved obstacles',()=>{
 const {p,list}=fixture(),items=list.slice(0,4),policy=createRegionPolicy(p,autoScope(p,'document',[]))
 const choices=new Map(items.map(b=>[b.id,[{...b,w:b.id==='a1'?220:100,h:b.id==='b1'?95:55}]]))
 const a={x:10,y:10,w:500,h:400},horizontal=measuredRegion(items,choices,policy,{width:a.w,height:a.h,gapX:3,gapY:2,fraction:.5}),vertical=measuredRegion(items,choices,policy,{width:a.w,height:a.h,gapX:3,gapY:2,axis:'Vertical',fraction:.5})
 assert(horizontal&&vertical);assert.notDeepEqual([horizontal.w,horizontal.h],[vertical.w,vertical.h])
 const obstacle={x:10,y:10,w:100,h:70},seated=seatRegion(horizontal,a,[obstacle],{x:3,y:2},'Horizontal')
 assert(seated);assert.deepEqual(seated.items.map(b=>b.id),items.map(b=>b.id))
 for(const b of seated.items){assert(layoutFits(b,a,[obstacle,...seated.items.filter(o=>o!==b)],{x:3,y:2}));assert.equal(b.w,choices.get(b.id)[0].w)}
 assert.equal(measuredRegion(items,choices,policy,{width:200,height:400}),null)
})

test('page-scoped scoring includes related fixed neighbors but cannot allocate out-of-scope topics',()=>{
 const {p,list,uid}=fixture(),second=page(uid);p.pages.push(second);second.boxes.push(p.pages[0].boxes.pop())
 p.groups.find(g=>g.id==='B').locked=true
 const scope=autoScope(p,'page',[p.pages[0].id]),policy=createRegionPolicy(p,scope)
 assert.deepEqual(scope.mutable.map(b=>b.id),['a1','a2']);assert.deepEqual(policy.units().flat().map(b=>b.id),list.map(b=>b.id))
 assert(!policy.units().flat().some(b=>b.id==='foreign'))
 assert.deepEqual([...policy.pageSets([p.pages[0].boxes]).get('root')],[0])
})

test('graph labels have a protected physical channel independent from text adjustment, element scale and body overrides',()=>{
 const {p,list,uid}=fixture(),e=element(uid,'graph');list[0].elements=[e];e.style.body=4;e.style.scale=.65;p.adjustments={text:-2,formula:0}
 assert.equal(graphLabelPoints(p,e),6)
 const record=layoutIndex(p).get(e.id),channels=layoutTypeChannels(record,p)
 assert.deepEqual(channels,[{key:'graphLabel',category:'text',points:6,protected:true}]);assert.equal(fillCeiling(record,p,channels[0],4),6)
 e.data.labelPoints=8;assert.equal(graphLabelPoints(p,e),8)
 const exported=exportGrouped(p,uid);assert.equal(exported.schemaVersion,'2.1');assert.equal(exported.groups.flatMap(g=>g.boxes).find(b=>b.id==='a1').elements[0].labelPoints,8)
 assert.equal(restoreSheet(exportSheet(p,{embed:true})).pages[0].boxes[0].elements[0].data.labelPoints,8)
 assert.throws(()=>validateV2({...exported,schemaVersion:'2.0'}));e.data.labelPoints=0;assert.throws(()=>validateProject(p),/graph label size/)
})

test('graph label bounds and pair overlap are checked, and procedural spacing respects compact and authored floors',()=>{
 const a={x:0,y:0,w:100,h:50},r={x:0,y:0,w:20,h:10}
 assert(graphLabelsFit({area:a,labels:[r,{...r,x:30}]}));assert(!graphLabelsFit({area:a,labels:[r,{...r,x:10}]}));assert(!graphLabelsFit({area:a,labels:[{...r,x:90}]}))
 const {p,list,uid}=fixture();list[0].elements=[element(uid,'procedure')]
 const scope=autoScope(p,'document',[]),draft=structuredClone(p);draft.pages[0].boxes[0].elements[0].style.line=1.01
 assert.throws(()=>layoutContract(p,scope,'cram',autoOptions(p)).assert(draft),/procedure or example spacing reduced/)
 draft.pages[0].boxes[0].elements[0].style={line:1.08,paragraph:0}
 assert.doesNotThrow(()=>layoutContract(p,scope,'cram',autoOptions(p)).assert(draft))
 assert.throws(()=>layoutContract(p,scope,'pack',autoOptions(p)).assert(draft),/procedure or example spacing reduced/)
 p.pages[0].boxes[0].style={line:1.35,paragraph:2}
 assert.throws(()=>layoutContract(p,autoScope(p,'document',[]),'cram',autoOptions(p)).assert(draft),/procedure or example spacing reduced/)
})

test('explicit revisions can set graph label points, but scoped content edits cannot change presentation without permission',()=>{
 const {p,list,uid}=fixture(),e=element(uid,'graph');list[0].elements=[e]
 const geometry={uid,room:()=>({w:200}),measure:()=>({h:80}),pageObstacles:()=>[],clamp:()=>{}}
 const update={operation:'updateElement',elementId:e.id,changes:{labelPoints:9}}
 applyRevisionMutations(p,[update],geometry);assert.equal(e.data.labelPoints,9)
 const file={fileType:'scoped',schemaVersion:'1.0',documentId:'d',baseRevision:'r',targetIds:[],requestId:'q',operations:[{...update,changes:{labelPoints:10}}]},target={kind:'element',task:'edit',method:'Edit in place',element:'graph',targetIds:[e.id]}
 assert.throws(()=>applyScopedMutations(p,file,target,geometry),/Enable formatting/)
 applyScopedMutations(p,file,{...target,format:true},geometry);assert.equal(e.data.labelPoints,10)
})
