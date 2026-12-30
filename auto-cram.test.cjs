const {loadApp}=require('./tests/browser/static-app.cjs')
// Selective physical typography, true minimums and target-page regression.
// Optional CRAM_BASE_APP compares the same fixture against Phase 2.
const assert=require('node:assert/strict'),path=require('node:path'),url=require('node:url')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 async function open(root){
   const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[]
   p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
   await loadApp(p,root);return {p,errors}
 }
 async function blocker(root,baseline=false){
   const {p,errors}=await open(root)
   try{return await p.evaluate(async baseline=>{
     const ok=(condition,msg)=>{if(!condition)throw Error(msg+' '+($('#working')?.textContent||''))}
     const draft=fresh();draft.width=4;draft.height=6;draft.style.formula=10;draft.adjustments={text:0,formula:.5}
     draft.layout={...layoutDefaults,columns:1,inside:1,behavior:'Strict'};draft.pages.push(page());draft.targetPages=1
     const [p1,p2]=draft.pages,a=fixtureQueries(draft).safe(p1),b=box(),t=element('text'),frozen=element('text'),wide=box(),f=element('formula')
     b.title='Minimum size text';b.elements=[t,frozen];wide.title='Large equation';wide.elements=[f]
     for(const [topic,pg] of [[b,p1],[wide,p2]]){pg.boxes.push(topic);Object.assign(topic,{x:a.x,y:a.y,w:a.w,h:180});topic.style.padding=1}
     const w=a.w-4;t.data.text='This is already at the minimum.';Object.assign(t,{x:0,y:0,w,h:25})
     frozen.data.text='Frozen typography';frozen.frozenType={text:0,formula:.5};Object.assign(frozen,{x:0,y:30,w,h:25})
     f.role='main';f.style={scale:.85,body:6/.85};f.data.description='Keep this description at 6 pt.'
     Object.assign(f,{x:0,y:0,w,h:90})
     // Find a real, non-wrapping equation that overflows at the original type
     // but fits at the physical 6pt floor. No hardcoded glyph widths.
     const initialStyle=fixtureQueries(draft).style(f),small=(6-draft.adjustments.formula)/initialStyle.scale
     let chosen
     for(let i=8;i<85;i++){
       f.data.latex='x+'.repeat(i)+'z'
       const large=layoutMeasureOne(f,initialStyle,false,f.w,draft),tiny=layoutMeasureOne({...f,style:{...f.style,formula:small}},{...initialStyle,formula:small},false,f.w,draft)
       if(large.wide&&!tiny.wide){chosen=f.data.latex;break}
     }
     ok(chosen,'Failed to construct minimum-blocker equation');installFixture(draft);choose();await ready()
     const size=(project,id)=>layoutPrintedPoints(layoutIndex(project).get(id),project)
     const old=JSON.stringify(doc),before=size(doc,f.id),minBefore=size(doc,t.id),frozenBefore=size(doc,frozen.id)
     const sourceIds=boxes().flatMap(b=>[b.id,...b.elements.map(e=>e.id)]).sort().join()
     if(!baseline){
       autoPreferences={shrink:true,cramText:true,cramFormula:false}
       await previewAutomatic('cram');ok(!proposal&&JSON.stringify(doc)===old&&/minimum/i.test($('#working').textContent),'Disabled formula category was changed');modal.close()
       autoPreferences={shrink:false};await previewAutomatic('cram');ok(!proposal&&JSON.stringify(doc)===old,'Geometry-only should fail');modal.close()
     }
     autoPreferences={shrink:true,cramText:false,cramFormula:true}
     const start=performance.now();await previewAutomatic('cram');const ms=Math.round(performance.now()-start)
     ok(JSON.stringify(doc)===old,'Preview mutated original')
     if(baseline){ok(!proposal,'Phase 2 unexpectedly solved minimum blocker');return {fit:false,note:$('#working').textContent,ms}}
     ok(proposal&&proposal.pages.length===1,'Selective Cram did not fit target')
     const after=size(proposal,f.id),minAfter=size(proposal,t.id),frozenAfter=size(proposal,frozen.id)
     ok(after[1]<before[1]&&after[1]>=6-.001&&Math.abs(after[0]-before[0])<.001,'Independent math reduction or physical floor failed')
     ok(Math.abs(minBefore[0]-minAfter[0])<.001&&layoutKey(frozenBefore)===layoutKey(frozenAfter),'Minimum/frozen type changed')
     ok(adjustment(proposal).formula<adjustment().formula&&adjustment(proposal).text===adjustment().text,'Global adjustment did not reflect formula reduction')
     const note=$('.cramNote').textContent;actions['Apply layout']()
     ok(!validate().length,'Rendered proposal has errors '+JSON.stringify(validate()))
     ok(sourceIds===boxes().flatMap(b=>[b.id,...b.elements.map(e=>e.id)]).sort().join(),'Content identity')
     ok(+$('#quickformula').value===adjustment().formula,'Toolbar modifier inconsistent')
     const live=find(f.id),rendered=Math.abs(parseFloat(getComputedStyle($('.katex',node(live))).fontSize)*.75*style(live).scale-after[1])
     ok(rendered<.01,'Actual browser-rendered formula size differs from physical calculation')
     actions['Text and formula sizes']();ok(+modal.querySelector('[aria-label="Formulas adjustment"]').value===adjustment().formula,'Sizes dialog modifier inconsistent');modal.close()
     const serial=JSON.stringify(doc);actions.Undo();ok(JSON.stringify(doc)===old,'Undo');actions.Redo();ok(JSON.stringify(doc)===serial,'Redo')
     await previewAutomatic('cram');ok(!proposal,'Repeated Cram');modal.close()
     installFixture(JSON.parse(serial));refresh();ok(!validate().length&&layoutKey(size(doc,f.id))===layoutKey(after),'Native save/reopen changed actual font')
     return {fit:true,before:before[1],after:after[1],modifier:adjustment().formula,ms,note}
   },baseline)}finally{assert.deepEqual(errors,[]);await p.close()}
 }
 try{
   if(process.env.CRAM_BASE_APP)console.log('Phase 2 blocker:',await blocker(process.env.CRAM_BASE_APP,true))
   console.log('Phase 3 blocker:',await blocker('.',false))
   const {p,errors}=await open('.')
   try{console.log(await p.evaluate(async()=>{
     const ok=(v,msg)=>{if(!v)throw Error(msg+' '+($('#working')?.textContent||''))}
     const actual=(project,id)=>layoutPrintedPoints(layoutIndex(project).get(id),project)
     // A scoped text element must fit its current frame without shrinking
     // inline equations or changing its siblings/document modifier.
     let draft=fresh();draft.style.minimum=4;const pg=draft.pages[0],b=box(),e=element('text'),sibling=element('text'),a=fixtureQueries(draft).safe(pg)
     pg.boxes.push(b);b.elements=[e,sibling];Object.assign(b,{x:a.x,y:a.y,w:260,h:220})
     e.style={body:12,formula:6};e.data.text='Long descriptive text with $x$ and a second explanation about a reference signal. '.repeat(4)
     Object.assign(e,{x:0,y:0,w:230,h:65});Object.assign(sibling,{x:0,y:90,w:180,h:30})
     installFixture(draft);choose(e);await ready();ok(validate().some(([id,msg])=>id===e.id&&msg.includes('overflow')),'Expected overflow fixture')
     const before=JSON.stringify(doc),siblingBefore=JSON.stringify(find(sibling.id)),sizes=actual(doc,e.id)
     autoPreferences={shrink:true,cramText:true,cramFormula:false}
     await previewAutomatic('cram');ok(proposal,'Scoped text fit unavailable')
     const result=actual(proposal,e.id),next=layoutIndex(proposal).get(e.id).o
     ok(result[0]<sizes[0]&&result[0]>=4-.001&&result[1]===sizes[1],'Text-only physical reduction')
     ok(next.w<=e.w&&next.h<=e.h&&next.x===e.x&&next.y===e.y,'Scoped Cram exceeded frame')
     ok(JSON.stringify(layoutIndex(proposal).get(sibling.id).o)===siblingBefore&&layoutKey(proposal.adjustments)===layoutKey(doc.adjustments),'Scope leakage')
     ok(JSON.stringify(doc)===before,'Preview mutated source');actions['Apply layout']();ok(!validate().length,'Scoped text render failed')
     // Real page-capacity pressure: measured strict-column geometry requires
     // both categories to shrink. A pinned topic inside the destination page
     // must remain byte-identical and prevent a global inherited-font change.
     draft=fresh();draft.width=4;draft.height=11;draft.style={...draft.style,body:10,formula:10,heading:11,minimum:6};draft.pages.push(page(),page());draft.targetPages=1
     draft.layout={...layoutDefaults,columns:1,inside:1,behavior:'Strict'}
     const w=fixtureQueries(draft).safe(draft.pages[0]).w,fixture=[]
     const shape=(b,s)=>{const requests=[],job=packShapeJob(b,w,1,s,requests);for(const _ of layoutMeasureBatch(requests,undefined,undefined,draft)){};return job()}
     const compact={...draft.style,padding:1,spacing:0,line:1.08,cell:1,paragraph:0},both={...compact,body:6,heading:6,formula:6}
     for(let i=0;i<9;i++){
       const b=box(),t=element('text'),f=element('formula');b.title='Capacity '+(i+1);b.elements=[t,f]
       t.data.text='Sampled reference signal and conversion relationship. '.repeat(3);f.data.latex='\\frac{V_o}{V_i}=\\frac{1}{1+sRC}';f.data.description='Transfer function.'
       fixture.push({normal:shape(b,draft.style),both:shape(b,both),text:shape(b,{...both,formula:10}),math:shape(b,{...both,body:10,heading:11})})
     }
     const cost=key=>fixture[0].normal.h+sum(fixture.slice(1).map(b=>b[key].h)),floor=cost('both'),oneCategory=Math.min(cost('text'),cost('math'))
     ok(oneCategory>floor+5,'Capacity fixture requires independent categories')
     draft.height=(floor+(oneCategory-floor)*.45+19.2)/96
     for(const [i,p] of draft.pages.entries()){
       let y=fixtureQueries(draft).safe(p).y
       for(const f of fixture.slice(i*3,i*3+3)){const topic=f.normal;Object.assign(topic,{x:fixtureQueries(draft).safe(p).x,y});p.boxes.push(topic);y+=topic.h}
     }
     fixtureQueries(draft).boxes()[0].positionLock=true;installFixture(draft);const pinned=boxes()[0];choose();refresh();ok(!validate().length,'Capacity source must be valid '+JSON.stringify(validate()))
     const original=JSON.stringify(doc),protectedTopic=JSON.stringify(pinned),originalIndex=layoutIndex(doc)
     autoPreferences={shrink:true,cramText:true,cramFormula:false};await previewAutomatic('cram');ok(!proposal&&JSON.stringify(doc)===original,'Text-only unexpectedly fit capacity fixture');modal.close()
     autoPreferences={shrink:true,cramText:false,cramFormula:true};await previewAutomatic('cram');ok(!proposal&&JSON.stringify(doc)===original,'Formula-only unexpectedly fit capacity fixture');modal.close()
     autoPreferences={shrink:true,cramText:true,cramFormula:true};await previewAutomatic('cram');ok(proposal?.pages.length===1,'Combined capacity fixture not fitted')
     const nextIndex=layoutIndex(proposal),reductions={text:0,formula:0}
     for(const [id,r] of originalIndex){if(r.kind==='page')continue;const aa=layoutTypeChannels(r,doc),bb=layoutTypeChannels(nextIndex.get(id),proposal);aa.forEach((ch,j)=>{ok(bb[j].points>=6-.001&&bb[j].points<=ch.points+.001,'Capacity physical type floor');reductions[ch.category]+=ch.points-bb[j].points})}
     ok(reductions.text>0&&reductions.formula>0&&JSON.stringify(nextIndex.get(pinned.id).o)===protectedTopic,'Both categories and pinned protection')
     ok(!proposal.adjustments,'Protected object requires local rather than document-wide reduction');actions['Apply layout']();ok(!validate().length,'Capacity render errors')
     // A frozen oversized formula is not eligible for shrink, and a locked
     // trailing page cannot be deleted even if it contains no topics.
     draft=fresh();draft.pages.push(page());draft.pages[1].locked=true;draft.targetPages=1;installFixture(draft);choose();refresh()
     const locked=JSON.stringify(doc);await previewAutomatic('cram');ok(!proposal&&JSON.stringify(doc)===locked&&/Locked/.test($('#working').textContent),'Locked page removal accepted');modal.close()
     editFixture(d=>d.pages[1].locked=false);refresh();await previewAutomatic('cram');ok(proposal&&proposal.pages.length===1,'Empty page removal failed');actions['Apply layout']()
     draft=fresh();draft.style.minimum=6;const box1=box(),eq=element('formula'),ar=fixtureQueries(draft).safe(draft.pages[0]);draft.pages[0].boxes.push(box1);box1.elements=[eq]
     Object.assign(box1,{x:ar.x,y:ar.y,w:200,h:120});Object.assign(eq,{x:0,y:0,w:188,h:70});eq.data.latex='x+'.repeat(300)+'z';eq.frozenType={text:0,formula:0}
     installFixture(draft);choose(eq);refresh();const failing=JSON.stringify(doc);autoPreferences={shrink:true,cramText:true,cramFormula:true}
     await previewAutomatic('cram');ok(!proposal&&JSON.stringify(doc)===failing&&/minimum/.test($('#working').textContent),'Frozen impossible equation accepted');modal.close()
     installFixture(fresh());const sample=copy(samples[2]);sample.document.requestedPages=1;await applyImport(parse(JSON.stringify(sample)),'New document');choose();await ready()
     const untouched=JSON.stringify(doc),pending=previewAutomatic('cram');modal.close();await pending;ok(JSON.stringify(doc)===untouched&&!modal.open,'Cancelled Cram mutated source')
     return {result:'Text-only scoped fitting, combined page capacity, pinned/frozen protection, locked/empty trailing pages and atomic failures passed',capacityReductions:reductions}
   }))}finally{assert.deepEqual(errors,[]);await p.close()}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
