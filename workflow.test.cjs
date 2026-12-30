const {loadApp}=require('./tests/browser/static-app.cjs')
// Run with no argument for the public fixtures, or pass a local dense JSON file.
// PDFs and document contents stay in memory. Only aggregate counts are printed.
const path=require('path'),assert=require('node:assert/strict'),url=require('url'),fs=require('fs')
const modules=path.resolve(process.execPath,'../../../node/node_modules')
function resolve(name){try{return require.resolve(name)}catch{return require.resolve(path.join(modules,name))}}
;(async()=>{
 const pdfjs=await import(url.pathToFileURL(resolve('pdfjs-dist/legacy/build/pdf.mjs')).href)
 const browser=await require(resolve('playwright')).chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 await loadApp(p)
 const load=async file=>p.evaluate(async raw=>{
 await applyImport(parse(raw),'New document')
 choose()
 await ready()
 window.contentSnapshot=()=>JSON.stringify(boxes().map(b=>[b.id,b.title,b.groupId,b.elements.map(e=>{
 const {widths,...data}=e.data
 return [e.id,data]
 })]).sort((a,b)=>a[0].localeCompare(b[0])))
 window.unchanged=contentSnapshot()
 },fs.readFileSync(file,'utf8'))
 const run=async(mode,target)=>p.evaluate(async({mode,target})=>{
 const before=JSON.stringify(doc),oldSel=selection.join()
 await previewAutomatic(mode,target)
 if(JSON.stringify(doc)!==before)throw Error('Preview changed the live sheet')
 const note=$('#working')?.textContent
 if(!proposal){
 modal.close()
 if(!/already|No safe expansion|No smaller/i.test(note))throw Error(mode+' failed: '+note)
 }else{
 $('[data-cmd="Apply layout"]',modal).click()
 const applied=JSON.stringify(doc)
 actions.Undo()
 if(JSON.stringify(doc)!==before)throw Error('Undo mismatch')
 actions.Redo()
 if(JSON.stringify(doc)!==applied)throw Error('Redo mismatch')
 }
 if(contentSnapshot()!==unchanged||selection.join()!==oldSel)throw Error('Lost content, order or selection')
 if(validate().length)throw Error('Invalid render after '+mode+' '+validate().length)
 return [mode,doc.pages.length,boxes().length,boxes().flatMap(b=>b.elements).length,layoutMetrics(alerts)['Boxed area']]
 },{mode,target})
 async function verifyPDF(){
 const meta=await p.evaluate(async()=>{
 await ready()
 const original=JSON.stringify(doc)
 installFixture(checkProject(JSON.parse(original)));refresh()
 if(contentSnapshot()!==unchanged||validate().length)throw Error('Native project restore mismatch')
 return {w:72*doc.width,h:72*doc.height,pages:doc.pages.map(pg=>pg.boxes.map(b=>$('.head',node(b)).innerText))}
 })
 const pdf=await pdfjs.getDocument({data:new Uint8Array(await p.pdf({preferCSSPageSize:true,printBackground:true})),disableFontFace:true}).promise
 assert.equal(pdf.numPages,meta.pages.length)
 const norm=s=>s.normalize('NFKC').replace(/[^a-zA-Z0-9]/g,'').toLowerCase()
 for(const [i,titles] of meta.pages.entries()){
 const page=await pdf.getPage(i+1)
 assert(Math.abs(page.view[2]-meta.w)<1&&Math.abs(page.view[3]-meta.h)<1)
 const text=await page.getTextContent(),printed=norm(text.items.map(x=>x.str).join(''))
 const missing=titles.filter(t=>!printed.includes(norm(t)))
 assert.equal(missing.length,0,'Missing printed headings on page '+(i+1))
 }
 console.log('Verified PDF size, page count and headings:',pdf.numPages,meta.pages.flat().length)
 await pdf.destroy()
 }
 await load('examples/final.cheatsheet.json')
 console.log(await run('pack'),await run('cram',2),await run('fill'))
 await verifyPDF()
 await load('examples/op-amps.groups.json')
 console.log(await run('pack'))
 await p.evaluate(async()=>{
 const old=JSON.stringify(boxes())
 await applyImport(parse(JSON.stringify({schemaVersion:'1.0',topics:[{id:'filter',title:'Filter',elements:[{type:'formula',id:'cutoff',latex:'f_c=1/(2\\pi RC)'}]}]})),'Fill Empty Space')
 if(JSON.stringify(boxes().filter(b=>b.id!=='filter'))!==old)throw Error('Imported content displaced originals')
 unchanged=contentSnapshot()
 choose()
 })
 console.log(await run('fill'))
 await verifyPDF()
 if(process.argv[2]){
 await load(process.argv[2])
 console.log(await run('pack'),await run('fill'))
 await verifyPDF()
 }
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
