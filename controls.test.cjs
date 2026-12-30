const {loadApp}=require('./tests/browser/static-app.cjs')
const fs=require('fs'),path=require('path'),assert=require('assert')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({viewport:{width:1366,height:768}}),errors=[]
 p.setDefaultTimeout(2500)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 await loadApp(p)
 const chooseType=t=>p.evaluate(t=>choose(boxes()[0].elements.find(e=>e.data.type===t)),t)
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 const fill=(name,v)=>p.getByLabel(name,{exact:true}).fill(v)
 const issues=await p.evaluate(()=>{
 const d=fresh();d.pages.push(page())
 for(let p of d.pages){let b=box();p.boxes.push(b);b.elements=Object.keys(types).map(element)}
 installFixture(d)
 let issues=[]
 for(let o of boxes()[0].elements){
 choose(o)
 if(!$('#editor').lastElementChild.matches('.remove'))issues.push(o.data.type)
 for(let n of all('#editor input:not([type=checkbox]),#editor textarea,#editor .visual,#editor select')){
 if(parseInt(getComputedStyle(n).backgroundColor.split('(')[1])>120)issues.push([o.data.type,n.outerHTML.slice(0,60)])
 }}
 for(let source of [directMode,projectMode])if(!makePrompt({'Study source':source}).includes('rectangular rows'))issues.push(source)
 return issues
 })
 assert.deepEqual(issues,[])
 await chooseType('table')
 await click('+ Column');await click('+ Row')
 await fill('Header 3','Result');await fill('Row 2 column 3','42');await p.click('nav [popovertarget]');await fill('Column 3 width','30')
 await p.keyboard.press('Tab')
 assert.deepEqual(await p.evaluate(()=>{let d=JSON.parse(JSON.stringify(selected().data));return [d.rows[1][2],d.headers[2],d.widths[2],node(selected()).querySelector('tr:last-child td:last-child').textContent]}),['42','Result',30,'42'])
 await click('Remove row 2');await click('Remove column 3')
 await chooseType('graph');await click('+ Point');await fill('Point 1 Y','17');await p.keyboard.press('Tab')
 assert.equal(await p.evaluate(()=>selected().data.points[0][1]),17)
 await chooseType('formula')
 await click('Edit terms');await click('Edit V at 1');await fill('Selected term','U');await click('Replace')
 assert.equal(await p.evaluate(()=>selected().data.latex),'U=IR')
 await click('Fraction');await fill('Numerator','V');await fill('Denominator','R');await click('Insert')
 assert((await p.evaluate(()=>selected().data.latex)).includes('\\frac{V}{R}'))
 await p.evaluate(()=>{editFixture(d=>fixtureQueries(d).boxes()[1].elements.find(e=>e.data.type==='text').locked=true);actions['Text and formula sizes']()})
 await fill('Formulas adjustment','3');await click('Apply')
 const sizes=()=>p.evaluate(()=>boxes().map(b=>['formula','text','table'].map(t=>{const e=b.elements.find(e=>e.data.type===t);return printed(e,style(e))[t==='formula'?t:'body']})))
 assert.deepEqual(await sizes(),[[9,6,6],[9,6,6]])
 await p.evaluate(()=>actions['Text and formula sizes']())
 await fill('Text adjustment','2');await click('Apply')
 assert.deepEqual(await sizes(),[[9,8,8],[9,6,8]])
 await p.evaluate(()=>actions.Undo())
 assert.deepEqual(await sizes(),[[9,6,6],[9,6,6]])
 assert.deepEqual(errors,[])
 console.log('Inspector checks passed')
 }finally{await browser.close()}
})()
