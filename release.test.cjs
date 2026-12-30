const {loadApp}=require('./tests/browser/static-app.cjs')
// Compare bundled legacy, grouped and native project fixtures against the
// previously accepted build. Both app directories are read-only inputs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),url=require('node:url')
const modules=path.resolve(process.execPath,'../../../node/node_modules')
function resolve(name){try{return require.resolve(name)}catch{return require.resolve(path.join(modules,name))}}
;(async()=>{
 const reference=process.env.RELEASE_BASE_APP
 assert(reference&&fs.existsSync(path.join(reference,'index.html')),'Set RELEASE_BASE_APP to the previous app root')
 const pdfjs=await import(url.pathToFileURL(resolve('pdfjs-dist/legacy/build/pdf.mjs')).href)
 const browser=await require(resolve('playwright')).chromium.launch({channel:'chrome'})
 const results=[]
 try{
 const fixtures=fs.readdirSync('examples').filter(n=>/\.(project|cheatsheet|groups)\.json$/.test(n))
 for(const name of fixtures){
   const raw=fs.readFileSync(path.join('examples',name),'utf8')
   async function inspect(root){
     const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1})
     const errors=[]
     p.on('pageerror',e=>errors.push(e.message))
     p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
     try{
       await p.addInitScript(()=>{let i=0;Object.defineProperty(crypto,'randomUUID',{value:()=> '10000000-0000-4000-8000-'+String(++i).padStart(12,'0')})})
       await loadApp(p,root)
       const content=await p.evaluate(async({raw,native})=>{
 if(native){installFixture(checkProject(JSON.parse(raw)));selection=[];refresh()}
         else await applyImport(parse(raw),'New document')
         choose();await ready()
         return {size:[doc.width,doc.height],pages:doc.pages.length,topics:boxes().length,elements:boxes().flatMap(b=>b.elements).length,
           issues:validate().map(([,message])=>message),render:all('#pages .page,#pages .box,#pages .el').map(n=>[n.className,n.style.cssText,n.innerText])}
       },{raw,native:name.endsWith('.project.json')})
       const pdf=await pdfjs.getDocument({data:new Uint8Array(await p.pdf({preferCSSPageSize:true,printBackground:true})),disableFontFace:true}).promise
       const output=[]
       try{
         assert.equal(pdf.numPages,content.pages)
         for(let i=1;i<=pdf.numPages;i++){
           const pg=await pdf.getPage(i),items=(await pg.getTextContent()).items
           assert(Math.abs(pg.view[2]-content.size[0]*72)<1&&Math.abs(pg.view[3]-content.size[1]*72)<1)
           output.push({size:pg.view,text:items.map(t=>[t.str,t.transform,t.width,t.height])})
         }
       }finally{await pdf.destroy()}
       assert.deepEqual(errors,[],name)
       return {content,output}
     }finally{await p.close()}
   }
   const original=await inspect(reference),candidate=await inspect('.')
   assert.deepEqual(candidate,original,name+' renderer or PDF regression')
   const {pages,topics,elements,issues}=candidate.content
   results.push({name,pages,topics,elements,issues:issues.length})
   console.log(name,pages+' pages',topics+' topics',elements+' elements: exact renderer and PDF text/geometry parity')
 }
 if(process.env.OUTDIR)fs.writeFileSync(path.join(process.env.OUTDIR,'compatibility-results.json'),JSON.stringify(results,null,2))
 console.log(fixtures.length,'fixture comparisons passed')
 }finally{await browser.close()}
})()
