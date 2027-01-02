const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const {serveApp}=require('./static-app.cjs')
const mods=path.resolve(process.execPath,'../../../node/node_modules')
function resolve(name){try{return require.resolve(name)}catch{return require.resolve(path.join(mods,name))}}

// Fixed, synthetic inventory of explicitly distinct calculation practice cards.
// The answers are independently computed from finite convolution, not generated
// by the app. No real course material, exam coverage or student result is assumed.
function practice(i,circular){
 const id='case'+i,a=i%5+1,b=(i%4)+1,c=i%3+1,d=i%7+1
 const values=circular?[a*c+b*d,a*d+b*c]:[a*c,a*d+b*c,b*d]
 return {id,title:(circular?'Circular':'Linear')+' case '+i,methodIds:['CASE-'+i],...(circular?{helperRefs:[{targetId:'sharedModulo'}]}:{}),elements:[
  {id:id+'steps',type:'procedure',methodIds:['CASE-'+i],steps:[circular?'Use N=2 and wrap the indices.':'Zero extend to L+M-1=3.','Multiply matching sample pairs.','Sum each index and check length.']},
  {id:id+'given',type:'text',text:'Given x=['+a+', '+b+'], h=['+c+', '+d+']. Output: ['+values.join(', ')+'].'},
  {id:id+'math',type:'formula',latex:circular?'Y[k]=X[k]H[k]':String.raw`y[n]=\sum_k x[k]h[n-k]`},
  {id:id+'worked',type:'text',text:circular?`Check y[0] = ${a}*${c} + ${b}*${d} = ${values[0]}; y[1] = ${a}*${d} + ${b}*${c} = ${values[1]}. Wrap the second index for each product. The sum of the output equals the product of the two input sums.`:`Check y[0] = ${a}*${c} = ${values[0]}; y[1] = ${a}*${d} + ${b}*${c} = ${values[1]}; y[2] = ${b}*${d} = ${values[2]}. Ignore products where either index is outside the original sequence. The sum of the output equals the product of the two input sums.`},
  {id:id+'verify',type:'text',text:`Independent checksum: (${a}+${b})(${c}+${d}) = ${(a+b)*(c+d)}. Compare with the sum of the calculated output, ${values.reduce((sum,value)=>sum+value,0)}. Start each exam problem by marking the support and the index convention. ${circular?'If the problem asks for linear convolution instead, retain all three coefficients rather than folding the last coefficient into the first.':'If the problem asks for length-two circular convolution instead, fold the last coefficient into the first and retain two coefficients.'} If the length or checksum does not agree, recheck individual products before proceeding.`}
 ]}
}
const groups=[{id:'conv',title:'Convolution',boxes:[]},{id:'sequences',title:'Discrete time',parentId:'conv',boxes:[]},{id:'linearType',title:'Linear convolution',parentId:'sequences',boxes:[]},{id:'circularType',title:'Circular convolution',parentId:'sequences',boxes:[]},{id:'support',title:'Supporting math',boxes:[{id:'sharedModulo',title:'Modulo reference',elements:[{id:'moduloText',type:'text',text:'Use the representative in 0 through N-1 for each circular index.'}]}]}]
for(let i=1;i<=24;i++)groups.push({id:'variation'+i,title:'Practice variation '+i,parentId:i<=12?'linearType':'circularType',order:i,boxes:[practice(i,i>12)]})
groups.push({id:'planned25',title:'Planned additional circular case',parentId:'circularType',order:25,boxes:[]})
const source={schemaVersion:'2.1',document:{title:'Dense synthetic practice inventory',requestedPages:2,width:8.5,height:11,margins:[.1,.1,.1,.1],style:{body:6,formula:6,minimum:5},layout:{behavior:'Flexible',columns:0,span:true,order:'Auto'},importMode:'new'},groups}
;(async()=>{
 const host=await serveApp(),browser=await require(resolve('playwright')).chromium.launch({channel:'chrome'})
 const p=await browser.newPage({viewport:{width:1600,height:1000},acceptDownloads:true}),errors=[],ops=[]
 p.setDefaultTimeout(15000)
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 const out=process.env.OUTDIR||require('node:os').tmpdir(),cmd=(scope,name)=>p.locator(scope+' [data-cmd="'+name+'"]'),modal=p.locator('dialog').first(),field=k=>modal.locator('[data-key="'+k+'"]')
 const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('sheet-v1'))),boxes=d=>d.pages.flatMap(p=>p.boxes),box=(d,id)=>boxes(d).find(b=>b.id===id)
 const signature=d=>JSON.stringify(boxes(d).map(b=>[b.id,b.groupId,b.title,b.methodIds,b.helperRefs,b.elements.map(e=>[e.id,e.data,e.methodIds,e.helperRefs])]).sort((a,b)=>a[0].localeCompare(b[0])))
 const close=async()=>{await p.keyboard.press('Escape');await modal.waitFor({state:'hidden'})}
 const select=id=>cmd('#outline',id?'select:'+id:'Select document').click()
 const task=async(name,id)=>{await select(id);await cmd('header','Generate AI Prompt').click();await p.selectOption('#aiTask',name)}
 const menu=name=>p.locator('header summary').filter({hasText:new RegExp('^'+name+'$')}).first().click()
 const schema=async()=>{await cmd('dialog','Preview Schema').click();const s=JSON.parse(await p.locator('dialog[open]').last().locator('textarea').inputValue());await p.keyboard.press('Escape');return s}
 const importGenerated=async(file,button)=>{await cmd('dialog','Import Generated File').click();await p.fill('#raw',JSON.stringify(file));await cmd('dialog','Preview import').click();if(!await cmd('dialog',button).count())throw Error(await p.locator('#report').innerText());await cmd('dialog',button).click();await modal.waitFor({state:'hidden'})}
 const auto=async(name)=>{
  await select(null);const before=await state(),t=Date.now()
  await p.locator('[data-cmd="'+name+'"]:visible').first().click();if(name==='Auto-Fill')await cmd('dialog','Preview fill').click()
  await p.locator('dialog [data-cmd="Apply layout"], dialog #working.cramNote').first().waitFor({timeout:60000});assert.deepEqual(await state(),before)
  const changed=!!await cmd('dialog','Apply layout').count()
  if(changed){await cmd('dialog','Apply layout').click();await modal.waitFor({state:'hidden'})}else{assert.match(await p.locator('#working').innerText(),/No changes to apply/);await close()}
  const after=await state();assert.equal(signature(after),signature(before));ops.push({name,ms:Date.now()-t,changed,pages:after.pages.length})
 }
 try{
  await p.goto(host.url,{waitUntil:'load'});await p.locator('#pages .page').waitFor()
  await task('full',null);assert.match(await p.inputValue('#prompt'),/Honor the source-audited method inventory/)
  await importGenerated(source,'Apply import')
  const initial=await state();assert.equal(boxes(initial).length,25)
  await p.pdf({path:path.join(out,'dense-practice-before.pdf'),preferCSSPageSize:true,printBackground:true})
  // Add an approved missing variation to the existing plan, not another tree.
  await task('populate','planned25')
  const dest=initial.pages.slice().sort((a,b)=>a.boxes.reduce((s,r)=>s+r.w*r.h,0)-b.boxes.reduce((s,r)=>s+r.w*r.h,0))[0]
  await p.selectOption('#aiDestination',dest.id)
  const populate=await schema(),newCard=practice(25,true)
  await importGenerated({...populate.envelope,operations:[{operation:'addBranchTopic',groupId:'planned25',pageId:dest.id,topic:newCard}]},'Apply AI update')
  const populated=await state();assert.equal(boxes(populated).length,26);assert.equal(box(populated,'case25').groupId,'planned25')
  for(const b of boxes(initial))assert.deepEqual(box(populated,b.id),b)
  // Simulated practice identifies a missing negative-index step in one card.
  const approved=['Use N=2 and wrap negative indices modulo two.','Multiply matching sample pairs.','Sum each index and check length.']
  await task('reference','case13');await field('method').selectOption('Edit in place');await field('medium').selectOption('AI answer');await p.fill('#reference',approved.join('\n'))
  const repair=await schema();await importGenerated({...repair.envelope,operations:[{operation:'updateElement',elementId:'case13steps',changes:{steps:approved}}]},'Apply AI update')
  const corrected=await state();assert.deepEqual(box(corrected,'case13').elements[0].data.steps,approved)
  for(const b of boxes(populated).filter(b=>b.id!=='case13'))assert.deepEqual(box(corrected,b.id),b)
  await auto('Auto-Pack');if((await state()).pages.length>2)await auto('Auto-Cram');await auto('Auto-Fill')
  const final=await state();assert.equal(final.pages.length,2);assert.equal(boxes(final).length,26);assert(final.pages.every(p=>p.boxes.filter(b=>b.id.startsWith('case')).length>=5),'Expected substantial practice content on each allocated side')
  assert.deepEqual(box(final,'case13').elements[0].methodIds,['CASE-13'])
  await task('audit',null);assert(await cmd('dialog','Import Generated File').isHidden())
  const [download]=await Promise.all([p.waitForEvent('download'),cmd('dialog','AI context').click()]);const audit=JSON.parse(fs.readFileSync(await download.path(),'utf8'))
  for(let i=1;i<=25;i++)assert(audit.academicLocations['CASE-'+i].some(r=>r.id==='case'+i))
  assert(audit.helperLocations.some(r=>r.targetId==='sharedModulo'&&r.location.pages.length));await close()
  await p.evaluate(()=>{window.print=()=>document.body.dataset.printed='yes'})
  await menu('Export');await cmd('header','Exam-ready PDF').click();await field('count').fill('2');await cmd('dialog','Check exam layout').click()
  assert.match(await p.locator('#examCheck').innerText(),/preflight passed/i);await cmd('dialog','Print checked PDF').click();await p.waitForFunction(()=>document.body.dataset.printed==='yes')
  const output=await p.pdf({path:path.join(out,'dense-practice-final.pdf'),preferCSSPageSize:true,printBackground:true}),pdfjs=await import(pathToFileURL(resolve('pdfjs-dist/legacy/build/pdf.mjs')).href)
  const pdf=await pdfjs.getDocument({data:new Uint8Array(output),disableFontFace:true}).promise;assert.equal(pdf.numPages,2)
  let text='';for(let i=1;i<=2;i++){const pg=await pdf.getPage(i);assert.deepEqual(pg.view,[0,0,612,792]);const side=(await pg.getTextContent()).items.map(t=>t.str).join(' ');assert(side.trim(),'Blank printed side '+i);text+=side+' '}
  assert(text.includes('wrap negative indices modulo two'))
  for(let i=1;i<=25;i++)assert(text.includes((i<=12?'Linear':'Circular')+' case '+i),'Missing case '+i)
  await pdf.destroy();await p.screenshot({path:path.join(out,'dense-practice-final.png')})
  assert.deepEqual(errors,[]);console.log(JSON.stringify({status:'pass',methodIds:25,boxes:26,groups:final.groups.length,operations:ops,manualGeometryInterventions:0,pdfPages:2},null,2))
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
