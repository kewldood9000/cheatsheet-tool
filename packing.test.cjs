const {loadApp}=require('./tests/browser/static-app.cjs')
const path=require('path'),assert=require('assert')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({})
 await loadApp(p)
 await p.evaluate(async()=>{
 const sample=copy(engineeringExample)
 sample.document.requestedPages=2
 sample.groups[0].preferredPage=2
 await applyImport(sample,'New document')
 editFixture(d=>{const {find,parent,siblings}=fixtureQueries(d),foundation=find('overview'),inv=find('inv')
 if(parent(inv)!==parent(foundation)){siblings(inv).splice(siblings(inv).indexOf(inv),1);parent(foundation).boxes.push(inv)}
 Object.assign(inv,{x:foundation.x,y:foundation.y})})
 draw()
 if(!validate().some(([,w])=>w==='Overlap'))throw Error('Allowed collision was hidden')
 const previous=JSON.stringify(doc.style),ids=objects().map(o=>o.id).sort().join()
 refresh();choose();actions['Auto-Pack']()
 if(!proposal)throw Error($('#working')?.textContent||'No layout')
 actions['Apply layout']()
 if(doc.pages[1].boxes[0]?.id!=='overview'||doc.pages[1].boxes.length!==3)throw Error('Group order or preference')
 if(validate().length||objects().map(o=>o.id).sort().join()!==ids||JSON.stringify(doc.style)!==previous)throw Error('Packing regression')
 editFixture(d=>fixtureQueries(d).find('overview').h+=5);choose(find('overview'))
 actions['Repack group']()
 if(!document.querySelector('#after .mini'))throw Error('Missing group preview')
 })
 console.log('Smart packing passed')
 }finally{await browser.close()}
})()

