const assert=require('node:assert/strict'),path=require('node:path')
const {loadApp}=require('./tests/browser/static-app.cjs')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}

;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 try{
  const p=await browser.newPage(),errors=[];let prompts=0,cancel=false
  p.on('pageerror',e=>errors.push(e.message))
  p.on('dialog',async d=>{
   if(d.type()==='prompt'&&d.message()==='Preset name'){prompts++;if(cancel)await d.dismiss();else await d.accept('DDD layout')}
   else{errors.push(d.message());await d.dismiss()}
  })
  await loadApp(p)
  const before=await p.evaluate(()=>JSON.stringify(doc))
  await p.evaluate(()=>actions['Layout settings']())
  await p.locator('[data-key=columns]').selectOption('3')
  await p.locator('[data-cmd="Save Layout Preset"]').click()
  await p.locator('[data-key=layoutPreset] option').filter({hasText:'Saved · DDD layout'}).waitFor({state:'attached'})
  assert.equal(prompts,1)
  const stored=await p.evaluate(()=>JSON.parse(localStorage.getItem('layout/DDD layout')))
  assert.equal(stored.layout.columns,3)
  await p.locator('[data-key=columns]').selectOption('2')
  await p.locator('[data-key=layoutPreset]').selectOption({label:'Saved · DDD layout'})
  assert.equal(await p.locator('[data-key=columns]').inputValue(),'3')
  await p.locator('[data-cmd="Set as Default"]').click()
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('defaultLayout'))),stored)
  assert.equal(await p.locator('#layoutStatus').innerText(),'Default saved for new projects.')
  cancel=true
  await p.locator('[data-key=columns]').selectOption('2')
  await p.locator('[data-cmd="Save Layout Preset"]').click()
  assert.equal(prompts,2)
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('layout/DDD layout'))),stored)
  assert.equal(await p.evaluate(()=>JSON.stringify(doc)),before)
  assert.deepEqual(errors,[])
  console.log('Layout preset save, load, default and cancelled save passed without document mutation.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
