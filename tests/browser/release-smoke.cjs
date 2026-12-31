const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),url=require('node:url')
const {serveApp,runtimeAssets}=require('./static-app.cjs')
const modules=path.resolve(process.execPath,'../../../node/node_modules')
function resolve(name){try{return require.resolve(name)}catch{return require.resolve(path.join(modules,name))}}

// Exercise the public controls on index.html. No fixture page, action registry,
// document injection or direct calls into the application are used.
;(async()=>{
 const {chromium}=require(resolve('playwright'))
 const pdfjs=await import(url.pathToFileURL(resolve('pdfjs-dist/legacy/build/pdf.mjs')).href)
 const staged=process.env.DDD_RELEASE_DIR
 const host=staged?await serveApp(staged,{assetManifest:runtimeAssets(process.cwd())}):await serveApp(),errors=[],checks=[]
 let browser
 try{
  browser=await chromium.launch({channel:'chrome'})
  const page=await browser.newPage({viewport:{width:1600,height:900},acceptDownloads:true})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('requestfailed',r=>errors.push('Request failed: '+r.url()))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  page.on('request',r=>{const u=new URL(r.url());if(['http:','https:'].includes(u.protocol)&&(u.origin!==host.origin||!u.pathname.startsWith('/cheatsheet-tool/')))errors.push('Unexpected URL '+r.url())})
  // Choose the standard download/file-input adapter, not an injected app API.
  // The native OS file/print dialogs are not automatable in headless Chrome.
  await page.addInitScript(()=>{window.showSaveFilePicker=undefined;window.showOpenFilePicker=undefined})
  let printConfirmation=false
  page.on('dialog',async d=>{
   if(printConfirmation&&d.type()==='confirm'&&d.message().includes('Save as PDF at 100%')){printConfirmation=false;await d.accept()}
   else{errors.push('Unexpected dialog: '+d.message());await d.dismiss()}
  })
  await page.goto(host.url,{waitUntil:'load'})
  await page.locator('#pages .page').waitFor()
  const modal=page.locator('dialog'),command=(scope,name)=>page.locator(scope+' [data-cmd="'+name+'"]')
  const menu=async(label)=>{await page.locator('header summary').filter({hasText:new RegExp('^'+label+'$')}).first().click()}
  const state=()=>page.evaluate(()=>({raw:localStorage.getItem('sheet-v1'),generation:sessionStorage.getItem('sheet-ai-generation-v1')}))
  const image=async()=>JSON.parse((await state()).raw)
  const content=d=>Object.fromEntries(d.pages.flatMap(p=>p.boxes.map(b=>[b.id,{title:b.title,elements:Object.fromEntries(b.elements.map(e=>[e.id,e.data]))}])))
  const save=async()=>{
   await menu('Project')
   const pending=page.waitForEvent('download')
   await command('header','Save').click()
   return JSON.parse(fs.readFileSync(await (await pending).path(),'utf8'))
  }
  const open=async(d)=>{
   await menu('Project')
   const pending=page.waitForEvent('filechooser')
   await command('header','Open').click()
   await (await pending).setFiles({name:'release-smoke.project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))})
   await page.waitForFunction(title=>document.querySelector('#title').value===title,d.title)
   assert.deepEqual(await image(),d)
  }
  const preview=async(name)=>{
   if(name==='Auto-Fit')await page.locator('#autoOptions summary').click()
   await command('nav',name).click()
   if(name==='Auto-Fill')await command('dialog','Preview fill').click()
   await page.getByText('Review layout',{exact:true}).waitFor()
   try{await command('dialog','Apply layout').waitFor({timeout:15000})}catch(error){throw Error(name+' did not offer a proposal: '+await modal.innerText(),{cause:error})}
  }
  await menu('Project');await command('header','New').click()
  await command('dialog','Signals').click();await command('dialog','Apply import').click()
  await modal.waitFor({state:'hidden'})
  await page.locator('#pages .box').first().waitFor()
  const original=await save();assert.deepEqual(original,await image());assert.equal(original.pages.flatMap(p=>p.boxes).length,4)
  checks.push('Shipping sample import and actual Save download agree with autosave')
  // Each operation starts with the same deliberately loose, valid document.
  // Obtain its schema from the app's actual downloaded project.
  const seed=structuredClone(original)
  for(const p of seed.pages){let y=20;for(const b of p.boxes){b.x=20;b.y=y;b.w=Math.max(b.w,390);b.h+=20;y+=b.h+18}}
  for(const name of ['Auto-Pack','Auto-Cram','Auto-Fill','Auto-Fit']){
   const input={...structuredClone(seed),title:'Release smoke '+name}
   if(name==='Auto-Cram'){
    const first=input.pages[0],second={...structuredClone(first),id:'release-smoke-second',title:'Placeholder',boxes:first.boxes.splice(2)};second.boxes.forEach(b=>{b.y-=first.boxes.at(-1).y+first.boxes.at(-1).h+18});input.pages.push(second);input.targetPages=1
   }
   await open(input)
   const before=await state(),beforeText=await page.locator('#pages').innerText()
   await preview(name)
   assert.deepEqual(await state(),before,name+' changed storage before review')
   await modal.getByRole('button',{name:'Cancel',exact:true}).click();await modal.waitFor({state:'hidden'})
   assert.deepEqual(await state(),before,name+' cancel changed committed state/generation')
   assert.equal(await page.locator('#pages').innerText(),beforeText)
   await preview(name);assert.deepEqual(await state(),before)
   await command('dialog','Apply layout').click();await modal.waitFor({state:'hidden'})
   const after=await state(),result=JSON.parse(after.raw)
   assert.notEqual(after.raw,before.raw,name+' did not commit a changed document')
   assert.equal(Number(after.generation),Number(before.generation)+1,name+' must commit exactly once')
   assert.deepEqual(content(result),content(input),name+' changed authored content/IDs')
   assert.equal(result.pages.length,name==="Auto-Cram"?1:input.pages.length)
   await page.keyboard.press('Control+z');assert.deepEqual(await image(),input,name+' undo did not restore source')
   await page.keyboard.press('Control+Shift+z');assert.deepEqual(await image(),result,name+' redo did not restore applied result')
   checks.push(name+' public preview, cancellation, apply, single commit, authored content, undo and redo')
   console.log(checks.at(-1))
  }
  const final=await save();assert.deepEqual(final,await image())
  await open({...structuredClone(seed),title:'Temporary different project'})
  await open(final)
  await page.reload({waitUntil:'load'});await page.locator('#pages .box').first().waitFor()
  assert.deepEqual(await save(),final)
  checks.push('Actual Save/Open file chooser round-trip and same-origin reload')
  await menu('View');await command('header','Preview').click()
  await page.locator('#proofPages .page').first().waitFor()
  assert.equal(await page.locator('#proofPages .page').count(),final.pages.length)
  assert.match(await page.locator('#proofPages').innerText(),/Discrete Fourier transform/)
  await page.locator('dialog #close').click();await modal.waitFor({state:'hidden'})
  // Intercept only the host print dialog (not rendering), then generate and
  // inspect a real PDF from the shipping page using the same print CSS.
  await page.evaluate(()=>{window.print=()=>{window.dispatchEvent(new Event('release-smoke-print'))};window.addEventListener('release-smoke-print',()=>document.body.dataset.releasePrint='called',{once:true})})
  printConfirmation=true
  await menu('Export');await command('header','Export PDF').click()
  await page.waitForFunction(()=>document.body.dataset.releasePrint==='called')
  assert.equal(printConfirmation,false)
  const pdf=await pdfjs.getDocument({data:new Uint8Array(await page.pdf({preferCSSPageSize:true,printBackground:true})),disableFontFace:true}).promise
  try{
   assert.equal(pdf.numPages,final.pages.length)
   let text=''
   for(let i=1;i<=pdf.numPages;i++){
    const sheet=await pdf.getPage(i)
    assert.ok(Math.abs(sheet.view[2]-72*final.width)<1&&Math.abs(sheet.view[3]-72*final.height)<1,'Printed page size mismatch')
    text+=(await sheet.getTextContent()).items.map(t=>t.str).join(' ')
   }
   for(const b of final.pages.flatMap(p=>p.boxes))assert.ok(text.includes(b.title),'Missing printed topic: '+b.title)
  }finally{await pdf.destroy()}
  checks.push('Actual-size preview, Export PDF confirmation and print invocation, real PDF dimensions and topic titles')
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({status:'pass',browser:browser.version(),staged:!!staged,checks},null,2))
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
