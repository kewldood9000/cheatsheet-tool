const {loadApp}=require('./tests/browser/static-app.cjs')
// Phase 1: deterministic geometry properties and actual offline Chrome
// integration. This suite never writes project fixtures or application files.
const assert=require('node:assert/strict'),path=require('node:path'),url=require('node:url')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 await loadApp(p)
 console.log(await p.evaluate(async()=>{
 const ok=(condition,message)=>{if(!condition)throw Error(message)}
 const eq=(a,b,msg)=>ok(layoutKey(a)===layoutKey(b),msg+' '+JSON.stringify([a,b]))
 const reject=(fn,msg)=>{let reason='';try{fn()}catch(e){reason=e.message}ok(reason.includes(msg),'Expected '+msg+'; got '+reason)}
 const region={x:0,y:0,w:8,h:7}
 let state=812
 const rnd=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%n}
 // Exact union and largest free rectangle against an exhaustive small-grid
 // oracle, including overlap, duplicates, off-page rectangles and edge touch.
 for(let i=0;i<80;i++){
   const rs=Array.from({length:rnd(10)},()=>({x:rnd(12)-2,y:rnd(11)-2,w:rnd(5)+1,h:rnd(5)+1}))
   if(i%5===0&&rs.length)rs.push(copy(rs[0]))
   let occupied=0,best=0
   for(let x=0;x<8;x++)for(let y=0;y<7;y++){
     if(rs.some(r=>layoutHit({x,y,w:1,h:1},r)))occupied++
     for(let w=1;w<=8-x;w++)for(let h=1;h<=7-y;h++)if(w*h>best&&layoutFits({x,y,w,h},region,rs))best=w*h
   }
   const found=layoutLargestFree(region,rs)
   eq(layoutUnionArea(rs,region),occupied,'union oracle '+i)
   eq(found.w*found.h,best,'free rectangle oracle '+i)
   ok(!best||layoutFits(found,region,rs),'largest rectangle intersects obstacle')
 }
 ok(layoutFits({x:0,y:0,w:4,h:4},region,[{x:4,y:0,w:2,h:4}]),'Touch is not collision')
 ok(!layoutFits({x:0,y:0,w:4,h:4},region,[{x:4,y:0,w:2,h:4}],{x:1,y:0}),'Axis clearance')
 // Measurement cache must be scoped to renderer inputs, not just object IDs.
 let draft=fresh();selection=[];const b=box(),e=element('formula');draft.pages[0].boxes.push(b);b.elements.push(e)
 b.x=b.y=20;e.w=155;e.data.latex='\\frac{1}{x^2+1}';installFixture(draft);refresh();await ready()
 const cache=createLayoutMeasurements(),s=style(find(e.id)),req=(o=e,st=s,w=o.w)=>({o,s:st,w})
 const measureAll=list=>{for(const _ of layoutMeasureBatch(list,cache)){}}
 const a=req(),duplicate=req();measureAll([a,duplicate])
 eq([cache.requests,cache.hits,cache.measured,cache.batches],[2,1,1,1],'cache duplicate')
 eq([a.h,a.wide],[duplicate.h,duplicate.wide],'cache result')
 measureAll([req()]);eq(cache.measured,1,'cross-batch reuse')
 measureAll([req({...e,data:{...e.data,latex:'x'}}),req(e,{...s,body:8}),req(e,s,80),req({...e,boxed:true}),req({...e,frame:{pad:6,weight:2}})])
 eq(cache.measured,6,'measurement invalidation')
 editFixture(d=>d.adjustments={text:1,formula:2});const offset=req();measureAll([offset]);eq(cache.measured,7,'global type cache invalidation')
 const frozen=req({...e,frozenType:{text:0,formula:0}});measureAll([frozen]);eq(cache.measured,7,'equivalent effective type should reuse cache')
 eq([a.h,a.wide],[frozen.h,frozen.wide],'frozen type render')
 const table=element('table'),r1=req(table,s,160),r2=req({...table,data:{...table.data,widths:[25,75]}},s,160)
 measureAll([r1,r2]);eq(cache.measured,9,'table widths invalidate measurement')
 ok(!$('#measure').children.length,'batch host cleanup')
 // Independent scope/position/size/identity constraints.
 draft=fresh();draft.pages.push(page())
 for(const pg of draft.pages){
   const bb=box(),ee=element('text');bb.title='Scope fixture';bb.elements.push(ee);pg.boxes.push(bb)
   const safeArea=fixtureQueries(draft).safe(pg);Object.assign(bb,{x:safeArea.x,y:safeArea.y,w:300,h:100})
   Object.assign(ee,{x:0,y:0,w:240,h:25})
 }
 installFixture(draft);choose(doc.pages[0]);const scope=autoScope('page',[doc.pages[0].id]),contract=layoutContract(doc,scope,'pack',autoOptions())
 const source=copy(doc),candidate=copy(doc);candidate.pages[0].boxes[0].h-=5;ok(contract.assert(candidate),'Authorized geometry')
 const out=copy(doc);out.pages[1].boxes[0].h+=1;reject(()=>contract.assert(out),'protected page')
 const payload=copy(doc);payload.pages[0].boxes[0].elements[0].data.text='Changed';reject(()=>contract.assert(payload),'content or metadata')
 const type=copy(doc);type.pages[0].boxes[0].elements[0].style.body=12;reject(()=>contract.assert(type),'protected typography')
 const moved=copy(doc);moved.pages[1].boxes.push(moved.pages[0].boxes.pop());reject(()=>contract.assert(moved),'unauthorized page transfer')
 const resized=copy(doc);resized.width+=1;reject(()=>contract.assert(resized),'document settings')
 eq(source,doc,'Contract assertions never mutate project')
 // Selecting an individual element permits that child to change without
 // authorizing the surrounding topic or its siblings.
 const container=doc.pages[0].boxes[0],child=container.elements[0],sibling=element('text')
 editFixture(d=>fixtureQueries(d).find(container.id).elements.push(sibling))
 const local=autoScope('element',[child.id]),childContract=layoutContract(doc,local,'pack',autoOptions())
 const childEdit=copy(doc);childEdit.pages[0].boxes[0].elements[0].h-=1
 ok(childContract.assert(childEdit),'Authorized child geometry')
 const parentEdit=copy(childEdit);parentEdit.pages[0].boxes[0].w+=1
 reject(()=>childContract.assert(parentEdit),'protected or out-of-scope object')
 const siblingEdit=copy(childEdit);siblingEdit.pages[0].boxes[0].elements[1].h+=1
 reject(()=>childContract.assert(siblingEdit),'protected or out-of-scope object')
 editFixture(d=>d.pages[0].boxes[0].positionLock=true);const lockedBox=doc.pages[0].boxes[0]
 choose();const global=autoScope('document',[]),lockedContract=layoutContract(doc,global,'pack',autoOptions())
 const index=layoutIndex(doc),perms=layoutPermissions(index.get(lockedBox.id))
 ok(!perms.move&&perms.resize&&perms.format,'Independent position and size capabilities')
 const violator=copy(doc);violator.pages[0].boxes[0].x+=1;reject(()=>lockedContract.assert(violator),'position lock')
 // Foreground drawing is reserved in the solver and final rendered validation.
 // A behind-topic drawing is an explicit manual overlay, not a blocker.
 draft=fresh();draft.layout={...layoutDefaults,columns:1,inside:1,behavior:'Strict'}
 const pg=draft.pages[0],area=fixtureQueries(draft).safe(pg),topic=box(),textItem=element('text');topic.title='Drawing fixture';topic.elements=[textItem]
 Object.assign(topic,{x:area.x,y:area.y+200,w:area.w})
 pg.boxes.push(topic);fit(topic,'pack',false,topic.w,true,draft)
 pg.ink=[{...inkDefaults,id:uid(),kind:'Rectangle',fill:true,locked:true,points:[[area.x+3,area.y+3],[area.x+150,area.y+100]]}]
 const drawing=copy(pg.ink);installFixture(draft);choose();await ready()
 ok(layoutDrawingObstacles(pg).length===1,'Foreground drawing')
 const initial=copy(doc),blocked=layoutDrawingObstacles(pg)
 await previewAutomatic('pack')
 ok(proposal,'Expected safe drawing-aware pack');eq(doc,initial,'Preview mutation')
 actions['Apply layout']()
 ok(!blocked.some(r=>hit(r,boxes()[0])),'Pack covered protected drawing')
 eq(doc.pages[0].ink,drawing,'Drawing mutated')
 ok(!validate().length,'Drawing-safe validation')
 actions.Undo();eq(doc,initial,'Undo drawing-safe pack')
 editFixture(d=>fixtureQueries(d).boxes()[0].y=area.y);refresh();ok(validate().some(([,w])=>w==='Drawing collision'),'Collision warning')
 editFixture(d=>d.pages[0].ink[0].behind=true);refresh();ok(!validate().some(([,w])=>w==='Drawing collision'),'Behind-topic overlay permission')
 // Occupancy is the clipped union, not a sum of rectangle areas. A giant
 // nearly empty frame must not be mistaken for genuinely occupied content.
 editFixture(d=>{d.pages[0].ink=[];Object.assign(fixtureQueries(d).boxes()[0],{x:area.x,y:area.y,w:area.w,h:area.h})});refresh()
 const space=layoutPageSpace(doc.pages[0],{largest:true,rendered:true})
 ok(Math.abs(space.boxed-space.usable)<.001&&space.free<.001,'Full box area')
 ok(space.content>0&&space.content<space.boxed*.1,'Rendered content is distinct from frame')
 // Stale previews may not overwrite a newer in-place edit.
 await previewAutomatic('pack');ok(proposal,'Stale fixture has proposal')
 editFixture(d=>d.title='Newer title');const edited=copy(doc);actions['Apply layout']()
 eq(doc,edited,'Stale proposal overwrote source')
 ok(!modal.open&&/stale/.test($('#status').textContent),'Stale preview feedback')
 return '80 geometry oracle cases, cache keys, scoped invariants, drawing-safe Pack, actual occupancy and stale preview passed'
 }))
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
