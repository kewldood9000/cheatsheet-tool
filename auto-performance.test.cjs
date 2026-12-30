const {loadApp}=require('./tests/browser/static-app.cjs')
// Search-only benchmark on the bundled engineering content: 8, 32 and 96
// topics. Compare Phase 4 and Phase 5 with AUTO_BASE_APP, optionally repeat
// via AUTO_BENCH_REPEATS. Timings are observations, not flaky pass thresholds.
const assert=require('node:assert/strict'),path=require('node:path'),url=require('node:url'),fs=require('node:fs')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'}),raw=JSON.parse(fs.readFileSync('examples/final.project.json','utf8')),repeats=Math.max(1,Math.min(5,Number(process.env.AUTO_BENCH_REPEATS)||1))
 async function benchmark(root){
   const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[]
   p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
   try{
     await loadApp(p,root)
     return await p.evaluate(async({raw,repeats})=>{
       const ok=(v,m)=>{if(!v)throw Error(m)}
       const content=()=>layoutKey(boxes().map(b=>[b.id,b.title,b.elements.map(e=>[e.id,layoutWithout(e.data,'widths')])]).sort((a,b)=>a[0].localeCompare(b[0])))
       const type=()=>Object.fromEntries(['text','formula'].map(k=>[k,Math.round(sum([...layoutIndex(doc).values()].flatMap(r=>layoutTypeChannels(r,doc)).filter(ch=>ch.category===k).map(ch=>ch.points))*100)/100]))
       const stats=()=>{const s=layoutDocumentSpace(doc.pages,{rendered:true});return {pages:doc.pages.length,used:s.used,boxed:Math.round(10000*s.boxed/s.usable)/100,printed:Math.round(10000*s.content/s.usable)/100,points:type()}}
       const fixture=n=>{
         const d=copy(raw);d.pages=Array.from({length:n/8},(_,i)=>{
           const p=copy(raw.pages[i%raw.pages.length]);p.id='benchPage'+i
           p.boxes.forEach((b,j)=>{b.id='benchBox'+i+'_'+j;b.elements.forEach((e,k)=>{e.id='benchElement'+i+'_'+j+'_'+k;e.data.id=e.id})});return p
         });delete d.targetPages;return checkProject(d)
       }
       const rows=[],create=createLayoutMeasurements
       let session;createLayoutMeasurements=(...args)=>{session=create(...args);return session}
       try{
         for(const n of [8,32,96]){
           const initial=fixture(n),target=Math.max(1,initial.pages.length/4),timings={}
           let quality
           for(let repeat=0;repeat<repeats;repeat++){
             const reset=async()=>{installFixture(copy(initial));selection=[];draw();await ready();ok(!validate().length,'Invalid benchmark source')}
             const run=async(mode,goal)=>{
               const before=copy(doc),draft=ownedFixtureRuntime?copy(doc):doc,authorized=autoScope('document',[],draft),warnings=validate(),opts={...autoOptions(draft),target:goal,boost:2},contract=layoutContract(before,authorized,mode,opts),key=content()
               const start=performance.now(),gen=searchLayout(authorized,mode,opts,warnings,draft);let r;do{r=gen.next()}while(!r.done)
               const elapsed=performance.now()-start
               if(ownedFixtureRuntime){ok(JSON.stringify(doc)===JSON.stringify(before),'Search changed committed source');draw(draft);validateAutomatic(authorized,mode,opts,contract,warnings,draft);installFixture(draft)}
               draw();validateAutomatic(authorized,mode,opts,contract,warnings)
               ok(content()===key&&!validate().length,'Benchmark lost content or render validity: '+mode)
               const measures={requests:session.requests,measured:session.measured,hits:session.hits,typesets:session.rendered??session.measured,markupHits:session.markupHits??0}
               ;(timings[mode]??=[]).push(elapsed)
               return {...stats(),...measures,note:r.value}
             }
             await reset();const pack=await run('pack',target)
             // Cram starts from the full allocated source, not the already
             // packed result, so the timing exercises its reflow search.
             await reset();const cram=await run('cram',target),fill=await run('fill',target)
             ok(cram.pages===target&&fill.pages===target,'Target allocation changed')
             quality={pack,cram,fill}
           }
           const median=xs=>{const sorted=xs.slice().sort((a,b)=>a-b);return Math.round(sorted[Math.floor(sorted.length/2)]*10)/10}
           rows.push({topics:n,elements:n*6,target,...Object.fromEntries(Object.entries(quality).map(([k,v])=>[k,{...v,ms:median(timings[k])}]))})
         }
       }finally{createLayoutMeasurements=create}
       return rows
     },{raw,repeats})
   }finally{assert.deepEqual(errors,[]);await p.close()}
 }
 try{
   const before=process.env.AUTO_BASE_APP?await benchmark(process.env.AUTO_BASE_APP):null,after=await benchmark('.')
   if(before){
     for(const [i,b] of before.entries()){
       const a=after[i]
       assert(a.pack.used<=b.pack.used&&a.pack.boxed<=b.pack.boxed+.01,'Pack quality regression')
       for(const k of ['text','formula'])assert(a.cram.points[k]>=b.cram.points[k]-.01&&a.fill.points[k]>=b.fill.points[k]-.01,'Typography quality regression '+k)
       assert(a.fill.printed>=b.fill.printed-.01,'Printed coverage regression')
     }
     console.log('Phase 4 baseline:',JSON.stringify(before,null,2))
   }
   console.log('Phase 5 candidate:',JSON.stringify(after,null,2))
   console.log('Benchmark quality, content identity and geometry passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
