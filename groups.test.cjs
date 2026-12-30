const {loadApp}=require('./tests/browser/static-app.cjs')
const fs=require('fs'),path=require('path'),assert=require('assert')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({viewport:{width:1400,height:950}}),errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 await loadApp(p)
 const [sample,schema]=await p.evaluate(()=>{
 const prompt=makePrompt({'Study source':directMode})
 return [JSON.parse(prompt.split('Example valid file:\n')[1].split('\n')[0]),schema2()]
 })
 fs.writeFileSync('examples/op-amps.groups.json',JSON.stringify(sample,null,2))
 fs.writeFileSync('groups.schema.json',JSON.stringify(schema,null,2))
 await p.evaluate(async a=>{await applyImport(parse(JSON.stringify(a)),'New document')},sample)
 
 assert.equal(await p.locator('#pages table th').count(),0)
 assert.equal(await p.locator('#pages table tr').count(),3)
 assert(await p.locator('#pages .groupLine').count()>0)
 assert(await p.evaluate(()=>!alerts.length&&find('method').x===193&&find('overview').x===12&&find('symbols').w===182))
 const exported=await p.evaluate(()=>groupExport())
 await p.evaluate(async a=>{await applyImport(parse(JSON.stringify(a)),'New document')},exported)
 assert.deepStrictEqual(await p.evaluate(()=>groupExport()),exported)
 await p.evaluate(()=>{choose(find('overview'));actions['Select group']()})
 assert.equal(await p.evaluate(()=>selection.length),3)
 await p.evaluate(async()=>{
 const before=JSON.stringify(find('overview'))
 const patch={schemaVersion:'2.0',groups:[{id:'amplifiers',title:'Amplifiers',boxes:[{id:'inv',title:'Inverting',label:'B3',elements:[{id:'gain',type:'formula',latex:'y=-x'}]}]}]}
 await applyImport(patch,'Update by ID')
 if(find('gain').data.latex!=='y=-x'||find('inv').label!=='B3'||JSON.stringify(find('overview'))!==before)throw Error('unexpected update')
 actions.Undo()
 const bad=copy(patch);bad.groups[0].boxes[0].id='noninv'
 await applyImport(bad,'Update by ID').then(()=>{throw Error('accepted wrong parent')},()=>{})
 editFixture(d=>{const b=fixtureQueries(d).find('overview');b.positionLock=true;b.sizeLock=true})
 const original=JSON.stringify(find('overview'))
 editFixture(d=>pack(fixtureQueries(d).boxes(),d.pages,true,false,false,d))
 if(JSON.stringify(find('overview'))!==original)throw Error('lock changed')
 draw()
 autoFill({...fillDefaults,goal:30})
 if(JSON.stringify(find('overview'))!==original)throw Error('Auto-Fill moved locked foundation')
 editFixture(d=>{d.pages.push(page());d.targetPages=1;const last=d.pages[0].boxes.pop();d.pages[1].boxes.push(last)});draw()
 cram();draw()
 if(doc.pages.length!==1||JSON.stringify(find('overview'))!==original||boxes().some(b=>b.groupId!=='amplifiers'))throw Error('Auto-Cram changed hierarchy or lock')
 editFixture(d=>fixtureQueries(d).find('gain').data.latex='x+y+'.repeat(30)+'z');refresh()
 if(!alerts.some(([id,m])=>id==='gain'&&m.includes('Formula overflow')))throw Error('no formula warning')
 if(getComputedStyle($('.katex',node(find('gain')))).whiteSpace!=='nowrap')throw Error('wrap')
 })
 await p.evaluate(async a=>{await applyImport(a,'New document');openPaperPreview()},exported)
 assert.equal(await p.locator('#pages .groupLine').count(),await p.locator('#proofPages .groupLine').count())
 await p.keyboard.press('Escape')
 const pdf=await p.pdf({path:path.join(process.env.TEMP,'grouped.pdf'),preferCSSPageSize:true,printBackground:true})
 let api
 try{api=require.resolve('pdfjs-dist/legacy/build/pdf.mjs')}catch{api=path.resolve(process.execPath,'../../../node/node_modules/pdfjs-dist/legacy/build/pdf.mjs')}
 const reader=await import(require('url').pathToFileURL(api).href)
 const parsed=await reader.getDocument({data:new Uint8Array(pdf),disableFontFace:true}).promise
 assert.equal(parsed.numPages,1)
 const lines=(await (await parsed.getPage(1)).getTextContent()).items.map(t=>t.str).join(' ')
 assert(lines.includes('Op-Amps')&&lines.includes('Variables')&&lines.includes('Non-inverting'))
 await parsed.destroy()
 assert.deepStrictEqual(errors,[])
 console.log('Grouped layout checks passed')
 }finally{await browser.close()}
})()
