const assert=require('node:assert/strict'),path=require('node:path')
const {serveApp,runtimeAssets}=require('./static-app.cjs')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}

// Public shipping entry. Only the persisted native project is used to inspect
// commits, while real UI controls and browser rendering drive the operations.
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
  const format=async()=>{await page.locator('nav [popovertarget="formatPanel"]').click()}
  const changed=async before=>assert.equal(Number((await state()).generation),Number(before.generation)+1)
  const head=()=>page.locator('#pages .box .head').first()
  const element=async(type)=>(await doc()).pages[0].boxes[0].elements.find(e=>e.data.type===type)
  await insert('Add topic');await insert('add:table')
  assert.match(await page.locator('#matrixEditor').innerText(),/rows × 2 columns/)
  assert.equal(await page.getByRole('button',{name:'Remove column 1',exact:true}).innerText(),'− Col 1')
  const beforeColumn=await state()
  await page.getByRole('button',{name:'+ Column',exact:true}).click();await changed(beforeColumn)
  assert.equal((await element('table')).data.headers.length,3)
  const beforeCell=await state()
  await page.getByLabel('Row 1 column 3',{exact:true}).fill('Smoke cell')
  assert.deepEqual(await state(),beforeCell)
  await page.getByLabel('Row 1 column 3',{exact:true}).press('Tab')
  assert.equal((await element('table')).data.rows[0][2],'Smoke cell');await changed(beforeCell)
  checks.push('Matrix column command and live cell edit commit independently')
  await head().click()
  const beforeInspector=await state()
  const openOverrides=async()=>{await format();await page.locator('#formatPanel summary').filter({hasText:'Formatting overrides'}).click()}
  const padding=()=>page.locator('#formatPanel [data-key="style.padding"]')
  await openOverrides();await padding().fill('9');await cmd('#formatPanel','Apply selection').waitFor()
  assert.equal(await cmd('#formatPanel','Apply selection').isEnabled(),true);assert.deepEqual(await state(),beforeInspector)
  await cmd('#formatPanel','Reset selection').click();assert.deepEqual(await state(),beforeInspector)
  await openOverrides();await padding().fill('7')
  await cmd('#formatPanel','Apply selection').click();await changed(beforeInspector)
  assert.equal((await doc()).pages[0].boxes[0].style.padding,7)
  const applied=await state();await page.keyboard.press('Control+z');assert.equal((await state()).raw,beforeInspector.raw)
  await page.keyboard.press('Control+Shift+z');assert.equal((await state()).raw,applied.raw)
  checks.push('Inspector preview, reset and atomic apply with exact undo/redo')
  await insert('add:formula');await format()
  const beforeFrame=await state(),formulaData=(await element('formula')).data
  await cmd('#formatPanel','Frame').click();await changed(beforeFrame);assert.equal((await element('formula')).frame.side,'all')
  const beforeBox=await state();await format();await cmd('#formatPanel','Box math').click();await changed(beforeBox);assert.equal((await element('formula')).boxed,true);assert.deepEqual((await element('formula')).data,formulaData)
  checks.push('Equation border and boxing commands preserve formula content')
  await page.locator('#target summary').click();await cmd('#target','Select document').click()
  const openSizes=async()=>{await page.locator('#formatTools summary').filter({hasText:/^Format$/}).click();await cmd('#formatTools','Text and formula sizes').click()}
  const beforeType=await state()
  await openSizes();await page.getByLabel('Formulas adjustment',{exact:true}).fill('2')
  await page.waitForFunction(()=>document.querySelector('#sizeMessage')?.textContent?.includes('Preview'))
  assert.deepEqual(await state(),beforeType)
  await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.deepEqual(await state(),beforeType)
  await openSizes();await page.getByLabel('Formulas adjustment',{exact:true}).fill('3')
  await cmd('dialog','Apply sizes').click();assert.equal((await doc()).adjustments.formula,3);await changed(beforeType)
  checks.push('Typography preview and cancellation do not mutate; latest adjustment applies once')
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({status:'pass',browser:browser.version(),staged:!!staged,checks},null,2))
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
