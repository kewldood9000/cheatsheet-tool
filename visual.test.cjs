const {loadApp}=require('./tests/browser/static-app.cjs')
// Run from the app root. Never use a personal project for public screenshots.
const fs=require('node:fs'),path=require('node:path'),url=require('node:url')
const crypto=require('node:crypto'),assert=require('node:assert/strict')
let pw
try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
const out=path.resolve(process.env.OUTDIR||require('node:os').tmpdir(),'builder-visual')
const compare=process.env.UI_BASELINE
const canonical=d=>process.platform==='win32'?path.resolve(d).toLowerCase():path.resolve(d)
if(compare)assert.notEqual(canonical(compare),canonical(out),'Keep reference and new captures separate')
const baseline=compare&&JSON.parse(fs.readFileSync(path.join(compare,'inventory.json'),'utf8')).screens
const rounding=[]
fs.mkdirSync(out,{recursive:true})
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome',args:['--disable-gpu','--disable-lcd-text']})
 try{
 const decoder=compare&&await browser.newPage({})
 const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'en-US'})
 const errors=[],screens=[],mismatches=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 p.setDefaultTimeout(5000)
 // Stabilize generated IDs visible in schema previews in this isolated browser.
 await p.addInitScript(()=>{let i=0;Object.defineProperty(crypto,'randomUUID',{value:()=> '10000000-0000-4000-8000-'+String(++i).padStart(12,'0')})})
 await loadApp(p)
 const set=(width,height)=>p.setViewportSize({width,height})
 const close=async()=>{await p.evaluate(()=>{for(const d of all('dialog[open]'))d.close();for(const d of all(':popover-open'))d.hidePopover()});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))}
 const act=name=>p.evaluate(k=>actions[k](),name)
 const select=id=>p.evaluate(id=>choose(find(id)),id)
 const snap=async name=>{
 await p.mouse.move(1,1)
 await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))})
 const metrics=await p.evaluate(()=>{
 const visible=n=>!!n.getClientRects().length&&n.checkVisibility({contentVisibilityAuto:true,opacityProperty:true,visibilityProperty:true})
 const root=$('dialog[open]')||$(':popover-open')||document
 const nodes=all('button,input,select,textarea,summary,[contenteditable=true]',root).filter(visible)
 const label=n=>n.getAttribute('aria-label')||n.labels?.[0]?.firstChild?.textContent||n.title||n.dataset.cmd||n.dataset.key||n.id||(n.tagName==='BUTTON'||n.tagName==='SUMMARY'?n.innerText:'')
 const rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)}
 const shell=root===document?document.documentElement:root
 const clip=nodes.filter(n=>n.matches('button,summary')&&n.scrollWidth>n.clientWidth+2)
 return {viewport:[innerWidth,innerHeight],header:rect($('body>header'))[3],toolbar:rect($('body>nav'))[3],canvas:rect($('main article')).slice(2),
 overflowX:Math.max(0,shell.scrollWidth-shell.clientWidth),scrollY:Math.max(0,shell.scrollHeight-shell.clientHeight),
 clipped:clip.map(label),controls:nodes.map(n=>String(label(n)||'[unlabeled]').trim().replace(/u[\da-f-]{36}/gi,'ID')),
 pages:doc.pages.length,topics:boxes().length,elements:boxes().flatMap(b=>b.elements).length,issues:alerts.length}
 })
 const bytes=await p.screenshot({animations:'disabled',caret:'hide',path:path.join(out,name+'.png')})
 const hash=crypto.createHash('sha256').update(bytes).digest('hex')
 screens.push({name,...metrics,hash})
 if(compare){
 const ref=path.join(compare,name+'.png')
 const expected=baseline[screens.length-1]
 if(!fs.existsSync(ref)||expected?.name!==name){mismatches.push(name);return}
 const {hash:original,...reference}=expected
 const png=fs.readFileSync(ref)
 if(crypto.createHash('sha256').update(png).digest('hex')!==original ||
    JSON.stringify(reference)!==JSON.stringify({name,...metrics}))mismatches.push(name)
 else if(!bytes.equals(png)){
   // Chrome can round isolated anti-aliased edges by a couple of channel levels.
   const diff=await decoder.evaluate(async urls=>{
     const [a,b]=await Promise.all(urls.map(async src=>{
       const img=new Image();img.src=src;await img.decode()
       const c=document.createElement('canvas');c.width=img.width;c.height=img.height
       const ctx=c.getContext('2d');ctx.drawImage(img,0,0)
       return ctx.getImageData(0,0,c.width,c.height)
     }))
     if(a.width!==b.width||a.height!==b.height)return null
     let pixels=0,max=0
     for(let i=0;i<a.data.length;i+=4){
       let d=0
       for(let j=i;j<i+4;j++)d=Math.max(d,Math.abs(a.data[j]-b.data[j]))
       if(d)pixels++
       max=Math.max(max,d)
     }
     return {pixels,max}
   },[png,bytes].map(buf=>'data:image/png;base64,'+buf.toString('base64')))
   if(!diff||diff.max>2||diff.pixels>64||process.env.UI_EXACT==='1')mismatches.push(name)
   else rounding.push({name,...diff})
 }
 }
 }
 await snap('01-empty')
 const load=async data=>p.evaluate(async data=>{await applyImport(parse(data),'New document');choose();await ready()},fs.readFileSync('examples/'+data,'utf8'))
 await load('op-amps.groups.json')
 await snap('02-document')
 for(const [i,name] of ['Edit','Project','Export'].entries()){
 const n=p.locator('header summary').filter({hasText:name})
 await n.click();await snap('0'+(3+i)+'-'+name);await p.keyboard.press('Escape')
 }
 await p.locator('nav [data-cmd="Auto-Pack"]').focus()
 await p.locator('#hint').waitFor({state:'visible'})
 await snap('06-keyboard-hint')
 await p.evaluate(()=>document.activeElement.blur())
 for(const [i,name] of ['Review','View','Insert','Format','Layout','Options'].entries()){
   await p.locator('header summary,nav summary').filter({hasText:new RegExp('^'+name+'$')}).first().click()
   await snap('07-'+i+'-'+name);await p.keyboard.press('Escape')
 }
 const dialogs=['New','Page setup','Page numbers','Formatting','Layout settings','Text and formula sizes','Fit limits','Auto-Fill','Find and replace','Drawing','Interface size','Import Content','Export Content','Help','New topic group','Auto-Pack','Preview']
 for(const [i,k] of dialogs.entries()){
 await act(k)
 assert(await p.locator('dialog[open]').count(),k)
 await snap((10+i)+'-'+k.replaceAll(' ','-'))
 if(k==='Auto-Fill'){
   await act('Preview fill');assert(await p.evaluate(()=>!!proposal),'Expected readable Fill comparison')
   await snap('17a-fill-review');await set(800,600);await snap('17b-fill-review-narrow');await set(1440,900)
 }
 await close()
 }
 await act('Import Content')
 await p.fill('#raw','{"schemaVersion":"2.0","groups":[]}')
 await act('Preview import');await snap('27-import-error');await close()
 await p.evaluate(()=>choose(doc.pages[0]))
 await snap('28-page')
 await select('overview')
 await snap('29-topic')
 for(const k of ['Box settings','Edit group']){await act(k);await snap(k==='Box settings'?'30-box-settings':'31-group');await close()}
 await select('inv')
 await snap('32-sub-box')
 await act('Generate AI Prompt')
 await snap('33-ai-start')
 await p.locator('.ai-target-row[data-target="inv"]').dblclick()
 await snap('33a-ai-elements')
 await p.fill('#aiSearch','formula')
 await snap('33b-ai-search')
 await p.fill('#aiSearch','no matching target')
 await snap('33c-ai-empty-search')
 await p.click('#aiClear')
 await p.click('#aiBack')
 await p.selectOption('#aiTask','reference')
 await snap('34-ai-reference')
 await act('Preview Schema');await snap('35-ai-schema');await close()
 await select('symbols')
 await snap('36-table')
 await p.click('nav [popovertarget]');await snap('37-table-layout');await close()
 await select('gain')
 await snap('38-formula')
 await p.getByTitle('Expand editor',{exact:true}).first().click()
 await snap('39-expanded');await close()
 await select('plot');await snap('40-graph')
 await p.evaluate(()=>{choose(find('overview'));choose(find('inv'),false,true)})
 await snap('41-multi')
 await p.evaluate(()=>{const d=fresh();selection=[];const b=box();b.x=b.y=16;b.w=610;b.title='Transient response and equivalent circuits with switched sources and initial conditions';d.pages[0].boxes.push(b)
 b.elements=Object.keys(types).map(k=>element(k))
 for(const e of b.elements)if(isImage(e))e.data.src='data:image/svg+xml;base64,'+btoa('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="80"><path stroke="#007a72" stroke-width="3" fill="none" d="M0 70Q30 10 90 10H160"/></svg>')
 if(ownedFixtureRuntime)fit(b,undefined,false,undefined,undefined,d);else{installFixture(d);fit(b)}
 installFixture(d);refresh()})
 for(const [i,k] of (await p.evaluate(()=>Object.keys(types))).entries()){
 await p.evaluate(k=>choose(boxes()[0].elements.find(e=>e.data.type===k)),k)
 await snap(50+i+'-editor-'+k)
 }
 await p.evaluate(()=>{const image=boxes()[0].elements.find(e=>e.data.type==='image');choose(image);expandImage(image)})
 await snap('64-expanded-image')
 await p.locator('#imageEdit [data-key=imageWidth]').fill('110')
 await snap('64a-image-pending')
 await set(375,667);await snap('64b-image-mobile')
 await close();await set(1440,900)
 await load('op-amps.groups.json')
 await select('gain')
 await p.getByTitle('Search symbols',{exact:true}).first().click()
 await snap('65-symbols')
 await p.getByTitle('Equation templates',{exact:true}).first().click()
 await snap('66-templates')
 await select('gain')
 await p.getByRole('button',{name:'Fraction',exact:true}).first().click()
 await snap('67-formula-fields')
 await select('aim')
 await p.evaluate(()=>openInline(selected()))
 await snap('68-inline');await p.keyboard.press('Escape')
 await p.evaluate(()=>choose())
 await act('Generate AI Prompt');await p.selectOption('#aiTask','full')
 await snap('69-ai-full');await close()
 await set(1366,768)
 await load('final.cheatsheet.json')
 await snap('70-exam')
 await p.evaluate(()=>{choose(boxes()[0].elements[0]);$('#editor').scrollTop=0})
 await snap('71-laptop')
 await set(1920,1080);await snap('72-desktop')
 await set(1024,768);await snap('73-compact')
 await set(768,800);await snap('74-narrow')
 await act('Generate AI Prompt');await p.selectOption('#aiTask','edit')
 await snap('75-narrow-ai');await close()
 await set(480,800);await snap('76-phone')
 await p.click('#formatMore>summary');await snap('76-phone-more');await p.keyboard.press('Escape')
 await p.click('#showTree');await snap('76-phone-outline');await p.click('#showEditor');await snap('76-phone-inspector');await p.click('#showEditor')
 await p.click('#mainMore>summary');await snap('76-phone-menu');await p.keyboard.press('Escape')
 await act('Layout settings');await snap('77-phone-layout');await close()
 await set(1280,720)
 await p.evaluate(()=>{choose();document.body.style.setProperty('--ui','1.5');refresh()})
 await snap('78-scaled')
 await p.evaluate(()=>{document.body.style.removeProperty('--ui');choose(boxes()[0]);editFixture(d=>fixtureQueries(d).boxes()[0].locked=true);refresh()})
 await snap('79-locked')
 await set(1440,900)
 await p.evaluate(()=>{editFixture(d=>{const b=fixtureQueries(d).boxes()[0];b.locked=false;b.title='Time constant analysis for a first-order switched circuit with a dependent source'});choose(boxes()[0]);actions['Generate AI Prompt']()})
 await p.selectOption('#aiTask','format')
 await snap('80-long-target');await close()
 await p.evaluate(()=>{editFixture(d=>fixtureQueries(d).boxes()[0].elements[0].h=1);choose(boxes()[0].elements[0])})
 await snap('81-overflow')
 await load('op-amps.groups.json')
 await act('Import Content')
 await p.fill('#raw',await p.evaluate(()=>JSON.stringify({schemaVersion:'1.0',fileType:'revision',documentId:documentKey(),baseRevision:revisionKey(),operations:[{operation:'updateElement',elementId:'aim',changes:{text:'Review the two amplifier stages.'}}]})))
 await act('Preview import');await p.waitForSelector('#revisionList')
 await snap('82-revision')
 await act('Show revision');await snap('83-revision-review');await close()
 await select('aim');await act('Generate AI Prompt');await p.selectOption('#aiTask','edit')
 const reply=await p.evaluate(()=>JSON.stringify({...currentAI().schema.envelope,operations:[{operation:'updateElement',elementId:'aim',changes:{text:'Review the two amplifier stages.'}}]}))
 await act('Import Generated File');await p.fill('#raw',reply);await act('Preview import')
 await p.waitForSelector('#aiPages')
 await snap('84-ai-update');await close()
 await set(375,667);await p.evaluate(()=>choose())
 await act('Text and formula sizes');await snap('85-mobile-type');await close()
 await act('Preview');await snap('86-mobile-preview');await close()
 await act('Generate AI Prompt');await p.selectOption('#aiTask','full')
 await snap('87-mobile-prompt');await close()
 if(compare&&baseline.length!==screens.length)mismatches.push('capture count')
 const result={chrome:browser.version(),screens,errors,mismatches,rounding}
 fs.writeFileSync(path.join(out,'inventory.json'),JSON.stringify(result,null,2))
 console.log(result.chrome,screens.length,'screens',errors,mismatches)
 assert.deepEqual(errors,[]);assert.deepEqual(mismatches,[])
 for(const screen of screens){
   assert.equal(screen.overflowX,0,screen.name+' horizontal overflow')
   assert.deepEqual(screen.clipped,[],screen.name+' clipped controls')
   assert(!screen.controls.includes('[unlabeled]'),screen.name+' unnamed control')
 }
 // Probe opt-in components outside the saved editor screenshots.
 await p.evaluate(()=>{
   const d=document.createElement('dialog')
   d.className='ui-dialog'
   d.innerHTML='<div class="ui-dialog-head"><h2 class="ui-heading">Test</h2></div><div class="ui-dialog-body"><label class="ui-field">Title<input class="ui-input"><small class="ui-help">Title shown in the outline</small></label></div><div class="ui-dialog-foot"><button class="ui-button" hidden>Hidden</button><button class="ui-button ui-primary">Apply</button></div>'
   document.body.append(d);d.showModal()
 })
 for(const w of [1440,480,320]){
   await set(w,600)
   await p.locator('dialog.ui-dialog[open] input').focus()
   await p.keyboard.press('Tab')
   assert(await p.evaluate(()=>{
     const d=document.querySelector('dialog.ui-dialog[open]'),b=d.querySelector('.ui-primary')
     return getComputedStyle(d).display==='grid'&&d.scrollWidth<=d.clientWidth&&
       d.getBoundingClientRect().width<=innerWidth&&document.activeElement===b&&
       getComputedStyle(b).outlineStyle==='solid'&&getComputedStyle(d.querySelector('input')).colorScheme==='dark'
   }),'UI dialog at '+w)
 }
 await p.emulateMedia({media:'print'})
 assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--ui-accent')),'')
 }finally{await browser.close()}
})()

