const {loadApp}=require('./tests/browser/static-app.cjs')
const path=require('path'),assert=require('assert')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({}),errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await loadApp(p)
 const before=await p.evaluate(async()=>{
 const d=fresh();d.pages.push(page())
 for(const pg of d.pages){
 const b=box(),t=element('text'),f=element('formula')
 Object.assign(b,{x:32,y:32,w:140,h:170})
 Object.assign(t,{w:100,h:1})
 Object.assign(f,{w:30,y:60,h:25})
 f.data.latex='a+b+c+d+e+f+g+h+i+j+k+l+m+n+o+p+q+r+s+t'
 b.elements.push(t,f);pg.boxes.push(b)
 }
 d.pages[1].boxes[0].elements[0].locked=true
 installFixture(d);refresh();await ready();audit();return JSON.stringify(doc)
 })
 const button=p.locator('#treeTools #fixOverflow')
 assert(await button.isEnabled())
 await button.click()
 await p.waitForFunction(()=>document.querySelector('#fixResult').textContent.startsWith('Fixed'))
 console.log(await p.locator('#fixResult').innerText())
 assert(await p.evaluate(()=>alerts.length===1&&alerts[0][0]===doc.pages[1].boxes[0].elements[0].id))
 await p.evaluate(()=>actions.Undo())
 assert.equal(await p.evaluate(()=>JSON.stringify(doc)),before)
 await p.evaluate(()=>actions.Redo())
 assert.equal(await p.evaluate(()=>alerts.length),1)
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
