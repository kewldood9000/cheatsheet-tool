const {loadApp}=require('./tests/browser/static-app.cjs')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
let pw
try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[]
 p.setDefaultTimeout(3500)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 await loadApp(p)
 const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))))
 await p.evaluate(async raw=>{await applyImport(parse(raw),'New document');choose();await ready()},fs.readFileSync('examples/op-amps.groups.json','utf8'))
 const snapshot=()=>p.evaluate(()=>JSON.stringify(doc))
 const original=await snapshot()
 const hint=p.locator('#hint')
 for(const cmd of ['Auto-Pack','Auto-Fill','Auto-Cram']){
   const button=p.locator('nav [data-cmd="'+cmd+'"]')
   await p.evaluate(()=>{choose(find('gain'));choose();audit()})
   await settle()
   assert.equal(await button.getAttribute('title'),null)
   const help=await button.getAttribute('aria-description')
   assert(help&&help.length>20)
   // Simulate a control that was rebuilt with a native title after initialization.
   await button.evaluate(n=>n.title=n.dataset.hint)
   await button.hover()
   await hint.waitFor({state:'visible'})
   assert.equal(await hint.textContent(),help)
   assert.equal(await button.getAttribute('title'),null)
   await p.mouse.move(1,1)
   await hint.waitFor({state:'hidden'})
   await button.focus()
   await hint.waitFor({state:'visible'})
   assert.equal(await hint.textContent(),help)
   assert.equal(await button.getAttribute('title'),null)
   await button.blur()
 }
 await p.evaluate(()=>{const b=find('overview');window.testLock=b.locked;editFixture(d=>fixtureQueries(d).find('overview').locked=true);choose(b)})
 const pack=p.locator('nav [data-cmd="Auto-Pack"]')
 await pack.hover()
 await hint.waitFor({state:'visible'})
 assert.equal(await hint.textContent(),'Select an unlocked object.')
 assert.equal(await pack.getAttribute('title'),null)
 await p.mouse.move(1,1)
 await p.evaluate(()=>{editFixture(d=>fixtureQueries(d).find('overview').locked=window.testLock);choose()})
 const resize=async width=>{await p.setViewportSize({width,height:800});await settle()}
 const commands='Undo|Redo|New|Open|Save|Save As|Import Content|Export Content|Export PDF|Generate AI Prompt|Add page|Add topic|New topic group|Drawing|Copy|Paste|Duplicate|Find and replace|Whitespace|Validate|Preview|Interface size|Help|−|Fit width|+|Formatting|Text and formula sizes|Layout settings|Page setup|Page numbers|Auto-Fit|Auto-Pack|Auto-Fill|Auto-Cram|Fit limits'.split('|')
 for(const scale of [1,1.5,.8]){
   await p.evaluate(s=>document.body.style.setProperty('--ui',s),scale)
   for(const width of [1920,1440,1366,1280,1040,1024,800,768,480,375,320]){
     await resize(width)
     const problems=await p.evaluate(cmds=>{
       const fail=[]
       for(const bar of all('header,nav')){
         if(bar.scrollWidth>bar.clientWidth+1||bar.scrollHeight>bar.clientHeight+1)fail.push(bar.tagName+' overflow')
       }
       for(const k of cmds){
         const list=all('header [data-cmd],nav [data-cmd]').filter(b=>b.dataset.cmd===k)
         if(list.length!==1||!actions[k]){fail.push(k+' count '+list.length);continue}
         let el=list[0]
         while(el.closest('details'))el=el.closest('details').parentElement
         if(!el.getClientRects().length)fail.push('hidden '+k)
       }
       if($('article').clientWidth<Math.min(520,innerWidth)||$('article').clientHeight<600)fail.push('canvas')
       return fail
     },commands)
     assert.deepEqual(problems,[],width+' at '+scale+'x '+problems.join(', '))
   }
 }
 await p.evaluate(()=>document.body.style.setProperty('--ui',1))
 for(const width of [1440,480,320]){
   await resize(width)
   for(const k of commands){
     const b=p.locator('header [data-cmd="'+k+'"],nav [data-cmd="'+k+'"]')
     const parents=await b.evaluate(n=>{const a=[];for(let d=n.closest('details');d;d=d.parentElement.closest('details'))a.unshift(Array.from(document.querySelectorAll('header summary,nav summary')).indexOf(d.firstElementChild));return a})
     for(const i of parents)await p.locator('header summary,nav summary').nth(i).click()
     await settle()
     assert(await b.isVisible(),k+' unreachable at '+width)
     await b.scrollIntoViewIfNeeded()
     assert(await b.evaluate(n=>{const r=n.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),k+' clipped at '+width)
     for(const i of parents)await p.keyboard.press('Escape')
   }
 }
 await p.click('#showTree')
 await p.click('#outline [data-cmd="select:gain"]')
 await p.click('#showEditor')
 assert(await p.isVisible('#editor'))
 await p.keyboard.press('Escape')
 assert.equal(await p.evaluate(()=>selected().id),'gain')
 await resize(1440)
 const grip=p.locator('.grip').first(),left=()=>p.locator('#libraryPanel').evaluate(n=>n.offsetWidth)
 const start=await left()
 await grip.focus();await p.keyboard.press('ArrowRight')
 assert.equal(await left(),start+12)
 await p.keyboard.press('Home');assert.equal(await left(),start)
 await p.click('#showTree');assert(!await p.isVisible('#libraryPanel'))
 await resize(480);await resize(1440);assert(!await p.isVisible('#libraryPanel'))
 await p.click('#showTree')
 assert.equal(await snapshot(),original)
 assert.deepEqual(errors,[])
 console.log(commands.length,'commands, 33 size checks, overflow access, panel controls, selection and document identity passed')
 }finally{await browser.close()}
})()
