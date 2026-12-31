const assert=require('node:assert/strict'),path=require('node:path')
const {serveApp,runtimeAssets}=require('./static-app.cjs')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}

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
  const head=()=>page.locator('#pages .box .head').first()
  await insert('Add topic')
  await head().click()
  const before=await state(),boxBefore=(await doc()).pages[0].boxes[0],r=await head().boundingBox()
  const drag=async()=>{
   await page.mouse.move(r.x+r.width/2,r.y+r.height/2)
   await page.mouse.down()
   await page.mouse.move(r.x+r.width/2+50,r.y+r.height/2+30,{steps:5})
  }
  await drag();await page.locator('.moveGhost').waitFor();assert.deepEqual(await state(),before)
  await page.keyboard.press('Escape');await page.mouse.up();assert.deepEqual(await state(),before)
  assert.equal(await page.locator('.moveGhost').count(),0)
  await drag();await page.mouse.up()
  const moved=await state(),movedBox=(await doc()).pages[0].boxes[0]
  assert.ok(movedBox.x>boxBefore.x+10&&movedBox.y>boxBefore.y+10)
  assert.equal(Number(moved.generation),Number(before.generation)+1)
  await page.keyboard.press('Control+z');assert.equal((await state()).raw,before.raw)
  await page.keyboard.press('Control+Shift+z');assert.equal((await state()).raw,moved.raw)
  checks.push('Real topic drag preview, Escape cancel, atomic release and exact undo/redo')
  await head().click();const priorNudge=await state(),priorBox=(await doc()).pages[0].boxes[0]
  await page.keyboard.press('Shift+ArrowRight')
  assert.equal((await doc()).pages[0].boxes[0].x,priorBox.x+10)
  assert.equal(Number((await state()).generation),Number(priorNudge.generation)+1)
  checks.push('Keyboard nudge uses one committed command')
  await insert('add:text')
  const beforeElement=await state(),elementBefore=(await doc()).pages[0].boxes[0].elements[0],er=await page.locator('#pages .el').first().boundingBox()
  await page.mouse.move(er.x+4,er.y+4);await page.mouse.down();await page.mouse.move(er.x+4,er.y+24,{steps:4})
  assert.deepEqual(await state(),beforeElement)
  await page.mouse.up()
  const elementAfter=(await doc()).pages[0].boxes[0].elements[0]
  assert.equal(elementAfter.id,elementBefore.id);assert.ok(elementAfter.y>elementBefore.y)
  assert.deepEqual(elementAfter.data,elementBefore.data);assert.equal(Number((await state()).generation),Number(beforeElement.generation)+1)
  checks.push('Element drag within its parent commits geometry without changing its authored content')
  await insert('Drawing');await cmd('dialog','Ink apply').click()
  const pr=await page.locator('#pages .page').first().boundingBox(),start={x:pr.x+45,y:pr.y+430},end={x:pr.x+290,y:pr.y+460}
  const beforeDrawing=await state()
  await page.mouse.move(start.x,start.y);await page.mouse.down()
  await page.mouse.move(end.x,end.y,{steps:5})
  assert.equal(await page.locator('#pages [data-ink]').count(),1);assert.deepEqual(await state(),beforeDrawing)
  await page.mouse.up();const inked=await state(),drawing=(await doc()).pages[0].ink[0]
  assert.ok(drawing.points[1][0]>drawing.points[0][0]+100);assert.equal(Number(inked.generation),Number(beforeDrawing.generation)+1)
  await page.keyboard.press('Control+z');assert.equal((await state()).raw,beforeDrawing.raw)
  await page.keyboard.press('Control+Shift+z');assert.equal((await state()).raw,inked.raw)
  checks.push('Actual drawing preview and atomic release, exact undo and redo')
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({status:'pass',browser:browser.version(),staged:!!staged,checks},null,2))
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
