const {loadApp}=require('./tests/browser/static-app.cjs')
// Phase 5: integration regressions for the secondary automatic tools.
const assert=require('node:assert/strict'),path=require('node:path'),url=require('node:url')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'}),p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[]
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 try{
   await loadApp(p)
   console.log(await p.evaluate(async()=>{
     const ok=(v,m)=>{if(!v)throw Error(m+' '+($('#working')?.textContent||'')+' '+JSON.stringify(alerts.slice(0,3)))}
     const same=(a,b)=>layoutKey(a)===layoutKey(b)
     const applied=async(mode)=>{const old=JSON.stringify(doc);await actions[mode]();ok(proposal&&JSON.stringify(doc)===old,mode+' did not safely preview');actions['Apply layout']();ok(!validate().length,mode+' produced warnings')}
     // Auto-Fit keeps topic positions, preserves explicit media and table
     // dimensions, and only changes the selected scope. A pinned topic on
     // the other page must remain byte-identical even through contextual Pack.
     let draft=fresh();draft.pages.push(page());const [p1,p2]=draft.pages,a=fixtureQueries(draft).safe(p1),b=box(),t=element('text'),f=element('formula'),table=element('table'),graph=element('graph'),other=box(),z=element('text')
     b.title='Tighten only this topic';b.elements=[t,f,table,graph];p1.boxes=[b];other.title='Protected second page';other.elements=[z];other.positionLock=true;p2.boxes=[other]
     Object.assign(b,{x:a.x+20,y:a.y+30,w:500,h:440});Object.assign(other,{x:a.x,y:a.y,w:340,h:120});Object.assign(z,{x:0,y:0,w:240,h:35})
     t.data.text='Short reference';f.data.latex='\\frac{V_o}{V_i}';table.data.widths=[35,65];graph.w=150;graph.data.ratio=2
     for(const [i,e] of b.elements.entries()){Object.assign(e,{x:15,y:10+i*92,w:e===graph?150:260,h:e===graph?85:65})}
     installFixture(draft);choose(b);await ready();ok(!validate().length,'Fit fixture')
     const before=JSON.stringify(doc),pinnedPage=JSON.stringify(doc.pages[1]),media=layoutKey([find(graph.id).w,find(graph.id).h,find(graph.id).data]),widths=layoutKey(find(table.id).data.widths),position=[b.x,b.y],sizes=layoutKey([...layoutIndex(doc)].filter(([,r])=>r.kind!=='page').map(([id,r])=>[id,layoutPrintedPoints(r,doc)]))
     await applied('Auto-Fit');const tight=find(b.id)
     ok(tight.w<b.w&&tight.h<b.h&&same([tight.x,tight.y],position)&&JSON.stringify(doc.pages[1])===pinnedPage,'Fit changed anchor or scope')
     ok(same([find(graph.id).w,find(graph.id).h,find(graph.id).data],JSON.parse(media))&&layoutKey(find(table.id).data.widths)===widths,'Fit changed authored dimensions')
     ok(layoutKey([...layoutIndex(doc)].filter(([,r])=>r.kind!=='page').map(([id,r])=>[id,layoutPrintedPoints(r,doc)]))===sizes,'Fit changed typography')
     const after=JSON.stringify(doc);actions.Undo();ok(JSON.stringify(doc)===before,'Fit Undo');actions.Redo();ok(JSON.stringify(doc)===after,'Fit redo')
     lastResult='';await actions['Auto-Fit']();ok(!proposal&&JSON.stringify(doc)===after,'Fit repeat failed to converge');modal.close()
     choose(find(t.id));editFixture(d=>{const item=fixtureQueries(d).find(t.id);item.w+=40;item.h+=25});refresh();const parentBefore=layoutKey(layoutWithout(currentBox(),'elements')),siblingsBefore=layoutKey(siblings(selected()).filter(e=>e!==selected()))
     actions['Fit element']();ok(layoutKey(layoutWithout(currentBox(),'elements'))===parentBefore&&layoutKey(siblings(selected()).filter(e=>e!==selected()))===siblingsBefore,'Immediate element Fit touched surroundings')
     actions.Undo();choose(doc.pages[0]);await applied('Pack page');ok(JSON.stringify(doc.pages[1])===pinnedPage,'Contextual page Pack leaked across scope')
     // The same formula rendered through different stored offsets must share
     // an exact measurement; differently sized proposals still get measured.
     const e=element('formula');e.data.latex='\\frac{a}{b}+x^2';e.data.id='one';e.role='main';e.w=180
     const session=createLayoutMeasurements(true),s={...doc.style},read=(o,w,st=s)=>{const r={o:{...o,w},w,s:st};for(const _ of layoutMeasureBatch([r],session)){}return r}
     const r1=read(e,180),r2=read({...e,data:{...e.data,id:'two'}},180),r3=read(e,120),r4=layoutMeasureOne({...e,w:120},s)
     ok(session.measured===2&&session.hits===1&&session.markupHits>=1&&same([r1.h,r1.wide],[r2.h,r2.wide])&&same([r3.h,r3.wide],[r4.h,r4.wide]),'Renderer cache mismatch')
     // Import respects the receiving page's strict grid and larger font;
     // a behind-topic drawing is explicitly not an obstacle, while a
     // foreground rectangle reserves its painted area.
     draft=fresh();draft.layout={...layoutDefaults,columns:2,inside:1,behavior:'Strict',columnGap:8};const pg=draft.pages[0],ar=fixtureQueries(draft).safe(pg),w=(ar.w-8)/2
     pg.style={body:12,formula:12,heading:12};const fixed=box(),fixedText=element('text');fixed.title='Existing locked';fixed.elements=[fixedText];fixed.locked=true;Object.assign(fixed,{x:ar.x,y:ar.y,w,h:ar.h});Object.assign(fixedText,{x:0,y:0,w:w-12,h:60});pg.boxes=[fixed]
     pg.ink=[{...inkDefaults,id:uid(),kind:'Rectangle',behind:true,points:[[ar.x+w+8,ar.y],[ar.x+ar.w,ar.y+ar.h]]},{...inkDefaults,id:uid(),kind:'Rectangle',behind:false,points:[[ar.x+w+20,ar.y+8],[ar.x+ar.w-8,ar.y+70]]}]
     installFixture(draft);choose();await ready();ok(!validate().length,'Import fixture invalid');const original=JSON.stringify(doc),fixedBefore=JSON.stringify(find(fixed.id)),inkBefore=JSON.stringify(pg.ink)
     const input={schemaVersion:'2.0',groups:[{id:'freshGroup',title:'Supplement',boxes:[{id:'freshBox',title:'New formula reference',w,elements:[{id:'freshText',type:'text',text:'Reference signal and conversion gain. '.repeat(8)},{id:'freshTable',type:'table',headers:['Name','Value'],rows:[['Gain','10']],widths:[30,70]},{id:'freshGraph',type:'graph',curves:['sin(x)'],ratio:2,w:140,h:80}]}]}]}
     await applyImport(parse(JSON.stringify(input)),'Fill Empty Space');const added=find('freshBox')
     ok(doc.pages.length===1&&added&&Math.abs(added.x-(ar.x+w+8))<.05&&added.y>ar.y+70&&Math.abs(added.w-w)<.05&&!validate().length,'Import did not honor destination geometry')
     ok(JSON.stringify(find(fixed.id))===fixedBefore&&JSON.stringify(doc.pages[0].ink)===inkBefore&&same(find('freshTable').data.widths,[30,70])&&find('freshGraph').w===140,'Import changed old records or authored widths')
     actions.Undo();ok(JSON.stringify(doc)===original,'Import undo')
     // With a negative document offset, relative scaling is not simply
     // proportional to printed points. Repair must respect the real floor.
     draft=fresh();draft.mode='Manual';draft.adjustments={text:-2,formula:-2};const q=draft.pages[0],bb=box(),ff=element('formula');bb.sizeLock=true;bb.title='Equation';bb.elements=[ff];q.boxes=[bb]
     Object.assign(bb,{x:20,y:20,w:160,h:150});Object.assign(ff,{x:0,y:0,w:148,h:50});ff.style.formula=14
     const st=style(ff,draft),floor=repairScaleFloor(ff,st,draft);ok(Math.abs(floor-8/14)<.00001,'Physical floor with negative adjustment')
     let impossible,possible
     for(let n=4;n<100;n++){
       ff.data.latex='x+'.repeat(n)+'z';const s0=layoutMeasureOne(ff,st,false,ff.w,draft),s1=layoutMeasureOne(ff,{...st,scale:floor},false,ff.w,draft),s2=layoutMeasureOne(ff,{...st,scale:.5},false,ff.w,draft)
       if(s0.wide&&!s1.wide)possible=ff.data.latex
       if(s1.wide&&!s2.wide){impossible=ff.data.latex;break}
     }
     ok(impossible&&possible,'Unable to generate floor fixtures');ff.data.latex=impossible;installFixture(draft);choose();await ready();ok(overflowIds(validate()).has(ff.id),'Expected formula overflow')
     const fail=JSON.stringify(doc);await fixAllOverflow();ok(JSON.stringify(doc)===fail,'Repair applied unsafe reduction')
     editFixture(d=>fixtureQueries(d).find(ff.id).data.latex=possible);refresh();await fixAllOverflow();ok(!validate().length&&smallestType(find(ff.id))>=6-.001&&style(find(ff.id)).scale<1,'Repair failed safe real-point fit')
     return 'Scoped Auto-Fit/Pack, actual cache parity, strict destination import with drawings, protected records, physical overflow floor and atomic undo passed'
   }))
   assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
