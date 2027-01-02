const {loadApp}=require('./static-app.cjs')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'}),p=await browser.newPage({viewport:{width:1600,height:1200}})
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 const out=process.env.OUTDIR||require('node:os').tmpdir()
 try{
  await loadApp(p)
  const results=await p.evaluate(async()=>{
   const {createRegionPolicy}=await import('./src/domain/layout/regions.mjs')
   const {academicLocations}=await import('./src/domain/document/hierarchy.mjs')
   const ok=(v,m)=>{if(!v)throw Error(m)}
   const text=(id,i)=>({id,type:'text',text:i%2?'Recognize the input. Verify the result.':'Check the condition and apply the relation.'})
   const topics=(prefix,n)=>Array.from({length:n},(_,i)=>({id:prefix+i,title:prefix+' variation '+(i+1),logicalOrder:i+1,methodIds:[prefix+'-method-'+i],elements:[text(prefix+'text'+i,i)]}))
   const source={schemaVersion:'2.1',document:{title:'Synthetic hierarchy and readability',requestedPages:2,style:{body:8,formula:7,minimum:6},layout:{behavior:'Flexible',columns:0,span:true,order:'Auto'}},groups:[
     {id:'root',title:'Main topic',order:1,boxes:[{id:'definition',title:'Common definition',logicalOrder:1,elements:[text('definitionText',0)]}]},
     {id:'family',title:'Family',parentId:'root',order:2,boxes:[]},
     {id:'typeA',title:'Problem type A',parentId:'family',order:1,boxes:topics('a',5)},
     {id:'variationA',title:'Variation A',parentId:'typeA',order:6,boxes:topics('av',4)},
     {id:'typeB',title:'Problem type B',parentId:'family',order:2,boxes:topics('b',5)},
     {id:'variationB',title:'Variation B',parentId:'typeB',order:6,boxes:topics('bv',5)},
     {id:'second',title:'Independent topic',order:2,boxes:topics('z',4)},
     {id:'methods',title:'Supporting procedure and graph',parentId:'root',order:3,boxes:[{id:'route',title:'Worked procedure',logicalOrder:1,methodIds:['Route-1'],elements:[
       {id:'routeSteps',type:'procedure',style:{line:1.3,paragraph:1.5},steps:['Identify the correct relation.','Substitute the given values.','Verify the result and units.'],helperRefs:[{targetId:'definition'}]},
       {id:'routeExample',type:'example',problem:'Find the output',given:'a=2, b=3',formulas:'$y=a+b$',calculations:'$2+3=5$',answer:'5',methodIds:['Route-1']}
     ]},{id:'wide',title:'Wide plot and table',logicalOrder:2,w:420,elements:[{id:'testPlot',type:'graph',name:'Measured output',curves:['sin(x)'],annotation:'Trace label',xLabel:'time',yLabel:'value',ratio:2,labelPoints:8,w:380,h:220},
       {id:'wideTable',type:'table',headers:['Input','Condition','Method','Output'],rows:[['$x$','In range','Compute','Verify']],widths:[20,30,30,20]}]}]}
   ]}
   await applyImport(parse(JSON.stringify(source)),'New document');choose();await ready()
   ok(!validate().length,'Coordinate-free initial placement produced issues: '+JSON.stringify(validate()))
   const semantic=()=>layoutKey(doc.pages.flatMap(p=>p.boxes.map(b=>[b.id,b.title,b.groupId,b.logicalOrder,b.methodIds,b.helperRefs,b.elements.map(e=>[e.id,e.data,e.methodIds,e.helperRefs])])).sort((a,b)=>a[0].localeCompare(b[0])))
   const graphPoints=()=>{const svg=node(find('testPlot')).querySelector('svg.plot'),text=svg.querySelector('text'),m=text.getScreenCTM(),root=node(parent(parent(find('testPlot')))),scale=root.getBoundingClientRect().width/(doc.width*96);return Math.hypot(m.a,m.b)*Number(svg.getAttribute('font-size'))*.75/scale}
   editFixture(d=>{const e=fixtureQueries(d).find('testPlot');e.style.scale=.8;e.frame={side:'all',pad:4,weight:1,line:'solid',color:'#000000'}});draw();await ready()
   const start=graphPoints(),before=semantic(),routeStyle=style(find('routeSteps')),graphSize=[find('testPlot').w,find('testPlot').h]
   ok(Math.abs(start-8)<.12,'Graph label effective points '+start);ok(!validate().length,'Initial frame/scale invalid '+JSON.stringify(validate()))
   const scopeScore=()=>createRegionPolicy(doc,autoScope('document',[],doc)).score(doc.pages.map(p=>p.boxes))
   const initial=scopeScore(),operations=[]
   for(const [mode,target] of [['pack',undefined],['cram',1],['fill',1]]){
    choose();const input=JSON.stringify(doc),begin=performance.now();await previewAutomatic(mode,target)
    if(proposal){ok(JSON.stringify(doc)===input,'Preview changed committed state');actions['Apply layout']();await ready()}
    else modal.close()
    ok(semantic()===before,'Lost content or academic identity in '+mode)
    ok(!validate().length,mode+' caused issues '+JSON.stringify(validate()))
    ok(Math.abs(graphPoints()-start)<.12,mode+' scaled protected plot labels')
    ok(find('testPlot').w===graphSize[0]&&find('testPlot').h>=graphSize[1]-.01,'Graph geometry lost')
    const s=style(find('routeSteps'));ok(s.line>=routeStyle.line-.001&&s.paragraph>=routeStyle.paragraph-.001,'Procedure spacing reduced')
    ok(JSON.stringify(find('wideTable').data.widths)==='[20,30,30,20]','Authored table widths changed')
    ok(academicLocations(doc).get('Route-1').length===2,'Method mapping changed')
    operations.push({mode,ms:Math.round(performance.now()-begin),pages:doc.pages.length,cohesion:scopeScore(),graphPoints:graphPoints()})
   }
   ok(doc.pages.length===1,'Failed exact Cram allocation')
   const final=JSON.stringify(doc)
   // Negative scoped/locked case: selecting one page cannot move adjacent
   // pages, even when a common branch spans both; locked overflow rejects Cram.
   editFixture(d=>{d.pages.push(page());const pg=d.pages[1],b=fixtureQueries(d).find('bv4');const origin=fixtureQueries(d).parent(b);origin.boxes.splice(origin.boxes.indexOf(b),1);pg.boxes.push(b);b.x=10;b.y=10;b.locked=true;d.targetPages=1});draw();await ready()
   const other=JSON.stringify(doc.pages[1]),locked=JSON.stringify(find('bv4'))
   choose(doc.pages[0]);await previewAutomatic('pack');if(proposal){actions['Apply layout']();await ready()}else modal.close()
   ok(JSON.stringify(doc.pages[1])===other&&JSON.stringify(find('bv4'))===locked,'Scope or lock changed')
   choose();const rejectedSource=JSON.stringify(doc);await previewAutomatic('cram',1);ok(!proposal&&JSON.stringify(doc)===rejectedSource,'Impossible locked allocation accepted');modal.close()
   installFixture(JSON.parse(final));choose();draw();await ready()
   // Lower the ordinary body style intentionally: protected graph labels are
   // independent from this channel and its frame even at actual print scale.
   const pointsBefore=graphPoints();editFixture(d=>{d.adjustments={text:-1,formula:0}});draw();await ready();ok(Math.abs(graphPoints()-pointsBefore)<.12,'Text modifier affected labels')
   installFixture(JSON.parse(final));choose();draw();await ready()
   editFixture(d=>{fixtureQueries(d).find('testPlot').data.annotation='Unfit plot annotation '.repeat(35)});draw();await ready()
   const graph=find('testPlot');ok(validate().some(([id,m])=>id===graph.id&&m==='Content overflow'),'Actual clipped plot labels were not warned')
   ok(layoutMeasureOne(graph,style(graph)).wide,'Clipped plot label was accepted by candidate measurement')
   const strict={schemaVersion:'2.1',document:{requestedPages:1},groups:[{id:'strictRoot',title:'Strict layout',layout:{columns:2,behavior:'Strict',columnGap:4,span:false},boxes:[]},{id:'strictChild',parentId:'strictRoot',title:'Child',boxes:topics('strict',5)}]}
   await applyImport(strict,'New document');choose();await ready();await previewAutomatic('pack');if(proposal){actions['Apply layout']();await ready()}else modal.close()
   const a=fixtureQueries(doc).safe(doc.pages[0]),step=(a.w+4)/2
   ok(boxes().every(b=>Math.abs(b.w+4-step)<.1&&Math.abs((b.x-a.x)/step-Math.round((b.x-a.x)/step))<.001),'Inherited strict grid was overridden')
   ok(!validate().length,'Strict grid generated layout issues')
   installFixture(JSON.parse(final));choose();draw();await ready()
   return {initial,operations,graphPoints:graphPoints(),lockedScopePreserved:true,impossibleAllocationRejected:true,clippedLabelsRejected:true,strictGridPreserved:true,issues:validate()}
  })
  await p.locator('#pages .page').first().screenshot({path:path.join(out,'spatial-phase3-final.png'),animations:'disabled'})
  const pdf=await p.pdf({path:path.join(out,'spatial-phase3-final.pdf'),preferCSSPageSize:true,printBackground:true})
  let api;try{api=require.resolve('pdfjs-dist/legacy/build/pdf.mjs')}catch{api=path.resolve(process.execPath,'../../../node/node_modules/pdfjs-dist/legacy/build/pdf.mjs')}
  const reader=await import(pathToFileURL(api).href),parsed=await reader.getDocument({data:new Uint8Array(pdf),disableFontFace:true}).promise
  assert.equal(parsed.numPages,1);const items=(await (await parsed.getPage(1)).getTextContent()).items,labels=items.filter(t=>t.str.includes('Trace label'))
  assert(labels.length,'Graph label missing from printed PDF');const pointSize=Math.hypot(labels[0].transform[2],labels[0].transform[3]);assert(Math.abs(pointSize-8)<.2,`Printed graph label ${pointSize} pt`)
  const text=items.map(t=>t.str).join(' ');for(const cue of ['Identify the correct relation','Substitute the given values','Verify the result','ANSWER'])assert(text.includes(cue),`Missing PDF text: ${cue}`)
  await parsed.destroy();assert.deepEqual(errors,[]);results.pdf={pages:1,labelPoints:pointSize,procedureTextPreserved:true};fs.writeFileSync(path.join(out,'spatial-phase3-smoke.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2))
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
