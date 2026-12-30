const {loadApp}=require('./tests/browser/static-app.cjs')
const assert=require('assert'),path=require('path')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
const browser=await pw.chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage({})
 p.setDefaultTimeout(5000)
 const dialogs=[],errors=[]
 let accept=true
 p.on('pageerror',e=>errors.push(e.message))
 p.on('dialog',async d=>{dialogs.push(d.message());await(accept?d.accept():d.dismiss())})
 await loadApp(p)
 const init=()=>p.evaluate(()=>{
 const d=fresh()
 let b=box();Object.assign(b,{id:'sameBox',x:10,y:10,w:560,h:1036,locked:true})
 const e=element('text');e.id='sameText';b.elements.push(e)
 d.pages[0].boxes.push(b)
 installFixture(d);selection=[];refresh()
 return JSON.stringify(doc)
 })
 const sample={schemaVersion:'2.0',document:{importMode:'new'},groups:[{id:'groupA',title:'Extra',boxes:[{id:'sameBox',title:'New box',x:10,y:10,page:1,w:180,h:60,elements:[{id:'sameText',type:'text',text:'Extra formula'}]}]}]}
 const target=p.locator('[data-key=target]')
 const preview=async(mode,data=sample)=>{
 await p.evaluate(()=>actions['Import Content']())
 if(mode)await target.selectOption(mode)
 await p.fill('#raw',JSON.stringify(data))
 await p.click('[data-cmd="Preview import"]')
 }
 const apply=async()=>{await p.click('[data-cmd="Apply import"]');await p.waitForFunction(()=>!modal.open)}
 const old=await init()
 await preview('Fill Empty Space')
 assert.equal(await target.inputValue(),'Fill Empty Space')
 await apply()
 assert(await p.evaluate(old=>doc.pages.length===1&&JSON.stringify(boxes()[0])===JSON.stringify(JSON.parse(old).pages[0].boxes[0])&&boxes()[1].x>=570&&boxes()[1].id!=='sameBox'&&!alerts.length,old))
 await p.evaluate(()=>actions.Undo())
 assert.equal(await p.evaluate(()=>JSON.stringify(doc)),old)
 await preview()
 assert.equal(await target.inputValue(),'Append')
 await apply()
 assert(await p.evaluate(()=>doc.pages.length===2&&doc.pages[1].boxes.length===1&&targetCount()===1))
 await init()
 const legacy={schemaVersion:'1.0',topics:[{id:'sameBox',title:'Narrow me',elements:[{id:'sameText',type:'text',text:'Small'}]}]}
 await preview('Fill Empty Space',legacy);await apply()
 assert(await p.evaluate(()=>doc.pages.length===1&&boxes()[1].x>=570&&!alerts.length))
 await init()
 await p.evaluate(()=>{editFixture(d=>fixtureQueries(d).boxes()[0].w=796);refresh()})
 const full=await p.evaluate(()=>JSON.stringify(doc))
 accept=false
 await preview('Fill Empty Space')
 await p.click('[data-cmd="Apply import"]')
 await p.waitForFunction(()=>!document.querySelector('[data-cmd="Apply import"]').disabled)
 assert.equal(await p.evaluate(()=>JSON.stringify(doc)),full)
 accept=true;await apply()
 assert(await p.evaluate(()=>doc.pages.length===2))
 await preview('New document');await apply()
 assert(await p.evaluate(()=>boxes().length===1&&boxes()[0].title==='New box'))
 assert.equal(dialogs.length,3)
 assert.deepEqual(errors,[])
 console.log('Import mode checks passed')
}finally{await browser.close()}
})()
