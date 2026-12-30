const {loadApp}=require('./tests/browser/static-app.cjs')
// Phase 4: reproducible early-stop, empty-frame and selective-growth cases.
// Optional FILL_BASE_APP compares the same fixtures with Phase 3.
const assert=require('node:assert/strict'),path=require('node:path'),url=require('node:url')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 async function open(root){
   const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[]
   p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
   await loadApp(p,root);return {p,errors}
 }
 async function regressions(root,baseline){
   const {p,errors}=await open(root)
   try{return await p.evaluate(async baseline=>{
     const ok=(v,m)=>{if(!v)throw Error(m+' '+($('#working')?.textContent||''))}
     const coverage=()=>{const m=layoutDocumentSpace(doc.pages,{rendered:true});return {printed:100*m.content/m.usable,boxed:100*m.boxed/m.usable}}
     const content=()=>layoutKey(boxes().map(b=>[b.id,b.title,b.elements.map(e=>[e.id,e.data])]).sort((a,b)=>a[0].localeCompare(b[0])))
     let draft=fresh();draft.pages.push(page(),page());draft.layout={...layoutDefaults,columns:2,inside:1,columnGap:4,behavior:'Strict'}
     for(const [i,pg] of draft.pages.entries()){
       const a=fixtureQueries(draft).safe(pg),w=(a.w-4)/2
       for(let j=0;j<(i===2?23:24);j++){
         const b=box(),e=element('text');b.title='Reference '+(24*i+j+1);e.data.text='Key concept and relationship';b.elements=[e];b.style.padding=1
         Object.assign(b,{x:a.x+(j%2)*(w+4),y:a.y+Math.floor(j/2)*60,w,h:55});Object.assign(e,{x:0,y:0,w:w-4,h:25});pg.boxes.push(b)
       }
     }
     installFixture(draft);choose();await ready();ok(!validate().length,'Dense fixture invalid')
     const old=JSON.stringify(doc),payload=content(),before=coverage();autoPreferences={boost:2,goal:98,spacing:false}
     if(!baseline){const pending=previewAutomatic('fill');modal.close();await pending;ok(JSON.stringify(doc)===old&&!modal.open,'Cancel mutated document')}
     const start=performance.now();await previewAutomatic('fill');const ms=Math.round(performance.now()-start)
     ok(proposal&&JSON.stringify(doc)===old,'Dense preview missing or mutated source');const note=$('.cramNote').textContent
     if(!baseline)ok($('.stats',modal).textContent.includes('Printed content (scope)'),'Review does not distinguish printed coverage')
     actions['Apply layout']();ok(!validate().length&&content()===payload&&doc.pages.length===3,'Dense apply invalid')
     const dense={before,after:coverage(),modifier:adjustment().text,ms,note}
     if(baseline)ok(dense.modifier===.3,'Prior dense shortcut not reproduced')
     else{
       ok(dense.modifier===2&&dense.after.printed>dense.before.printed*1.4,'Large document stopped too early')
       const applied=JSON.stringify(doc);actions.Undo();ok(JSON.stringify(doc)===old,'Undo');actions.Redo();ok(JSON.stringify(doc)===applied,'Redo')
       lastResult='';await previewAutomatic('fill');ok(!proposal&&JSON.stringify(doc)===applied,'Growth cap is not stable across repeat');modal.close()
       installFixture(checkProject(JSON.parse(applied)));refresh();ok(!validate().length&&adjustment().text===2,'Save/reopen')
     }
     // A nearly empty frame occupies the whole usable page. It must NOT
     // satisfy a printed-content coverage goal merely because it is large.
     draft=fresh();draft.layout={...layoutDefaults,columns:1,inside:1,behavior:'Strict'}
     const pg=draft.pages[0],a=fixtureQueries(draft).safe(pg),b=box(),e=element('text');pg.boxes=[b];b.title='Sparse frame';e.data.text='A short reference about sampling and signal reconstruction. '.repeat(5);b.elements=[e]
     b.style.padding=1;Object.assign(b,{x:a.x,y:a.y,w:a.w,h:a.h});Object.assign(e,{x:0,y:0,w:a.w-4,h:75})
     installFixture(draft);choose();await ready();ok(!validate().length,'Sparse fixture invalid');const sparseBefore=coverage(),saved=JSON.stringify(doc)
     autoPreferences={boost:2,goal:90,spacing:false};await previewAutomatic('fill')
     if(baseline){ok(!proposal&&/utilization target/.test($('#working').textContent),'Prior false full-frame stop not reproduced');return {dense,sparse:{before:sparseBefore,note:$('#working').textContent}}}
     ok(proposal&&JSON.stringify(doc)===saved,'Empty frame falsely reported full');actions['Apply layout']()
     const sparse={before:sparseBefore,after:coverage(),modifier:adjustment().text}
     ok(sparse.modifier===2&&sparse.after.printed>sparse.before.printed&&sparse.after.boxed<90&&!validate().length,'Sparse frame was not meaningfully expanded/reflowed')
     actions.Undo();ok(JSON.stringify(doc)===saved,'Sparse undo');autoPreferences={boost:2,goal:2,spacing:false}
     await previewAutomatic('fill');ok(proposal&&/target reached/i.test($('.cramNote').textContent),'Real coverage target not reached');actions['Apply layout']()
     const goalResult={coverage:coverage().printed,modifier:adjustment().text}
     ok(goalResult.coverage>=2-.005&&goalResult.modifier>0&&goalResult.modifier<2,'Search ignored actual goal or grew beyond necessary limit '+JSON.stringify(goalResult))
     // A real already-reached printed goal should be a no-op, independently
     // of the still-available font increase.
     autoPreferences={boost:3,goal:2,spacing:false};const atGoal=JSON.stringify(doc)
     await previewAutomatic('fill');ok(!proposal&&/printed-content utilization target/.test($('#working').textContent)&&JSON.stringify(doc)===atGoal,'Actual target not honored');modal.close()
     return {dense,sparse,goalResult}
   },baseline)}finally{assert.deepEqual(errors,[]);await p.close()}
 }
 try{
   if(process.env.FILL_BASE_APP)console.log('Phase 3:',await regressions(process.env.FILL_BASE_APP,true))
   console.log('Phase 4:',await regressions('.',false))
   const {p,errors}=await open('.')
   try{console.log(await p.evaluate(async()=>{
     const ok=(v,m)=>{if(!v)throw Error(m+' '+($('#working')?.textContent||''))}
     const type=(project,id,key)=>layoutTypeChannels(layoutIndex(project).get(id),project).find(c=>c.key===key).points
     const shape=(b,w,s,project)=>{const requests=[],job=packShapeJob(b,w,1,s,requests);for(const _ of layoutMeasureBatch(requests,undefined,undefined,project)){}return job()}
     const apply=async()=>{const old=JSON.stringify(doc);await previewAutomatic('fill');ok(proposal&&JSON.stringify(doc)===old,'No safe Fill proposal or source mutated');actions['Apply layout']();ok(!validate().length,'Invalid Fill '+JSON.stringify(validate()))}
     // Wide strict-column formula at 6 pt cannot grow all the way to 8 pt.
     // Other formulas and text can, even when a pinned sibling disallows a
     // document-wide adjustment. Keep native styles/content of pinned topic.
     let draft=fresh();draft.width=4;draft.height=8;draft.pages.push(page());draft.layout={...layoutDefaults,columns:1,inside:1,behavior:'Strict'}
     const [p1,p2]=draft.pages,a=fixtureQueries(draft).safe(p1),w=a.w,b=box(),f=element('formula'),other=box(),t=element('text'),g=element('formula'),pinnedTopic=box(),pinnedText=element('text')
     b.title='Width limited';b.elements=[f];b.style.padding=1;other.title='Flexible reference';other.elements=[t,g];pinnedTopic.elements=[pinnedText];pinnedTopic.title='Pinned reference';pinnedTopic.positionLock=true
     t.data.text='Conversion gain and reference voltage';g.data.latex='V=IR';g.role='main';g.style.scale=.8
     let chosen
     for(let i=10;i<100;i++){
       f.data.latex='x+'.repeat(i)+'z';f.w=w-4
       const s={...draft.style,...b.style},normal=layoutMeasureOne(f,s,false,f.w,draft),larger=layoutMeasureOne(f,{...s,formula:8},false,f.w,draft)
       if(!normal.wide&&larger.wide){chosen=f.data.latex;break}
     }
     ok(chosen,'Unable to construct wide equation')
     for(const [topic,pg,y] of [[b,p1,a.y],[other,p2,a.y],[pinnedTopic,p2,a.y+360]]){
       const s={...draft.style,...topic.style},r=shape(topic,w,s,draft);ok(r,'Shape unavailable');Object.assign(topic,r,{x:a.x,y});pg.boxes.push(topic)
     }
     installFixture(draft);choose();await ready();ok(!validate().length,'Selective source invalid');const oldPinned=JSON.stringify(find(pinnedTopic.id)),f0=type(doc,f.id,'formula'),g0=type(doc,g.id,'formula'),t0=type(doc,t.id,'body')
     autoPreferences={boost:2,goal:98,spacing:false};await apply()
     const f1=type(doc,f.id,'formula'),g1=type(doc,g.id,'formula'),t1=type(doc,t.id,'body')
     ok(f1>=f0&&f1<f0+2-.001&&Math.abs(g1-g0-2)<.001&&Math.abs(t1-t0-2)<.001,'Wide formula blocked other eligible growth '+[f0,f1,g0,g1,t0,t1])
     ok(JSON.stringify(find(pinnedTopic.id))===oldPinned&&adjustment().text===0&&adjustment().formula===0,'Pinned content or inherited size changed')
     const live=find(g.id),rendered=parseFloat(getComputedStyle($('.katex',node(live))).fontSize)*.75*style(live).scale
     ok(Math.abs(rendered-g1)<.01,'Actual scaled KaTeX type does not match planned growth')
     const scopedSource=JSON.stringify(doc.pages[0]),lockedBefore=JSON.stringify(find(pinnedTopic.id));choose(find(t.id));autoPreferences={text:true,formula:false,boost:3,spacing:false}
     await apply();ok(type(doc,t.id,'body')>t1&&type(doc,g.id,'formula')===g1&&JSON.stringify(doc.pages[0])===scopedSource&&JSON.stringify(find(pinnedTopic.id))===lockedBefore,'Scoped text-only Fill leaked')
     // Native table percentages, media dimensions, frozen type and foreground
     // drawings must survive independently of the new growth objective.
     draft=fresh();const pg=draft.pages[0],area=fixtureQueries(draft).safe(pg),topic=box(),table=element('table'),img=element('image'),frozen=element('text')
     const canvas=document.createElement('canvas');canvas.width=180;canvas.height=90;canvas.getContext('2d').fillRect(0,0,180,90)
     img.data.src=canvas.toDataURL();img.data.ratio=2;img.w=180;table.data.widths=[35,65];frozen.frozenType={text:0,formula:0};topic.elements=[table,img,frozen]
     const measured=shape(topic,350,draft.style,draft);Object.assign(topic,measured,{x:area.x,y:area.y});pg.boxes=[topic]
     pg.ink=[{id:uid(),kind:'Rectangle',points:[[area.x+400,area.y+30],[area.x+550,area.y+110]],weight:2,color:'#000000',behind:false}]
     installFixture(draft);choose();await ready();ok(!validate().length,'Media source invalid '+JSON.stringify(validate()))
     const media=layoutKey([find(img.id).w,find(img.id).h,find(img.id).data]),widths=layoutKey(table.data.widths),ink=layoutKey(pg.ink),frozen0=type(doc,frozen.id,'body')
     autoPreferences={text:true,formula:true,boost:2,spacing:true,goal:98};await apply()
     ok(layoutKey([find(img.id).w,find(img.id).h,find(img.id).data])===media&&layoutKey(find(table.id).data.widths)===widths&&layoutKey(doc.pages[0].ink)===ink&&type(doc,frozen.id,'body')===frozen0,'Authored dimensions, drawing or frozen type changed')
     editFixture(d=>{d.pages.push(page());d.targetPages=1;const extra=box();d.pages[1].boxes=[extra]});refresh();choose();const bad=JSON.stringify(doc)
     await previewAutomatic('fill');ok(!proposal&&JSON.stringify(doc)===bad&&/Auto-Cram first/.test($('#working').textContent),'Overflow should not be hidden or dropped');modal.close()
     return {wideFormula:[f0,f1],independentFormula:[g0,g1],independentText:[t0,t1],result:'Scope, locks, scale, frozen type, table/media dimensions, drawing and overflow checks passed'}
   }))}finally{assert.deepEqual(errors,[]);await p.close()}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
