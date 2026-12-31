const assert=require('node:assert/strict'),path=require('node:path')
const {serveApp,runtimeAssets}=require('./static-app.cjs')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}

// Public shipping entry only. The document is inspected through its persisted
// native file representation, never through a fixture or injected action API.
;(async()=>{
 const staged=process.env.DDD_RELEASE_DIR,host=staged?await serveApp(staged,{assetManifest:runtimeAssets(process.cwd())}):await serveApp(),errors=[],checks=[]
 let browser
 try{
  browser=await pw.chromium.launch({channel:'chrome'});const page=await browser.newPage({viewport:{width:1600,height:900}})
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('requestfailed',r=>errors.push('Request failed: '+r.url()))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  page.on('dialog',async d=>{errors.push('Unexpected dialog: '+d.message());await d.dismiss()})
  await page.goto(host.url,{waitUntil:'load'});await page.locator('#pages .page').waitFor()
  const cmd=(scope,name)=>page.locator(scope+' [data-cmd="'+name+'"]')
  const state=()=>page.evaluate(()=>({raw:localStorage.getItem('sheet-v1'),generation:sessionStorage.getItem('sheet-ai-generation-v1')}))
  const doc=async()=>JSON.parse((await state()).raw)
  const insert=async(name)=>{await page.locator('#insertMenu summary').click();await cmd('#insertMenu',name).click()}
  const edit=async(name)=>{await page.locator('header summary').filter({hasText:/^Edit$/}).first().click();await cmd('header',name).click()}
  const topic=()=>page.locator('#pages .box').first()
  await insert('Add topic');assert.equal((await doc()).pages[0].boxes.length,1)
  const title=page.locator('#editor [data-key="title"]'),beforeTitle=await state()
  await title.fill('Editing smoke topic');assert.deepEqual(await state(),beforeTitle,'Live title persisted before blur')
  await title.press('Tab');assert.equal((await doc()).pages[0].boxes[0].title,'Editing smoke topic')
  assert.equal(Number((await state()).generation),Number(beforeTitle.generation)+1)
  checks.push('Topic insertion and one atomic live title edit')
  await insert('add:text');const beforeText=await state(),text=page.locator('#editor [contenteditable="true"][aria-label="text"]')
  await text.fill('Editing smoke material');assert.deepEqual(await state(),beforeText)
  await text.press('Tab');const textData=(await doc()).pages[0].boxes[0].elements[0].data
  assert.equal(textData.text,'Editing smoke material');checks.push('Content insertion and atomic live content edit')
  // The actual asset file input invokes browser FileReader and image decode.
  await insert('add:image');const beforeImage=await state()
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf1sAAAAASUVORK5CYII=','base64')
  await page.locator('#editor #asset').setInputFiles({name:'pixel.png',mimeType:'image/png',buffer:png})
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('sheet-v1')).pages[0].boxes[0].elements.some(e=>e.data.type==='image'&&e.data.src.startsWith('data:image/png;')))
  const image=(await doc()).pages[0].boxes[0].elements.find(e=>e.data.type==='image')
  assert.deepEqual(image.originalSize,[1,1]);assert.equal(image.data.ratio,1);assert.equal(Number((await state()).generation),Number(beforeImage.generation)+1)
  checks.push('Browser image upload commits decoded dimensions and data')
  await topic().locator('.head').click();const original=await doc(),beforePaste=await state()
  await edit('Duplicate');const duplicated=await doc(),[a,b]=duplicated.pages[0].boxes
  assert.equal(duplicated.pages[0].boxes.length,2);assert.notEqual(a.id,b.id);assert.deepEqual(a.elements.map(e=>e.data),b.elements.map(e=>e.data));assert.equal(new Set([a.id,b.id,...a.elements.map(e=>e.id),...b.elements.map(e=>e.id)]).size,2+a.elements.length+b.elements.length)
  assert.equal(Number((await state()).generation),Number(beforePaste.generation)+1)
  await page.keyboard.press('Control+z');assert.deepEqual(await doc(),original)
  await page.keyboard.press('Control+Shift+z');assert.deepEqual(await doc(),duplicated)
  checks.push('Duplicate renews nested identities, one undo and redo restores exact state')
  await edit('Find and replace');await page.locator('#term').fill('Editing smoke');await page.locator('#replacement').fill('Revised smoke');await cmd('dialog','Replace all').click()
  const replaced=await doc();assert.ok(replaced.pages[0].boxes.every(b=>b.title==='Revised smoke topic'&&b.elements.some(e=>e.data.text==='Revised smoke material')))
  assert.equal(replaced.pages[0].boxes[0].elements.find(e=>e.data.type==='image').data.src,image.data.src)
  checks.push('Bulk replacement affects text but not embedded image payloads')
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({status:'pass',browser:browser.version(),staged:!!staged,checks},null,2))
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
