const {loadApp}=require('./tests/browser/static-app.cjs')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
let pw
try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[]
 p.setDefaultTimeout(4000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 await loadApp(p)
 await p.evaluate(async raw=>{await applyImport(parse(raw),'New document');choose();await ready()},fs.readFileSync('examples/op-amps.groups.json','utf8'))
 const screens=['New','Page setup','Page numbers','Formatting','Layout settings','Text and formula sizes','Fit limits','Auto-Fill','Find and replace','Drawing','Interface size','Import Content','Export Content','Help','New topic group','Auto-Pack','Preview','Generate AI Prompt','Box settings','Edit group']
 let count=0
 for(const [width,height,scale] of [[1440,900,1],[768,720,1],[480,800,1],[320,568,1],[1024,680,1.5],[480,600,1.5],[680,360,1]]){
   await p.setViewportSize({width,height})
   const failures=await p.evaluate(async({screens,scale})=>{
     const fail=[],tick=()=>new Promise(r=>requestAnimationFrame(r))
     const before=JSON.stringify(doc)
     for(const name of screens){
       choose(['Box settings','Edit group'].includes(name)?find('overview'):undefined)
       await actions[name]()
       document.body.style.setProperty('--ui',scale)
       if(name==='Generate AI Prompt'){$('#aiTask').value='full';aiForm()}
       await tick()
       const root=$('dialog[open]'),rect=root.getBoundingClientRect()
       if(rect.left<-.5||rect.top<-.5||rect.right>innerWidth+1||rect.bottom>innerHeight+1)fail.push(name+' bounds')
       if(!root.hasAttribute('aria-label')&&!root.hasAttribute('aria-labelledby'))fail.push(name+' name')
       if(name==='Drawing'){
         const field=k=>$('[data-key="'+k+'"]',root)
         for(const kind of ['Label','Line','Rectangle']){
           field('kind').value=kind;field('kind').onchange()
           if(field('label').parentElement.hidden!==(kind!=='Label')||field('fill').parentElement.hidden!==(kind!=='Rectangle'))fail.push('drawing options')
         }
       }
       if(name==='Preview'&&['rx','ry'].some(id=>document.getElementById(id).clientWidth<78))fail.push(name+' resolution input')
       if(document.activeElement.matches('.dismiss'))fail.push(name+' close focus')
       for(const n of [root,...all('.ui-dialog-body,.ui-dialog-foot,header',root)]){
         if(n.scrollWidth>n.clientWidth+2)fail.push(name+' '+n.className+' overflow '+(n.scrollWidth-n.clientWidth))
       }
       const foot=$('.ui-dialog-foot',root)
       if(foot&&innerHeight>480&&foot.childElementCount&&foot.getBoundingClientRect().bottom>root.getBoundingClientRect().bottom+1)fail.push(name+' footer')
       const body=$('.ui-dialog-body',root)
       if(body&&body.clientHeight<60)fail.push(name+' short body')
       for(const n of all('button,input,textarea,select',root)){
         if(!n.getClientRects().length||n.closest('.page,.mini'))continue
         if(n.matches('button')&&n.scrollWidth>n.clientWidth+2)fail.push(name+' clipped '+n.textContent)
         if(n.matches('textarea,input:not([type=checkbox],[type=range],[type=color]),select')&&getComputedStyle(n).colorScheme!=='dark')fail.push(name+' light '+n.id)
       }
       root.close()
       await tick()
     }
     if(before!==JSON.stringify(doc))fail.push('Opened settings changed project')
     return fail
   },{screens,scale})
   if(failures.length)console.log(width,height,failures)
   errors.push(...failures)
   count+=screens.length
 }
 await p.setViewportSize({width:375,height:667})
 await p.evaluate(()=>{document.body.style.setProperty('--ui','1');actions['Import Content']()})
 await p.fill('#raw',await p.evaluate(()=>JSON.stringify({schemaVersion:'1.0',fileType:'revision',documentId:documentKey(),baseRevision:revisionKey(),operations:[{operation:'updateElement',elementId:'aim',changes:{text:'Read the schematic carefully.'}}]})))
 await p.click('[data-cmd="Preview import"]')
 await p.click('[data-cmd="Show revision"]')
 await p.waitForSelector('#revisionPreview .mini')
 for(const width of [375,820,320]){
   await p.setViewportSize({width,height:667})
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   assert(await p.evaluate(()=>['#report','#revisionPreview','.ui-dialog-body'].every(q=>$(q).scrollWidth<=$(q).clientWidth+1)),'revision overflow at '+width)
 }
 await p.keyboard.press('Escape')
 await p.waitForFunction(()=>!modal.open)
 await p.evaluate(()=>{
   const d=fresh();selection=[]
   const b=box();b.x=b.y=16;b.w=610;b.title='Extended editor checks';d.pages[0].boxes.push(b)
   b.elements=Object.keys(types).map(k=>element(k))
   for(const e of b.elements)if(isImage(e))e.data.src='data:image/svg+xml;base64,'+btoa('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="80"/>')
   fit(b,undefined,false,undefined,undefined,d);installFixture(d);refresh()
 })
 for(const [width,scale] of [[1440,1],[375,1],[320,1.5],[1440,1.5]]){
   await p.setViewportSize({width,height:720})
   const failures=await p.evaluate(async scale=>{
     document.body.style.setProperty('--ui',scale)
     const tick=()=>new Promise(r=>requestAnimationFrame(r)),fail=[]
     await tick();await tick()
     const editor=$('#editor'),panel=$('#formatPanel')
     if(editor.hidden)$('#showEditor').click()
     for(const element of boxes()[0].elements){
       choose(element)
       await tick()
       panel.showPopover()
       await tick()
       for(const root of [editor,panel]){
         if(root.scrollWidth>root.clientWidth+2)fail.push(element.data.type+' '+root.id+' overflow '+(root.scrollWidth-root.clientWidth))
         for(const n of all('input,textarea,select,[contenteditable=true]',root)){
           if(!n.getClientRects().length)continue
           if(n.matches('textarea,[contenteditable=true]')&&getComputedStyle(n).backgroundColor==='rgb(255, 255, 255)')fail.push('light editor')
           if(!(n.labels?.length||n.getAttribute('aria-label')||n.title))fail.push(element.data.type+' missing name '+n.outerHTML.slice(0,65))
         }
       }
       panel.hidePopover()
     }
     return [...new Set(fail)]
   },scale)
   if(failures.length)console.log(width,scale,failures)
   errors.push(...failures)
 }
 // Expanded image editing retains the same pending transaction and a separate
 // always-available Cancel action, including on a narrow viewport.
 await p.setViewportSize({width:375,height:667})
 await p.evaluate(()=>{document.body.style.setProperty('--ui','1');choose(boxes()[0].elements.find(e=>e.data.type==='image'))})
 const beforeImage=await p.evaluate(()=>JSON.stringify(doc))
 const openImage=()=>p.evaluate(()=>expandImage(selected()))
 await openImage()
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.key),'imageWidth')
 const footer=p.locator('#modal .ui-dialog-foot,dialog[open] .ui-dialog-foot').first()
 assert(await footer.getByRole('button',{name:'Cancel',exact:true}).isEnabled())
 assert(await footer.getByRole('button',{name:'Apply Changes',exact:true}).isDisabled())
 await p.locator('#imageEdit [data-key=imageWidth]').fill('110')
 assert(await footer.getByRole('button',{name:'Apply Changes',exact:true}).isEnabled())
 assert.equal(await p.evaluate(()=>JSON.stringify(doc)),beforeImage)
 await footer.getByRole('button',{name:'Cancel',exact:true}).click()
 await p.waitForFunction(()=>!modal.open&&!!$('#formatPanel #imagePanel'))
 assert.equal(await p.evaluate(()=>JSON.stringify(doc)),beforeImage)
 await openImage()
 await p.locator('#imageEdit [data-key=imageWidth]').fill('110')
 await footer.getByRole('button',{name:'Apply Changes',exact:true}).click()
 await p.waitForFunction(()=>!modal.open&&!!$('#formatPanel #imagePanel'))
 assert.equal(await p.evaluate(()=>selected().w),110)
 await p.evaluate(()=>actions.Undo())
 assert.equal(await p.evaluate(()=>JSON.stringify(doc)),beforeImage)
 assert.deepEqual(errors,[])
 console.log(count,'window checks, revision resizing and all editor checks passed')
 }finally{await browser.close()}
})()
