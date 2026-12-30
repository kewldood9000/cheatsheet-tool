const {loadApp}=require('./tests/browser/static-app.cjs')
const fs=require('fs'),path=require('path'),assert=require('assert')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
const b=await pw.chromium.launch({channel:'chrome'})
try{
const p=await b.newPage({viewport:{width:1500,height:900}})
p.on('pageerror',console.error);p.on('dialog',async d=>{console.log(d.message());await d.dismiss()})
await loadApp(p)
p.setDefaultTimeout(4000)
await p.evaluate(()=>{
 const d=fresh();d.pages.push(page());zoom=.6
 let topic=box();d.pages[0].boxes.push(topic)
 Object.assign(topic,{x:55,y:60,w:480,h:350})
 for(const type of ['table','text','formula']){
 let e=element(type);topic.elements.push(e);e.w=364;e.x=40;e.y=25+85*(topic.elements.length-1);e.h=measure(e,style(e,d),d).h
 }
 installFixture(d);choose(topic)
})
const rect=selector=>p.locator(selector).first().boundingBox()
async function move(x,y,dx,dy){
 await p.mouse.move(x,y);await p.mouse.down()
 await p.mouse.move(x+dx,y+dy,{steps:5});await p.mouse.up()
}
let cell=await rect('.el th')
await move(cell.x+cell.width,cell.y+cell.height/2,25,0)
console.log(await p.evaluate(()=>selected().data?.widths))
assert(await p.evaluate(()=>selected().data.widths[0]>55))
await p.evaluate(()=>{actions.Undo();choose(boxes()[0])})
const grip=await rect('.box>.handle')
await move(grip.x+grip.width/2,grip.y+grip.height/2,-260,-190)
console.log(await p.evaluate(()=>[selected().w,selected().h,validate()]))
assert(await p.evaluate(()=>selected().h<300&&selected().w<440&&!validate().length))
await p.evaluate(()=>{actions.Undo();choose(boxes()[0])})
let header=await rect('.head'),page=await rect('.page'),art=await rect('article')
await p.mouse.move(header.x+15,header.y+4);await p.mouse.down()
await p.mouse.move(header.x+20,page.y+page.height-45,{steps:4})
assert(await p.locator('.pageExtension').isVisible())
await p.mouse.move(header.x+20,art.y+art.height-4)
await p.waitForFunction(()=>document.querySelector('article').scrollTop>250)
await p.mouse.move(header.x+20,art.y+art.height-130);await p.mouse.up()
assert(await p.evaluate(()=>doc.pages[1].boxes.length===1&&!validate().length))
await p.evaluate(()=>actions.Undo())
assert(await p.evaluate(()=>doc.pages[0].boxes.length===1))
console.log('Column, resize and page drag passed')
}finally{await b.close()}
})()
