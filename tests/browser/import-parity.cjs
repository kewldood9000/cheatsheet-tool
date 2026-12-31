const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {loadApp}=require('./static-app.cjs')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}

// Compare the exact native import result with a verified pre-extraction app
// checkpoint, with deterministic generated IDs and comparable hosted contexts.
;(async()=>{
 const reference=process.env.IMPORT_BASE_APP
 assert(reference&&fs.existsSync(path.join(reference,'index.html')),'Set IMPORT_BASE_APP to the verified native pre-import checkpoint')
 const browser=await pw.chromium.launch({channel:'chrome'})
 async function inspect(root){
  const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],prompts=[]
  try{
   await p.addInitScript(()=>{let n=0;Object.defineProperty(crypto,'randomUUID',{value:()=>`00000000-0000-4000-8000-${String(++n).padStart(12,'0')}`})})
   p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{prompts.push(d.message());await d.accept()})
   // Each native checkpoint must use its own fixture composition module.
   // A later fixture can reference adapter modules absent from the baseline.
   const load=root===reference?require(path.resolve(root,'tests/browser/static-app.cjs')).loadApp:loadApp
   await load(p,root)
   const results=await p.evaluate(async()=>{
    const output={}
    const text=(id,value)=>({id,type:'text',text:value})
    const legacy=(id,elementId,value)=>({schemaVersion:'1.0',document:{title:'Legacy'},topics:[{id,title:'Incoming',elements:[text(elementId,value)]}]})
    const grouped={schemaVersion:'2.0',document:{title:'Grouped',requestedPages:1},groups:[{id:'g',title:'Group',boxes:[{id:'b',title:'Foundation',foundation:true,x:12,y:12,w:240,h:70,elements:[{...text('e','First'),x:0,y:0,w:200}]}]}]}
    function reset(occupied=false,large=false){
     const p=fresh();p.pages.push(page())
     if(occupied){const b=box(),e=element('text');Object.assign(b,{id:'b',x:10,y:10,w:large?560:280,h:large?1036:120,locked:large});Object.assign(e,{id:'e',data:{...e.data,text:'Original',id:'e'}});b.elements.push(e);p.pages[0].boxes.push(b)}
     installFixture(p);selection=[];refresh()
    }
    async function capture(name,operation){
     let error=null;try{await operation()}catch(e){error=e.message}
     await ready();audit()
     output[name]={document:JSON.stringify(doc),warnings:JSON.stringify(alerts),status:$('#status').textContent,error,history:projectSession.history()}
    }
    reset();await capture('legacy replace',()=>applyImport(parse(JSON.stringify(samples[0])),'New document',{section:'Circuit'}))
    reset(true);await capture('selected page',()=>applyImport(legacy('b','e','Page'),'Selected page',{where:doc.pages[1].id}))
    reset(true);await capture('selected topic',()=>applyImport(legacy('b','e','More'),'Selected topic',{where:'b'}))
    reset(true);await capture('legacy update',()=>applyImport(legacy('b','e','Update'),'Update by ID'))
    reset(true,true);await capture('legacy append',()=>applyImport(legacy('b','e','Append'),'Append'))
    reset(true,true);await capture('legacy fill',()=>applyImport(legacy('b','e','Fill'),'Fill Empty Space'))
    reset();await capture('grouped replace',()=>applyImport(copy(grouped),'New document'))
    await capture('grouped update',()=>applyImport({schemaVersion:'2.0',groups:[{id:'g',title:'Group',boxes:[{id:'b',title:'Changed',elements:[text('e','Updated')]}]}]},'Update by ID'))
    reset(true,true);await capture('grouped append',()=>applyImport(copy(grouped),'Append'))
    reset(true,true);await capture('grouped fill',()=>applyImport(copy(grouped),'Fill Empty Space'))
    reset(true,true);await capture('locked update rejected',()=>applyImport(legacy('b','e','Locked'),'Update by ID'))
    return output
   })
   assert.deepEqual(errors,[]);return {results,prompts}
  }finally{await p.close()}
 }
 try{
  const prior=await inspect(reference),candidate=await inspect(process.cwd())
  for(const [name,result] of Object.entries(prior.results)){
   if(name==='locked update rejected')assert.match(result.error,/Locked/)
   else assert.equal(result.error,null,name+' reference import failed')
   assert.deepEqual(candidate.results[name],result,name+' changed')
  }
  assert.deepEqual(candidate.prompts,prior.prompts)
  console.log(JSON.stringify({browser:browser.version(),cases:Object.keys(prior.results),exactResultSha256:crypto.createHash('sha256').update(JSON.stringify(candidate)).digest('hex'),status:'pass'},null,2))
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
