const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const {serveApp}=require('./static-app.cjs')
const mods=path.resolve(process.execPath,'../../../node/node_modules')
function resolve(name){try{return require.resolve(name)}catch{return require.resolve(path.join(mods,name))}}

// Deterministic academic cards, not a claim of independently verified syllabus
// coverage. Exercise the actual shipping entry, issued tickets and PDF path.
const groups=[
 {id:'conv',title:'Convolution',order:1,boxes:[]},
 {id:'discrete',title:'Discrete-time sequences',parentId:'conv',order:1,boxes:[]},
 {id:'circular',title:'Circular convolution',parentId:'discrete',order:1,boxes:[]},
 {id:'direct',title:'Direct and DFT variants',parentId:'circular',order:1,boxes:[]},
 {id:'linear',title:'Linear convolution',parentId:'discrete',order:2,boxes:[]},
 {id:'math',title:'Supporting mathematics',order:2,boxes:[]}
]
const document={title:'Fixed convolution practice reference',requestedPages:2,width:8.5,height:11,margins:[.1,.1,.1,.1],style:{body:8,formula:8,minimum:6},layout:{behavior:'Flexible',columns:0,span:true,order:'Auto'},importMode:'new'}
const helper={id:'wrap',title:'Modulo indexing',elements:[{id:'wrapText',type:'text',text:'Wrap negative indices modulo N into 0 through N minus 1.'}]}
const basic=['Recognize the specified circular length N.','Multiply aligned samples and sum.','Verify the N output samples.']
const approved=[basic[0],'For each n, wrap n minus k modulo N before indexing h.',basic[1],basic[2]]
const card={id:'methodCard',title:'Circular method',methodIds:['DIRECT','DFT'],helperRefs:[{targetId:'wrap',label:'Modulo indexing'}],elements:[
 {id:'directSteps',type:'procedure',steps:basic,methodIds:['DIRECT'],helperRefs:[{targetId:'wrap',label:'Modulo indexing'}],style:{line:1.25,paragraph:1}},
 {id:'dftEquation',type:'formula',latex:'Y[k]=X[k]H[k]',methodIds:['DFT'],helperRefs:[{targetId:'wrap'}]}
]}
const example={id:'workedCard',title:'Two sample check',methodIds:['DIRECT'],elements:[{id:'worked',type:'example',problem:'Circularly convolve [1, 2] with [3, 4].',given:'N=2',formulas:String.raw`$y[n]=\sum_k x[k]h[(n-k)\bmod N]$`,calculations:'$y[0]=3+8=11$; $y[1]=4+6=10$',answer:'[11, 10]',methodIds:['DIRECT']}]}
// The graph is an independent supporting-math reference with a protected label.
const graph={id:'graphCard',title:'Supporting plot and table',w:390,elements:[{id:'axisPlot',type:'graph',name:'Linear slope example',curves:['x'],annotation:'Protected axis reference',xLabel:'input',yLabel:'output',ratio:2,labelPoints:8,w:350,h:195},
 {id:'checkTable',type:'table',headers:['Index','Output'],rows:[['0','11'],['1','10']],widths:[45,55]}]}
const complete=structuredClone(groups)
complete.find(g=>g.id==='direct').boxes=[card,example]
complete.find(g=>g.id==='math').boxes=[helper,graph]
complete.find(g=>g.id==='linear').boxes=[{id:'linearCard',title:'Linear convolution',methodIds:['LINEAR'],elements:[{id:'linearSteps',type:'procedure',steps:['Zero extend both sequences.','Shift, multiply and sum.','Check the output length L plus M minus 1.'],methodIds:['LINEAR']}]}]
const source=(g)=>({schemaVersion:'2.1',document,groups:g})

;(async()=>{
 const host=await serveApp(),browser=await require(resolve('playwright')).chromium.launch({channel:'chrome'})
 const p=await browser.newPage({viewport:{width:1600,height:1000},acceptDownloads:true}),errors=[],checks=[]
 const out=process.env.OUTDIR||require('node:os').tmpdir()
 p.setDefaultTimeout(10000)
 let expectReplace=false,expectDraft=false
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{if(expectReplace&&d.type()==='confirm'&&d.message()==='Replace the current sheet and all its content?'){expectReplace=false;await d.accept();return}if(expectDraft&&d.type()==='confirm'&&/issues.*content may be clipped/.test(d.message())&&d.message().includes('Save as PDF at 100%')){expectDraft=false;await d.accept();return}console.error('Dialog:',d.message());errors.push(d.message());await d.dismiss()})
 const cmd=(scope,name)=>p.locator(scope+' [data-cmd="'+name+'"]'),modal=p.locator('dialog').first()
 const field=k=>modal.locator('[data-key="'+k+'"]'),state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('sheet-v1')))
 const boxes=d=>d.pages.flatMap(p=>p.boxes),box=(d,id)=>boxes(d).find(b=>b.id===id),el=(d,id)=>boxes(d).flatMap(b=>b.elements).find(e=>e.id===id)
 const owner=(d,id)=>d.pages.find(p=>p.boxes.some(b=>b.id===id))
 const semantic=d=>JSON.stringify(boxes(d).map(b=>[b.id,b.groupId,b.title,b.methodIds,b.helperRefs,b.elements.map(e=>[e.id,e.data,e.methodIds,e.helperRefs])]).sort((a,b)=>a[0].localeCompare(b[0])))
 const menu=name=>p.locator('header summary').filter({hasText:new RegExp('^'+name+'$')}).first().click()
 const close=async()=>{await p.keyboard.press('Escape');await modal.waitFor({state:'hidden'})}
 const select=async id=>{await cmd('#outline',id?'select:'+id:'Select document').click()}
 const task=async(name,id)=>{await select(id);await cmd('header','Generate AI Prompt').click();await p.selectOption('#aiTask',name)}
 const previewSchema=async()=>{await cmd('dialog','Preview Schema').click();const value=JSON.parse(await p.locator('dialog[open]').last().locator('textarea').inputValue());await p.keyboard.press('Escape');return value}
 const download=async name=>{const [d]=await Promise.all([p.waitForEvent('download'),cmd('dialog',name).click()]);return JSON.parse(fs.readFileSync(await d.path(),'utf8'))}
 const preview=async(file,origin='normal')=>{await cmd(origin==='generated'?'dialog':'header',origin==='generated'?'Import Generated File':'Import Content').click();await p.fill('#raw',JSON.stringify(file));await cmd('dialog','Preview import').click()}
 const commit=async name=>{if(await p.locator('#report').count()&&!await cmd('dialog',name).count())throw Error(await p.locator('#report').innerText());await cmd('dialog',name).click();try{await modal.waitFor({state:'hidden'})}catch(e){console.error(await modal.innerText());throw e}}
 const issue=async(name,id,dest,operations)=>{
  await task(name,id);if(dest)await p.selectOption('#aiDestination',dest)
  const schema=await previewSchema(),file={...schema.envelope,operations};await preview(file,'generated');return file
 }
 const printPDF=async name=>{
  const bytes=await p.pdf({preferCSSPageSize:true,printBackground:true}),pdfjs=await import(pathToFileURL(resolve('pdfjs-dist/legacy/build/pdf.mjs')).href)
  fs.writeFileSync(path.join(out,name+'.pdf'),bytes)
  const pdf=await pdfjs.getDocument({data:new Uint8Array(bytes),disableFontFace:true}).promise,result=[]
  for(let i=1;i<=pdf.numPages;i++){const pg=await pdf.getPage(i),items=(await pg.getTextContent()).items;assert.deepEqual(pg.view,[0,0,612,792]);result.push({text:items.map(x=>x.str).join(' '),labelPoints:items.filter(x=>x.str.includes('Protected axis reference')).map(x=>Math.hypot(x.transform[2],x.transform[3]))})}
  await pdf.destroy();return result
 }
 const auto=async(name)=>{
  await select(null);const before=await state(),t=Date.now()
  await p.locator('[data-cmd="'+name+'"]:visible').first().click();if(name==='Auto-Fill')await cmd('dialog','Preview fill').click()
  await p.locator('dialog [data-cmd="Apply layout"], dialog #working.cramNote').first().waitFor({timeout:60000});assert.deepEqual(await state(),before)
  if(await cmd('dialog','Apply layout').count())await commit('Apply layout')
  else{assert.match(await p.locator('#working').innerText(),/No changes to apply/);await close()}
  const after=await state();assert.equal(semantic(after),semantic(before));return {mode:name,ms:Date.now()-t,pages:after.pages.length}
 }
 try{
  await p.goto(host.url,{waitUntil:'load'});await p.locator('#pages .page').waitFor()
  await task('outline',null);let prompt=await p.inputValue('#prompt')
  assert.match(prompt,/source-audited V0 academic outline/);assert.match(prompt,/do not displace in-scope untested/)
  assert.match(prompt,/Planned groups may be empty/);assert.match(prompt,/schema 2.1/)
  await preview(source(groups),'generated');await commit('Apply import')
  let d=await state();assert.equal(d.groups.length,6);assert.equal(boxes(d).length,0);assert.equal(d.pages.length,2)
  await issue('populate','direct',d.pages[0].id,[{operation:'addBranchTopic',groupId:'direct',pageId:d.pages[0].id,topic:{id:'v0Card',title:'Direct variation',methodIds:['DIRECT'],elements:[{id:'v0Steps',type:'procedure',steps:basic,methodIds:['DIRECT']}]}}])
  await commit('Apply AI update');assert.equal(box(await state(),'v0Card').groupId,'direct')
  checks.push('V0 generated prompt, coordinate-free mixed-depth empty plan, actual authorized population')
  await task('full',null);prompt=await p.inputValue('#prompt')
  assert.match(prompt,/Current logical outline/);assert.match(prompt,/v0Card/);assert.match(prompt,/complete editable initial exam reference/)
  await preview(source(complete),'generated');expectReplace=true;await commit('Apply import');assert(!expectReplace);d=await state()
  assert.equal(boxes(d).length,5);assert.deepEqual(box(d,'methodCard').methodIds,['DIRECT','DFT']);assert(!box(d,'v0Card'))
  await select('directSteps');await cmd('header','Generate AI Prompt').click();await p.selectOption('#aiTask','reference')
  await field('medium').selectOption('AI answer');await p.fill('#reference',approved.join('\n'))
  prompt=await p.inputValue('#prompt');assert.match(prompt,/Keep exact wording/);assert.match(prompt,/wrap n minus k/)
  const schema=await previewSchema();assert.deepEqual(schema.envelope.targetIds,['directSteps']);assert(schema.operations.updateElement)
  const ctx=await download('AI context');assert(ctx.helperLocations.some(r=>r.targetId==='wrap'&&r.location.path.at(-1).id==='wrap'))
  assert(ctx.academicLocations.DIRECT.some(r=>r.id==='directSteps'))
  const denied={...schema.envelope,operations:[{operation:'updateElement',elementId:'linearSteps',changes:{steps:approved}}]}
  const before=await state();await preview(denied,'generated');assert.match(await p.locator('#report').innerText(),/authorized|scope/i);assert.deepEqual(await state(),before);await close()
  // The narrow element cannot expand past its existing neighbors. Escalate
  // explicitly to its owning box, not the entire academic branch/document.
  await issue('edit','directSteps',null,[{operation:'updateElement',elementId:'directSteps',changes:{steps:approved}}])
  assert.match(await p.locator('#report').innerText(),/Cannot fit this update safely/);assert.deepEqual(await state(),before);await close()
  await task('reference','methodCard');await field('method').selectOption('Edit in place')
  await field('medium').selectOption('AI answer');await p.fill('#reference',approved.join('\n'))
  const repairedSchema=await previewSchema()
  const repair={...repairedSchema.envelope,operations:[{operation:'updateElement',elementId:'directSteps',changes:{steps:approved}}]}
  await preview(repair,'generated')
  await commit('Apply AI update');d=await state()
  assert.deepEqual(el(d,'directSteps').data.steps,approved);assert.deepEqual(el(d,'directSteps').methodIds,['DIRECT'])
  assert.deepEqual(box(d,'linearCard'),box(before,'linearCard'));assert.deepEqual(box(d,'graphCard'),box(before,'graphCard'))
  await preview(repair);assert.match(await p.locator('#report').innerText(),/out of date|stale/i);await close()
  await p.keyboard.press('Control+z');assert.deepEqual(await state(),before)
  await p.keyboard.press('Control+Shift+z');assert.deepEqual((await state()),d)
  checks.push('Full draft, reference fidelity prompt, scoped metadata/helper location, denial, exact repair, stale replay, undo/redo')
  await issue('merge','workedCard','methodCard',[{operation:'mergeTopic',topicId:'workedCard',destinationId:'methodCard'}]);await commit('Apply AI update')
  d=await state();assert(!box(d,'workedCard'));assert(el(d,'worked'));assert.deepEqual(box(d,'methodCard').methodIds,['DIRECT','DFT'])
  await select('direct');await cmd('#editor','Branch settings').click();await field('title').fill('Direct and DFT practice');await commit('Apply branch settings')
  await select('direct');await cmd('#editor','Move branch').click();await field('parentId').selectOption('discrete');await commit('Apply branch move')
  d=await state();assert.equal(d.groups.find(g=>g.id==='direct').parentId,'discrete');assert.equal(box(d,'methodCard').groupId,'direct')
  const initial=await printPDF('exam-workflow-before-reflow'),ops=[]
  for(const name of ['Auto-Pack','Auto-Cram','Auto-Fill'])ops.push(await auto(name))
  d=await state();assert.equal(el(d,'axisPlot').data.labelPoints,8);assert.deepEqual(el(d,'directSteps').data.steps,approved);assert.deepEqual(el(d,'checkTable').data.widths,[45,55]);assert(el(d,'worked'))
  // Guarantee content on both sides through an actual authorized page move.
  const other=d.pages.find(p=>p.id!==owner(d,'graphCard').id)
  assert(other,'Two-side allocation not preserved')
  await issue('move','graphCard',other.id,[{operation:'moveTopic',topicId:'graphCard',pageId:other.id}]);await commit('Apply AI update')
  d=await state();assert.equal(owner(d,'graphCard').id,other.id);assert.equal(box(d,'graphCard').groupId,'math')
  checks.push('Rename, reparent, merge, measured Pack/Cram/Fill, cross-page move preserve semantic identities and graph labels')
  await task('audit',null);assert(await cmd('dialog','Import Generated File').isHidden());const audit=await download('AI context')
  assert(audit.academicLocations.DIRECT.length>=2);assert(audit.academicLocations.DFT.length>=2);assert(audit.helperLocations.some(r=>r.targetId==='wrap'&&r.location.pages.length))
  assert.match(await p.inputValue('#prompt'),/does not certify accuracy, coverage or mastery/);await close()
  await menu('Export');await cmd('header','Export Content').click();await field('embed').check();const backup=await download('Download export')
  await modal.waitFor({state:'hidden'});const saved=await state()
  await menu('Project');await cmd('header','New').click()
  await p.getByLabel('Title',{exact:true}).fill('Restore target');await p.getByLabel('Printable pages',{exact:true}).fill('1');await commit('Create')
  assert.equal(boxes(await state()).length,0);await preview(backup);await commit('Restore editable')
  assert.equal(semantic(await state()),semantic(saved));assert.deepEqual((await state()).groups,saved.groups)
  await p.reload({waitUntil:'load'});await p.locator('#pages .box').first().waitFor();assert.equal(semantic(await state()),semantic(saved))
  checks.push('Read-only audit context with shared helper and multi-location methods, editable export restore and reload')
  await p.evaluate(()=>{window.print=()=>document.body.dataset.examPrinted='yes'})
  await menu('Export');await cmd('header','Exam-ready PDF').click();await field('count').fill('1');await cmd('dialog','Check exam layout').click()
  assert.match(await p.locator('#examCheck').innerText(),/blocked/i);assert(await cmd('dialog','Print checked PDF').isDisabled())
  await field('countMode').selectOption('maximum');await field('count').fill('2');await cmd('dialog','Check exam layout').click()
  assert.match(await p.locator('#examCheck').innerText(),/preflight passed/i)
  await field('countMode').selectOption('exact');await field('width').fill('8');await cmd('dialog','Check exam layout').click();assert.match(await p.locator('#examCheck').innerText(),/blocked/i)
  await field('width').fill('8.5');await cmd('dialog','Check exam layout').click();assert.match(await p.locator('#examCheck').innerText(),/preflight passed/i)
  await cmd('dialog','Print checked PDF').click();await p.waitForFunction(()=>document.body.dataset.examPrinted==='yes')
  const pdf=await printPDF('exam-workflow-final');assert.equal(pdf.length,2);assert(pdf.every(pg=>pg.text.trim()))
  const combined=pdf.map(pg=>pg.text).join(' ');for(const phrase of ['Recognize the specified circular length N','wrap n minus k modulo N','Verify the N output samples','11','10','Protected axis reference'])assert(combined.includes(phrase),phrase)
  const sizes=pdf.flatMap(pg=>pg.labelPoints);assert(sizes.length&&sizes.every(n=>Math.abs(n-8)<.2));assert(initial.flatMap(pg=>pg.labelPoints).every(n=>Math.abs(n-8)<.2))
  checks.push('Actual 2-page Letter PDF, text and protected 8 pt graph label; invalid count and dimensions blocked, maximum and exact valid')
  await p.screenshot({path:path.join(out,'exam-workflow-final.png')})
  const valid=await state()
  const checkBlocked=async(pattern)=>{
   await menu('Export');await cmd('header','Exam-ready PDF').click();await field('count').fill('2');await cmd('dialog','Check exam layout').click()
   assert.match(await p.locator('#examCheck').innerText(),/blocked/i);assert.match(await p.locator('#examCheck').innerText(),pattern);assert(await cmd('dialog','Print checked PDF').isDisabled());await close()
  }
  await select('axisPlot');const label=p.locator('#editor [data-key="data.labelPoints"]');await label.fill('4');await label.press('Tab')
  assert.equal(el(await state(),'axisPlot').data.labelPoints,4)
  await checkBlocked(/Below minimum font/i)
  await p.evaluate(()=>{delete document.body.dataset.examPrinted});await menu('Export');expectDraft=true;await cmd('header','Export PDF').click()
  await p.waitForFunction(()=>document.body.dataset.examPrinted==='yes');assert(!expectDraft)
  await p.keyboard.press('Control+z');assert.deepEqual(await state(),valid)
  await select('axisPlot');const annotation=p.locator('#editor .writer').filter({has:p.locator('[data-key="data.annotation"]')}).locator('.visual[contenteditable]');await annotation.fill('Unfit plot annotation '.repeat(35));await p.locator('#editor h2').click()
  assert.match(el(await state(),'axisPlot').data.annotation,/Unfit plot/)
  await checkBlocked(/Content overflow/i);await p.keyboard.press('Control+z');assert.deepEqual(await state(),valid)
  checks.push('Actual unreadable graph type and clipped label block checked PDF; explicitly warned draft path remains available')
  assert.deepEqual(errors,[]);console.log(JSON.stringify({status:'pass',checks,operations:ops,pdfPages:pdf.length,graphLabelPoints:sizes},null,2))
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
