const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {serveApp}=require('./static-app.cjs')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}

;(async()=>{
 const channel=process.argv.includes('--edge')?'msedge':'chrome'
 const host=await serveApp(),errors=[],requests=new Set(),moduleResponses=new Set()
 let browser
 try{
   browser=await pw.chromium.launch({channel})
   const page=await browser.newPage({viewport:{width:1600,height:900}})
   page.on('pageerror',e=>errors.push(e.message))
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
   page.on('request',r=>{
     const u=new URL(r.url())
     if(['http:','https:'].includes(u.protocol)){
       if(u.origin!==host.origin||!u.pathname.startsWith('/cheatsheet-tool/'))errors.push('Unexpected URL '+r.url())
       requests.add(u.pathname)
     }
   })
   page.on('response',r=>{
     if(r.status()>=400)errors.push(r.status()+' '+r.url())
     if(new URL(r.url()).pathname.endsWith('.mjs')){
       if(!/^text\/javascript\b/.test(r.headers()['content-type']||''))errors.push('Bad module MIME '+r.url())
       moduleResponses.add(new URL(r.url()).pathname)
     }
   })
   page.on('requestfailed',r=>errors.push('Request failed: '+r.url()))
   page.on('dialog',async d=>{errors.push('Unexpected dialog: '+d.message());await d.dismiss()})
   await page.goto(host.url,{waitUntil:'load'})
   await page.locator('#pages .page').first().waitFor()
   assert.equal(await page.title(),'Cheatsheet Builder')
   assert.equal(await page.locator('#pages .page').count(),1)
   assert.ok(await page.evaluate(()=>typeof doc==='undefined'&&typeof window.doc==='undefined'&&typeof installFixture==='undefined'&&typeof currentProject==='undefined'&&typeof projectSession==='undefined'),'Shipping page has a writable document or test fixture portal')
   await page.locator('header summary').filter({hasText:/^Project$/}).first().click()
   await page.locator('header [data-cmd="New"]').click()
   await page.locator('dialog [data-cmd="Signals"]').click()
   await page.locator('dialog [data-cmd="Apply import"]').click()
   await page.locator('#pages .box').first().waitFor()
   await page.locator('dialog').waitFor({state:'hidden'})
   assert.equal(await page.locator('#pages .box').count(),4)
   const before=await page.locator('#pages').innerText()
   await page.locator('nav [data-cmd="Auto-Pack"]').click()
   await page.getByText('Review layout',{exact:true}).waitFor()
   await page.locator('dialog [data-cmd="Close"]').last().click()
   assert.equal(await page.locator('#pages').innerText(),before)
   // The application still autosaves and restores under the same hosted origin.
   await page.reload({waitUntil:'load'})
   await page.locator('#pages .box').first().waitFor()
   assert.equal(await page.locator('#pages .box').count(),4)
   assert.equal(await page.locator('#pages').innerText(),before)
   // Seed a real historical native project under the original storage key.
   const fixture=fs.readFileSync(path.resolve('examples/final.project.json'),'utf8'),expected=JSON.parse(fixture)
   await page.evaluate(raw=>localStorage.setItem('sheet-v1',raw),fixture)
   await page.reload({waitUntil:'load'})
   await page.locator('#pages .box').first().waitFor()
   assert.equal(await page.locator('#title').inputValue(),expected.title)
   assert.equal(await page.locator('#pages .page').count(),expected.pages.length)
   assert.equal(await page.locator('#pages .box').count(),expected.pages.flatMap(p=>p.boxes).length)
   // Missing saved project uses a default; corrupt data is not overwritten.
   await page.evaluate(()=>{localStorage.removeItem('sheet-v1');localStorage.setItem('defaultLayout',JSON.stringify({layout:{columns:3},style:{body:7},mode:'Balanced'}))})
   await page.reload({waitUntil:'load'})
      // Inspect the real saved copy through the public Save action.
   await page.evaluate(()=>{window.showSaveFilePicker=undefined})
   const downloadWait=page.waitForEvent('download')
   await page.locator('header summary').filter({hasText:/^Project$/}).first().click()
   await page.locator('header [data-cmd="Save"]').click()
   const savedCopy=JSON.parse(fs.readFileSync(await (await downloadWait).path(),'utf8'))
   assert.equal(savedCopy.layout.columns,3);assert.equal(savedCopy.style.body,7)
   assert.equal(await page.evaluate(()=>localStorage.getItem('sheet-v1')),null)
   await page.evaluate(()=>localStorage.setItem('sheet-v1','null'))
   await page.reload({waitUntil:'load'})
   assert.equal(await page.locator('#title').inputValue(),'Untitled cheatsheet')
   assert.equal(await page.locator('#status').innerText(),'Recovery unavailable')
   assert.equal(await page.evaluate(()=>localStorage.getItem('sheet-v1')),'null')
   await page.keyboard.press('Control+z');assert.equal(await page.locator('#title').inputValue(),'Untitled cheatsheet');assert.equal(await page.evaluate(()=>localStorage.getItem('sheet-v1')),'null')
   assert.ok(moduleResponses.has('/cheatsheet-tool/src/bootstrap.mjs'))
   assert.ok(moduleResponses.has('/cheatsheet-tool/src/domain/geometry/rectangles.mjs'))
   for(const file of ['document/identity','document/content','document/defaults','document/queries','document/validation','document/commands'])assert.ok(moduleResponses.has('/cheatsheet-tool/src/domain/'+file+'.mjs'),file+' is integrated')
   for(const file of ['application/session/document-store','application/session/open-session','infrastructure/storage/browser-project','presentation/document/document-view','domain/document/presets'])assert.ok(moduleResponses.has('/cheatsheet-tool/src/'+file+'.mjs'),file+' is integrated')
   for(const file of ['layout/policy','layout/space','layout/contract','layout/context','layout/engine','layout/pack','layout/cram','layout/fill','layout/fit','layout/type-plan','layout/repair','layout/frame-sizing','typography/points'])assert.ok(moduleResponses.has('/cheatsheet-tool/src/domain/'+file+'.mjs'),file+' is integrated')
   assert.ok(moduleResponses.has('/cheatsheet-tool/src/infrastructure/measurement/browser.mjs'))
   for(const file of ['domain/document/revision','domain/document/editable-codec','domain/document/scoped-policy','application/session/scoped-tickets'])assert.ok(moduleResponses.has('/cheatsheet-tool/src/'+file+'.mjs'),file+' is integrated')
   for(const file of ['domain/document/revision-commands','domain/document/scoped-commands','application/layout/candidate-operations','application/exchange/exchange-operations'])assert.ok(moduleResponses.has('/cheatsheet-tool/src/'+file+'.mjs'),file+' is integrated')
   for(const file of ['application/session/project-files','application/session/preset-operations'])assert.ok(moduleResponses.has('/cheatsheet-tool/src/'+file+'.mjs'),file+' is integrated')
   for(const file of ['domain/document/import-commands','domain/layout/import-placement','application/exchange/import-operations'])assert.ok(moduleResponses.has('/cheatsheet-tool/src/'+file+'.mjs'),file+' is integrated')
   for(const file of ['domain/document/graph','domain/document/import-preview','domain/layout/warnings','infrastructure/rendering/browser','application/layout/overflow-operations'])assert.ok(moduleResponses.has('/cheatsheet-tool/src/'+file+'.mjs'),file+' is integrated')
   assert.deepEqual(errors,[])
   for(const file of ['AGENTS.md','package.json','tests/fixtures/legacy-rectangles.cjs','tools/architecture/check.mjs','tests/browser/fixture.js','__fixture.html','__fixture.js','__fixture-native.mjs','layout-core.js','auto-pack.js','auto-cram.js','auto-fill.js','auto-fit.js']){
     const r=await fetch(host.origin+'/cheatsheet-tool/'+file)
     assert.equal(r.status,404,'Non-runtime asset must not be served: '+file)
   }
   console.log(JSON.stringify({channel,browser:browser.version(),requestPaths:requests.size,modules:[...moduleResponses],status:'pass',checks:['UI import','Auto-Pack cancellation','same-origin autosave/reload','legacy storage recovery','clean asset manifest','MIME and no external requests']},null,2))
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
