const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {serveApp,runtimeAssets}=require('./static-app.cjs')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}

// Public shipping commands only; read autosave and the exported envelope.
;(async()=>{
 const staged=process.env.DDD_RELEASE_DIR,host=staged?await serveApp(staged,{assetManifest:runtimeAssets(process.cwd())}):await serveApp(),errors=[],checks=[],diagnostics=[]
 let browser
 try{
  browser=await pw.chromium.launch({channel:'chrome'})
  const page=await browser.newPage({viewport:{width:1600,height:900},acceptDownloads:true})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
   if(m.type()==='error')errors.push(m.text())
   if(m.type()==='warning'&&m.text().startsWith('Cheatsheet Builder diagnostic'))diagnostics.push(m.args()[1].jsonValue())
  })
  page.on('requestfailed',r=>errors.push('Request failed: '+r.url()))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  page.on('dialog',async d=>{errors.push('Unexpected dialog: '+d.message());await d.dismiss()})
  await page.goto(host.url,{waitUntil:'load'});await page.locator('#pages .page').waitFor()
  const cmd=(scope,name)=>page.locator(scope+' [data-cmd="'+name+'"]')
  const menu=label=>page.locator('header summary').filter({hasText:new RegExp('^'+label+'$')}).first().click()
  const modal=page.locator('dialog'),closed=()=>modal.waitFor({state:'hidden'})
  const close=async()=>{await page.keyboard.press('Escape');await closed()}
  const state=()=>page.evaluate(()=>({raw:localStorage.getItem('sheet-v1'),generation:sessionStorage.getItem('sheet-ai-generation-v1')}))
  const doc=async()=>JSON.parse((await state()).raw)
  const changed=async before=>assert.equal(Number((await state()).generation),Number(before.generation)+1)
  const create=async(title,pages)=>{
   await menu('Project');await cmd('header','New').click()
   await page.getByLabel('Title',{exact:true}).fill(title)
   await page.getByLabel('Printable pages',{exact:true}).fill(String(pages))
   const before=await state()
   await cmd('dialog','Create').click();await closed()
   assert.equal((await doc()).title,title);assert.equal((await doc()).pages.length,pages)
   await changed(before)
  }
  const review=async(file,open=true)=>{
   if(open)await cmd('header','Import Content').click()
   await page.locator('#raw').fill(JSON.stringify(file));await cmd('dialog','Preview import').click()
  }
  await create('Exchange smoke',2)
  checks.push('New project creates the exact requested page count in one transaction')
  await page.locator('#insertMenu summary').click();await cmd('#insertMenu','Add topic').click()
  await page.locator('#insertMenu summary').click();await cmd('#insertMenu','add:text').click()
  const original=await doc(),topic=original.pages[0].boxes[0],element=topic.elements[0]
  await menu('Export');await cmd('header','Export Content').click()
  await page.getByLabel('Embed image data',{exact:true}).check()
  const download=page.waitForEvent('download');await cmd('dialog','Download export').click()
  const file=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'))
  await closed()
  const revision={schemaVersion:'1.0',fileType:'revision',documentId:file.documentId,baseRevision:file.baseRevision,operations:[
   {operation:'updateElement',elementId:element.id,changes:{text:'Revised text'}},
   {operation:'removeElement',elementId:element.id}
  ]}
  const before=await state()
  await review(revision);assert.equal(await page.locator('.revisionRow input:checked').count(),1)
  await page.selectOption('[data-key=afterRevision]','Preserve existing layout')
  await cmd('dialog','Show revision').click();assert(await page.locator('#revisionPreview .mini').count())
  assert.deepEqual(await state(),before);await close();assert.deepEqual(await state(),before)
  await review(revision);await page.selectOption('[data-key=afterRevision]','Preserve existing layout')
  await cmd('dialog','Commit revision').click();await closed()
  assert.equal((await doc()).pages[0].boxes[0].elements[0].data.text,'Revised text');await changed(before)
  await review(revision);assert.match(await page.locator('#report').innerText(),/out of date/);await close()
  checks.push('Selected revision preview/cancel/apply and rejection of a stale revision')
  await create('Blank restore target',1)
  const empty=await state()
  await review(file);await cmd('dialog','Restore editable').waitFor();await close();assert.deepEqual(await state(),empty)
  await review(file);await cmd('dialog','Restore editable').click();await closed()
  assert.equal((await doc()).documentId,original.documentId);assert.equal((await doc()).title,original.title)
  assert.equal((await doc()).pages[0].boxes[0].elements[0].data.text,element.data.text);await changed(empty)
  checks.push('Editable export restoration is an atomic source-bound document replacement')
  await page.locator('#pages .el').first().click()
  await cmd('header','Generate AI Prompt').click();await page.selectOption('#aiTask','edit')
  const prompt=await page.locator('#prompt').inputValue()
  const match=prompt.match(/populate operations: (\{[^\n]+\})/)
  assert(match,'Generated scoped envelope unavailable')
  const scoped=JSON.parse(match[1]);scoped.operations=[{operation:'updateElement',elementId:element.id,changes:{text:'AI revised'}}]
  await cmd('dialog','Import Generated File').click()
  const beforeAI=await state();await review(scoped,false)
  await cmd('dialog','Apply AI update').waitFor();assert.deepEqual(await state(),beforeAI)
  await cmd('dialog','Apply AI update').click();await closed();await changed(beforeAI)
  assert.equal((await doc()).pages[0].boxes[0].elements[0].data.text,'AI revised')
  await review(scoped);assert.match(await page.locator('#report').innerText(),/out of date/);await close()
  checks.push('Real generated scoped request authorizes one exact atomic response and rejects replay')
  const beforeMalformed=await state()
  await cmd('header','Import Content').click()
  await page.locator('#raw').fill('{"private":"EXCHANGE_SMOKE_PRIVATE_PAYLOAD"')
  await cmd('dialog','Preview import').click()
  assert.match(await page.locator('#report').innerText(),/source retained above/)
  assert.deepEqual(await state(),beforeMalformed);await close()
  const logs=await Promise.all(diagnostics)
  assert(logs.some(record=>record.code==='STALE_REQUEST'&&record.operation==='revision.verify'))
  assert(logs.some(record=>record.code==='INVALID_SCHEMA'&&record.operation==='import.preview'))
  assert(logs.every(record=>Object.keys(record).every(key=>['code','category','severity','operation','constraint'].includes(key))))
  assert(!JSON.stringify(logs).includes('EXCHANGE_SMOKE_PRIVATE_PAYLOAD'))
  checks.push('Rejected exchange commands emit safe structured diagnostics without exposing response content')
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({status:'pass',browser:browser.version(),staged:!!staged,checks},null,2))
 }finally{await browser?.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
