import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createLayoutResultMemory} from '../../src/application/layout/result-memory.mjs'
import {createLayoutCommands} from '../../src/application/layout/layout-commands.mjs'

function fixture({change=true,reject=false,searchError=false}={}){
 let n=0;const uid=()=>`id${++n}`
 const project=fresh(uid),first=project.pages[0],second=page(uid),a=box(uid),b=box(uid)
 a.elements.push(element(uid,'text'));b.elements.push(element(uid,'formula'))
 first.boxes.push(a);second.boxes.push(b);project.pages.push(second)
 project.groups=[{id:'group',title:'Group'}];a.groupId=b.groupId='group'
 const writes=[],calls=[],memory=createLayoutResultMemory()
 const session=createDocumentStore({initial:project,persist:doc=>writes.push(doc)})
 const commands=createLayoutCommands({session,resultMemory:memory,
  candidateLayout:{validateAutomatic:(scope,mode,opts,contract,warnings,draft)=>{calls.push(['validate',mode]);contract.assert(draft);if(reject)throw Error('Unsafe candidate');return [['warning','Outside topic']]},documentLayoutCandidate:source=>({...source,title:'Optimized'})},
  contractFor:(source,scope,mode,opts)=>{calls.push(['contract',scope.kind,scope.pages.map(p=>p.id),mode,opts]);return {assert:()=>calls.push(['assert'])}},
  search:function*(scope,mode,opts,warnings,draft){
   try{calls.push(['search',mode]);if(change)scope.mutable[0].x+=5;yield; if(searchError)throw Error('Measurement failed');return 'Done'}finally{calls.push(['release'])}
  },
  readWarnings:()=>[],renderCandidate:(draft,visit)=>{calls.push(['render']);return visit()},
  pack:(targets,pages,auto,spill,rebuild,draft)=>{calls.push(['pack',auto,spill,rebuild]);targets[0].x+=7}
 })
 const start=(opts={})=>commands.beginPreview({mode:'pack',kind:'document',ids:[],...opts})
 const finish=task=>{let result;do{result=task.step()}while(result.kind==='pending');return result}
 return {session,commands,memory,writes,calls,a,b,first,second,start,finish}
}

test('preview owns the candidate, validates and stages only on review, then commits exactly once',()=>{
 const f=fixture(),before=f.session.snapshot(),task=f.start()
 assert.deepEqual(task.workload,{topics:2,elements:2})
 assert.equal(task.step().kind,'pending');assert.equal(f.session.snapshot(),before)
 const {kind,review}=task.step();assert.equal(kind,'ready')
 assert.deepEqual(f.writes,[]);assert.throws(()=>review.apply(),/No reviewed proposal/)
 let candidate;review.stage(({proposal,warnings,project})=>{
  candidate=proposal;assert.equal(Object.isFrozen(proposal),true);assert.equal(warnings.length,1)
  project.pages[0].boxes[0].x=999 // staging already detached the reviewed values
 })
 assert.equal(f.session.snapshot(),before);assert.equal(f.session.history().undo,0)
 const outcome=review.apply();assert.equal(outcome.changed,true);assert.deepEqual(f.session.snapshot(),candidate)
 assert.equal(f.writes.length,1);assert.equal(f.session.history().undo,1)
 assert.throws(()=>review.apply(),/changed or the request was canceled/)
 assert.equal(f.finish(f.start()).kind,'unchanged','Applied revision remembers the layout result')
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
})

test('canceling a pending search releases its generator and cannot apply any edits',()=>{
 const f=fixture(),before=f.session.snapshot(),task=f.start();task.step();task.cancel();task.cancel()
 assert.equal(task.isCurrent(),false);assert.equal(task.step().kind,'finished')
 assert.equal(f.calls.filter(c=>c[0]==='release').length,1);assert.equal(f.session.snapshot(),before);assert.deepEqual(f.writes,[])
})

test('canceling a staged review and superseding an old search leave the document untouched',()=>{
 const f=fixture(),before=f.session.snapshot(),review=f.finish(f.start()).review
 review.stage(()=>{});review.cancel();assert.throws(()=>review.apply(),/canceled/)
 const old=f.start();old.step();const newer=f.start();assert.equal(old.step().kind,'stale');newer.cancel()
 assert.equal(f.session.snapshot(),before);assert.deepEqual(f.writes,[])
})

test('a stale review is rejected before rendering; a stale staged review cannot overwrite later edits',()=>{
 const f=fixture(),review=f.finish(f.start()).review
 const newer=f.session.begin();newer.draft.title='Newer';f.session.commit(newer.token,newer.draft)
 assert.throws(()=>review.stage(()=>assert.fail('stale display')),/changed/);assert.ok(!f.calls.some(c=>c[0]==='render'))
 const staged=f.finish(f.start()).review;staged.stage(()=>{});const later=f.session.begin();later.draft.title='Latest';f.session.commit(later.token,later.draft)
 assert.throws(()=>staged.apply(),/changed/);assert.equal(f.session.snapshot().title,'Latest');assert.equal(f.writes.length,2)
})

test('render validation failures, search failures and unchanged searches do not commit',()=>{
 for(const opts of [{reject:true},{searchError:true},{change:false}]){
  const f=fixture(opts),before=f.session.snapshot()
  if(opts.reject){const review=f.finish(f.start()).review;assert.throws(()=>review.stage(()=>assert.fail('unsafe display')),/Unsafe candidate/);assert.throws(()=>review.apply(),/canceled/)}
  else if(opts.searchError)assert.throws(()=>f.finish(f.start()),/Measurement failed/)
  else assert.equal(f.finish(f.start()).kind,'unchanged')
  assert.equal(f.session.snapshot(),before);assert.deepEqual(f.writes,[])
 }
})

test('group scope and Cram options are resolved from the captured project',()=>{
 const f=fixture(),result=f.finish(f.start({mode:'cram',group:'group',target:1,preferences:{minimum:1,shrink:true,cramText:false,cramFormula:true}}))
 const {scope,opts}=result.review.info
 assert.deepEqual(scope.roots.map(b=>b.id),[f.a.id,f.b.id]);assert.equal(scope.pages.length,2)
 assert.equal(opts.minimum,f.session.snapshot().style.minimum);assert.equal(opts.text,false);assert.equal(opts.formula,true);assert.equal(opts.target,1)
 result.review.cancel();assert.deepEqual(f.writes,[])
})

test('immediate layout uses the same validation; settings review packs and stages one atomic preset',()=>{
 const f=fixture(),original=f.session.snapshot()
 const immediate=f.commands.immediate('fit','topic',[f.a.id]);assert.equal(immediate.commit.changed,true)
 assert.equal(f.session.snapshot().pages[0].boxes[0].x,original.pages[0].boxes[0].x+5)
 const before=f.session.snapshot(),review=f.commands.reviewSettings({layout:{columns:2},mode:'Balanced',style:{body:9}},{grid:true,snap:true,sensitivity:4})
 assert.equal(f.session.snapshot(),before);review.stage(()=>{});review.apply()
 assert.equal(f.session.snapshot().layout.columns,2);assert.equal(f.session.snapshot().style.body,9);assert.equal(f.session.snapshot().view.grid,true)
 assert.equal(f.session.history().undo,2);assert.equal(f.writes.length,2)
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
 const invalid=fixture({reject:true});assert.throws(()=>invalid.commands.immediate('fit','topic',[invalid.a.id]),/Unsafe candidate/);assert.deepEqual(invalid.writes,[])
})

test('form constraints and document-wide commands use the owned snapshot',()=>{
 const f=fixture(),settings=f.commands.settings({minimum:1,target:99})
 assert.equal(settings.target,2);assert.equal(settings.minimum,f.session.snapshot().style.minimum)
 const channels=f.commands.limitProblem('fill',{text:false,formula:false})
 assert.match(channels.message,/Choose text/);assert.equal(channels.code,'FILL_CHANNEL_REQUIRED')
 const fill=f.commands.limitProblem('fill',{text:true,boost:13,goal:98})
 assert.match(fill.message,/0.1-12/);assert.equal(fill.code,'FILL_LIMITS')
 const allocation=f.commands.limitProblem('cram',{gap:0,minimum:6,target:3})
 assert.match(allocation.message,/whole page count/);assert.equal(allocation.code,'PAGE_ALLOCATION')
 assert.equal(f.commands.limitProblem('cram',{gap:0,minimum:6,target:2}),null)
 assert.equal(f.commands.runDocument('fill').changed,true);assert.equal(f.session.snapshot().title,'Optimized')
})
