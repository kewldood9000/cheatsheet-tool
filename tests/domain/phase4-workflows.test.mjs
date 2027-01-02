import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {resolveSelection} from '../../src/domain/document/queries.mjs'
import {hierarchyIndex,academicLocations,referencedLocations,branchHeadingVisible,helperCaptions,topicHelperCaptions} from '../../src/domain/document/hierarchy.mjs'
import {applyScopedMutations} from '../../src/domain/document/scoped-commands.mjs'
import {autoScope} from '../../src/domain/layout/policy.mjs'
import {examPreflight} from '../../src/domain/layout/exam-preflight.mjs'
import {diagnostic} from '../../src/domain/shared/diagnostics.mjs'
import {createManualGeometry} from '../../src/domain/layout/manual-geometry.mjs'
import {layoutHit,layoutOutside} from '../../src/domain/geometry/rectangles.mjs'
import {fixedGeometry} from '../../src/domain/layout/policy.mjs'
import {createImportPlacement,supplementAreas} from '../../src/domain/layout/import-placement.mjs'

function fixture(){
 let n=0;const uid=()=>`phaseFour${++n}`,p=fresh(uid)
 p.groups=[{id:'main',title:'Main'},{id:'family',title:'Family',parentId:'main'}, {id:'type',title:'Type',parentId:'family'}, {id:'variation',title:'Variation',parentId:'type'}, {id:'other',title:'Other'}]
 const topic=(id,groupId)=>({...box(uid),id,groupId,x:12,y:12,elements:[{...element(uid,'text'),id:id+'Text',data:{type:'text',name:'',text:'Method'}}]})
 p.pages[0].boxes.push(topic('first','variation'))
 p.pages.push(page(uid));p.pages[1].boxes.push(topic('foreign','other'))
 const geometry={uid,room:()=>({w:200}),measure:()=>({h:30}),pageObstacles:(_,items)=>items,clamp:()=>{}}
 const envelope=operations=>({fileType:'scoped',schemaVersion:'1.0',documentId:'document',baseRevision:'base',requestId:'request',targetIds:['main'],operations})
 return {p,geometry,envelope}
}
test('logical selection and automatic scope derive only actual descendants across pages',()=>{
 const {p}=fixture();assert.equal(resolveSelection(p,['main']).kind,'branch');assert.equal(resolveSelection(p,['variation']).page,p.pages[0])
 assert.equal(resolveSelection(p,['main','foreign']).kind,'missing')
 const s=autoScope(p,'branch',['main']);assert.deepEqual(s.topics.map(b=>b.id),['first']);assert(!s.idsInScope.has('foreign'))
 p.groups[0].locked=true;assert.equal(autoScope(p,'branch',['main']).mutable.length,0)
})
test('issued populate ticket appends native content and associations to exactly the selected branch',()=>{
 const {p,geometry,envelope}=fixture(),ticket={kind:'branch',task:'populate',targetIds:['main'],destination:p.pages[0].id}
 const foreign=structuredClone(p.pages[1])
 const op={operation:'addBranchTopic',groupId:'variation',pageId:p.pages[0].id,topic:{id:'added',title:'New method',methodIds:['method-A'],elements:[{id:'addedStep',type:'procedure',steps:['Check condition.'],methodIds:['method-A'],helperRefs:[{targetId:'first',label:'Shared reference'}]}]}}
 applyScopedMutations(p,envelope([op]),ticket,geometry)
 const index=hierarchyIndex(p);assert.equal(index.records.get('added').parentId,'variation')
 assert.equal(academicLocations(p).get('method-A').length,2)
 assert.deepEqual(p.pages[1],foreign);assert.match(helperCaptions(p,index.records.get('addedStep').object)[0],/Shared reference/)
 for(const bad of [{...op,groupId:'other'},{...op,pageId:p.pages[1].id},{operation:'updateElement',elementId:'firstText',changes:{text:'Unauthorized edit'}}])assert.throws(()=>applyScopedMutations(structuredClone(p),envelope([bad]),ticket,geometry))
})
test('logical edit ticket cannot target a sibling, or set associations without explicit permission',()=>{
 const {p,geometry,envelope}=fixture(),ticket={kind:'branch',task:'edit',targetIds:['main'],method:'Edit in place'}
 const op={operation:'setAcademicLinks',targetId:'variation',methodIds:['method-A']}
 assert.throws(()=>applyScopedMutations(structuredClone(p),envelope([op]),ticket,geometry))
 assert.throws(()=>applyScopedMutations(structuredClone(p),envelope([{...op,targetId:'other'}]),{...ticket,academic:true},geometry))
 applyScopedMutations(p,envelope([op]),{...ticket,academic:true},geometry)
 assert.deepEqual(p.groups.find(g=>g.id==='variation').methodIds,['method-A'])
 p.groups.find(g=>g.id==='variation').presentation={headingVisible:false}
 const b=p.pages[0].boxes[0];b.foundation=true;assert.equal(branchHeadingVisible(p,b),false);b.foundation=false;assert.equal(branchHeadingVisible(p,b),true)
})
test('exam-ready preflight checks actual sides, dimensions, rendered collisions and font limits without mutating drafts',()=>{
 const {p}=fixture(),limits={width:8.5,height:11,countMode:'exact',count:2},before=structuredClone(p)
 assert(examPreflight(p,limits,[]).ok)
 assert(!examPreflight(p,{...limits,count:1},[]).ok)
 assert(!examPreflight(p,{...limits,width:8},[]).ok)
 assert(examPreflight(p,{...limits,countMode:'maximum',count:3},[]).ok)
 assert(!examPreflight(p,limits,[diagnostic('BELOW_MINIMUM_FONT','layout.validate',{targetIds:['firstText']})]).ok)
 assert.deepEqual(p,before)
 const b=p.pages[0].boxes[0],other={...structuredClone(b),id:'second',x:b.x+b.w-10,elements:[]};p.pages[0].boxes.push(other)
 const overlap=diagnostic('OVERLAP','layout.validate',{targetIds:['second']})
 assert(!examPreflight(p,limits,[overlap]).ok)
 const clear=new Map([['first',[{x:20,y:20,w:30,h:10}]],['second',[]]])
 assert(examPreflight(p,limits,[overlap],clear).ok)
 clear.set('first',[{x:b.x+b.w-5,y:20,w:4,h:10}]);assert(!examPreflight(p,limits,[overlap],clear).ok)
})
test('page-local branch movement protects page assignment, outside records and locked descendants',()=>{
 const {p}=fixture(),original=structuredClone(p)
 const manual=createManualGeometry({fixedGeometry,hit:layoutHit,outside:layoutOutside,layoutPageObstacles:(_,items)=>items})
 manual.transformBranch(p,'main',{dx:10,dy:15})
 assert.equal(p.pages[0].boxes[0].x,22);assert.equal(p.pages[0].boxes[0].y,27)
 assert.deepEqual(p.pages[1],original.pages[1])
 const locked=structuredClone(original);locked.groups[0].locked=true
 assert.throws(()=>manual.transformBranch(locked,'main',{dx:1}),/Unlock/)
 const childLocked=structuredClone(original);childLocked.pages[0].boxes[0].elements[0].locked=true
 assert.throws(()=>manual.transformBranch(childLocked,'main',{dx:1}),/Unlock/)
 assert.throws(()=>manual.transformBranch(structuredClone(original),'main',{dx:-100}),/page bounds/)
 const blocked=structuredClone(original),b=blocked.pages[0].boxes[0]
 blocked.pages[0].boxes.push({...b,id:'obstacle',groupId:'other',x:b.x+b.w+1,overlap:false})
 assert.throws(()=>manual.transformBranch(blocked,'main',{dx:10}),/collision/)
})
test('supplemental batch passes only authorized new boxes and append strips to shared measured packing',()=>{
 const {p}=fixture(),b=p.pages[1].boxes[0],areas=supplementAreas(p,false)
 const one={...structuredClone(b),id:'newOne',groupId:'variation',y:b.y+b.h+1},two={...structuredClone(one),id:'newTwo',y:one.y+one.h+1}
 p.pages[1].boxes.push(one,two)
 let calls=0
 const placement=createImportPlacement({packMeasureExisting:function*(){return true},optimizePack(scope,opts){
  calls++;assert.deepEqual(scope.mutable.map(b=>b.id),['newOne','newTwo'])
  assert.deepEqual(scope.pages,[p.pages[1]])
  assert.equal(scope.placementAreas.get(p.pages[1].id),areas.get(p.pages[1]))
  assert.equal(opts.group,true);return scope.pages.map(p=>p.boxes.slice())
 }})
 placement.repackSupplement([one.id,two.id],areas,p);assert.equal(calls,1)
 assert.equal(p.pages[1].boxes[0],b)
})
test('branch-level helper references print on the first logical descendant, including a hidden foundation title',()=>{
 const {p}=fixture(),branch=p.groups.find(g=>g.id==='variation'),b=p.pages[0].boxes[0]
 branch.presentation={headingVisible:false};branch.helperRefs=[{targetId:'foreign',label:'Shared method'}];b.foundation=true
 assert(!branchHeadingVisible(p,b));assert.match(topicHelperCaptions(p,b)[0],/Shared method/)
 const second={...structuredClone(b),id:'later',logicalOrder:10};second.elements[0].id='laterText';b.logicalOrder=1;p.pages[0].boxes.push(second)
 assert.deepEqual(topicHelperCaptions(p,second),[])
})
test('scoped reference locations resolve shared helpers without method IDs and retain explicit unresolved status',()=>{
 const {p}=fixture(),b=p.pages[0].boxes[0],helper=p.pages[1].boxes[0]
 b.helperRefs=[{targetId:helper.id,label:'Shared'},{targetId:'deleted',unresolved:true}]
 const refs=referencedLocations(p,new Set([b.id]))
 assert.equal(refs.length,2);assert.equal(refs[0].location.pageId,p.pages[1].id)
 assert.deepEqual(refs[0].location.path.map(n=>n.id),['other','foreign'])
 assert.deepEqual(refs[1],{ownerId:b.id,targetId:'deleted',unresolved:true})
 assert.equal(academicLocations(p).size,0)
 assert.deepEqual(referencedLocations(p,new Set([helper.id])),[])
})
