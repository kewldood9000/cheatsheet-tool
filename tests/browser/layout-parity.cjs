const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {loadApp}=require('./static-app.cjs')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const reference=process.env.LAYOUT_BASE_APP
 assert(reference&&fs.existsSync(path.join(reference,'index.html')),'Set LAYOUT_BASE_APP to the verified baseline app root')
 const raw=JSON.parse(fs.readFileSync('examples/final.project.json','utf8'))
 const browser=await pw.chromium.launch({channel:'chrome'})
 async function inspect(root,isCandidate){
  const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  try{
   await loadApp(p,root)
   const result=await p.evaluate(async({raw,isCandidate})=>{
    const source=copy(raw);source.pages=source.pages.slice(0,2);delete source.targetPages
    const reset=async()=>{installFixture(checkProject(copy(source)));selection=[];refresh();await ready()}
    await reset()
    const measurements=[],session=createLayoutMeasurements(true)
    for(const b of boxes()){
     const s=style(b)
     for(const w of [b.w-2*s.border,Math.max(20,b.w/2)])measurements.push({o:b,s,w,head:true})
     for(const e of b.elements){
      const s=style(e)
      for(const w of [e.w,e.w*.6])for(const scale of [s.scale,s.scale*.8])measurements.push({o:{...e,w},s:{...s,scale},w})
     }
    }
    for(const _ of layoutMeasureBatch(measurements,session)){}
    const rows=measurements.map(({h,widthOverflow,formulaOverflow,invalid,wide})=>[h,widthOverflow,formulaOverflow,invalid,wide])
    const outputs={}
    for(const mode of ['pack','cram','fill','fit']){
     await reset()
     const draft=ownedFixtureRuntime?copy(doc):doc,warnings=validate(),scope=autoScope('document',[],draft),opts={...autoOptions(draft),target:mode==='cram'?1:doc.pages.length}
     const contract=layoutContract(copy(doc),scope,mode,opts)
     const gen=searchLayout(scope,mode,opts,warnings,draft);let r;do{r=gen.next()}while(!r.done)
     if(ownedFixtureRuntime){draw(draft);validateAutomatic(scope,mode,opts,contract,warnings,draft);installFixture(draft)}
     draw();validateAutomatic(scope,mode,opts,contract,warnings)
     outputs[mode]={document:copy(doc),warnings:validate(),points:[...layoutIndex(doc)].map(([id,r])=>[id,layoutPrintedPoints(r,doc)])}
    }
    if(isCandidate){
     await reset()
     const committed=doc,before=JSON.stringify(doc),draft=copy(doc)
     draft.adjustments={text:1,formula:1};draft.style.body+=.5
     const draftScope=autoScope('document',[],draft),opts={...autoOptions(draft),boost:2}
     const run=searchLayout(draftScope,'fill',opts,[],draft)
     let r
     do{r=run.next();if(doc!==committed||JSON.stringify(doc)!==before)throw Error('Search touched the committed source')}while(!r.done)
     const {createBrowserMeasurements}=await import('./src/infrastructure/measurement/browser.mjs')
     const adapter=createBrowserMeasurements({host:$('#measure'),head,content,boxMarkup,rootForPage:p=>node(p),scaleForPage:()=>zoom})
     const target=draft.pages[0].boxes[0].elements[0],st={...draft.style,...draft.pages[0].style,...draft.pages[0].boxes[0].style,...target.style}
     const result=adapter.measureOne(draft,target,st)
     // Explicit same-project measurement and independently constructed browser
     // adapter must match without replacing the mounted committed project.
     const same=layoutMeasureOne(target,st,false,target.w,draft)
     if(result.h!==same.h||result.wide!==same.wide||JSON.stringify(doc)!==before)throw Error('Candidate measurement context mismatch')
    }
    return {rows,outputs}
   },{raw,isCandidate})
   assert.deepEqual(errors,[]);return result
  }finally{await p.close()}
 }
 try{
  const original=await inspect(reference,false),candidate=await inspect(process.cwd(),true)
  assert.deepEqual(candidate.rows,original.rows,'Exact measurement fixture regression')
  for(const mode of Object.keys(original.outputs))assert.deepEqual(candidate.outputs[mode],original.outputs[mode],mode+' exact proposal regression')
  console.log(candidate.rows.length+' exact measurement rows; 4 exact optimizer outputs; isolated browser draft and explicit renderer context passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
