const {loadApp}=require('./tests/browser/static-app.cjs')
const fs=require('fs'),path=require('path'),assert=require('assert')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
const b=await pw.chromium.launch({channel:'chrome'})
try{
const p=await b.newPage({viewport:{width:1500,height:900}})
p.on('pageerror',console.error);p.on('dialog',async d=>{console.log(d.message());await d.dismiss()})
await loadApp(p)
await p.evaluate(async raw=>{
 if(raw.legacy)editFixture(d=>d.margins=Array(4).fill(.35))
 const data=parse(raw.json)
 if(raw.sample)data.document.requestedPages=3
 await applyImport(data,'New document')
},{sample:!process.argv[2],legacy:!!process.argv[3],json:fs.readFileSync(process.argv[2]||'examples/final.cheatsheet.json','utf8')})
console.log(await p.evaluate(()=>[doc.pages.length,targetCount(),alerts.length]))
console.time('cram')
console.log(await p.evaluate(async()=>{
 const originals=boxes().flatMap(b=>b.elements.map(e=>e.id)).sort().join()
 await actions['Auto-Cram']()
 if(!modal.open)throw Error('No proposal')
 let note=$('.cramNote').textContent
 actions['Apply layout']()
 if(boxes().flatMap(b=>b.elements.map(e=>e.id)).sort().join()!==originals)throw Error('Missing content')
 if(doc.pages.length>targetCount()||validate().some(([,m])=>!['Small heading','Below minimum font'].includes(m)))throw Error('Failed layout')
 return [note,layoutMetrics(alerts)]
}))
console.timeEnd('cram')
}finally{await b.close()}
})()
