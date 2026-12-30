const {loadApp}=require('./tests/browser/static-app.cjs')
const path=require('path'),assert=require('assert')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
const browser=await pw.chromium.launch({channel:'chrome'})
try{
const p=await browser.newPage({viewport:{width:1550,height:930}}),errors=[]
p.on('pageerror',e=>errors.push(e.message))
await loadApp(p)
await p.evaluate(()=>{
 const d=fresh();zoom=.85
 for(let x of [30,135,240]){
 const b=box();Object.assign(b,{x,y:60,w:100,h:125,overlap:false});d.pages[0].boxes.push(b)
 }
 installFixture(d);choose(boxes()[0])
})
const coords=()=>p.evaluate(()=>boxes().map(b=>[b.x,b.y,b.w,b.h]))
const move=async(sel,x,y)=>{
 const a=await p.locator(sel).first().boundingBox()
 await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down()
 await p.mouse.move(a.x+a.width/2+x*.85,a.y+a.height/2+y*.85,{steps:6})
}
const original=await coords()
for(const handle of [false,true]){
 await move(handle?'.box>.handle':'.head',40,0)
 assert(await p.evaluate(()=>!!node(boxes()[1]).style.transform))
 await p.mouse.up()
 const [a,b,c]=await coords()
 console.log(a,b,c)
 assert(Math.abs(a[handle?2:0]-(handle?140:70))<1)
 assert(Math.abs(b[0]-170)<1&&Math.abs(c[0]-270)<1)
 assert(!await p.evaluate(()=>validate().some(([,m])=>m==='Overlap')))
 await p.evaluate(()=>actions.Undo())
 assert.deepEqual(await coords(),original)
}
await p.evaluate(()=>editFixture(d=>fixtureQueries(d).boxes()[1].positionLock=true))
await move('.head',40,0);await p.mouse.up()
assert(Math.abs((await coords())[0][0]-35)<.2)
assert.deepEqual((await coords())[1],original[1])
await p.evaluate(()=>{actions.Undo();editFixture(d=>fixtureQueries(d).boxes()[1].positionLock=false);choose(boxes()[0])})
await move('.head',40,0);await p.keyboard.press('Escape');await p.mouse.up()
assert.deepEqual(await coords(),original)
await p.click('nav [popovertarget]')
await p.fill('#formatPanel [data-key=w]','145')
await p.click('#formatPanel [data-cmd="Apply selection"]')
assert.equal((await coords())[1][0],175)
assert.deepEqual(errors,[])
console.log('Neighbor displacement passed')
}finally{await browser.close()}
})()
