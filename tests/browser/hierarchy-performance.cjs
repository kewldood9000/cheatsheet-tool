// Repeated measured search on the same physical source and authorized IDs.
// Historical source represents leaves as flat groups because it cannot read
// parentId; the candidate receives those leaves inside a four-level hierarchy.
const {loadApp}=require('./static-app.cjs')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const reference=process.env.AUTO_BASE_APP
 assert(reference&&fs.existsSync(path.join(reference,'index.html')),'Set AUTO_BASE_APP to the post-DDD baseline')
 const repeats=3,raw=JSON.parse(fs.readFileSync('examples/final.project.json','utf8'))
 const browser=await pw.chromium.launch({channel:'chrome'})
 async function benchmark(root,nested){
  const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[]
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
  try{
   await loadApp(p,root)
   return await p.evaluate(async({raw,nested,repeats})=>{
    const ok=(v,m)=>{if(!v)throw Error(m)},rows=[]
    const fixture=n=>{
     const d=copy(raw);d.groups=[]
     d.pages=Array.from({length:n/8},(_,i)=>{
      const p=copy(raw.pages[i%raw.pages.length]);p.id='benchPage'+i
      const root='root'+Math.floor(i/2),family='family'+i
      const add=(id,parentId)=>{if(!d.groups.some(g=>g.id===id))d.groups.push({id,title:id,...(parentId&&nested?{parentId}:{})})}
      if(nested){add(root);add(family,root)}
      p.boxes.forEach((b,j)=>{
       const type=family+'type'+Math.floor(j/4),leaf=type+'variation'+Math.floor(j/2)
       if(nested)add(type,family);add(leaf,type)
       b.id='benchBox'+i+'_'+j;b.groupId=leaf;delete b.foundation;b.locked=i===0&&j===0
       if(nested){b.logicalOrder=j;b.methodIds=['method-'+i+'-'+j]}
       b.elements.forEach((e,k)=>{e.id='benchElement'+i+'_'+j+'_'+k;e.data.id=e.id})
      });return p
     });delete d.targetPages;return checkProject(d)
    }
    const median=a=>Math.round(a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)]*10)/10
    const semantic=d=>layoutKey(d.pages.flatMap(p=>p.boxes).map(b=>[b.id,b.title,b.groupId,b.methodIds,b.elements.map(e=>[e.id,layoutWithout(e.data,'widths')])]).sort((a,b)=>a[0].localeCompare(b[0])))
    const points=()=>Object.fromEntries(['text','formula'].map(k=>[k,Math.round(sum([...layoutIndex(doc).values()].flatMap(r=>layoutTypeChannels(r,doc)).filter(ch=>ch.category===k).map(ch=>ch.points))*100)/100]))
    for(const [n,scoped,mode] of [[32,false,'pack'],[96,false,'pack'],[32,true,'pack'],[32,true,'cram'],[32,true,'fill']]){
     const original=fixture(n),ids=original.pages.slice(0,2).flatMap(p=>p.boxes.map(b=>b.id)),times=[]
     let metrics
     for(let repeat=0;repeat<repeats;repeat++){
      installFixture(copy(original));selection=[];draw();await ready();ok(!validate().length,'Invalid hierarchy source')
      const before=copy(doc),draft=copy(doc),key=semantic(before)
      const scope=autoScope(scoped?(nested?'branch':'selected'):'document',scoped?(nested?['root0']:ids):[],draft)
      if(scoped)scope.pages=draft.pages
      const opts={...autoOptions(draft),target:draft.pages.length,boost:2,...(scoped?{group:'root0'}:{})},contract=layoutContract(before,scope,mode,opts),warnings=validate()
      const t=performance.now(),gen=searchLayout(scope,mode,opts,warnings,draft);let r;do{r=gen.next()}while(!r.done);times.push(performance.now()-t)
      ok(JSON.stringify(doc)===JSON.stringify(before),'Preview mutated committed source')
      draw(draft);validateAutomatic(scope,mode,opts,contract,warnings,draft);installFixture(draft);draw();await ready()
      ok(semantic(doc)===key&&!validate().length,'Loss of semantic content or geometry')
      const protectedIds=new Set([ids[0],...(scoped?before.pages.slice(2).flatMap(p=>p.boxes.map(b=>b.id)):[])])
      const physical=d=>d.pages.flatMap(p=>p.boxes.filter(b=>protectedIds.has(b.id)).map(b=>[p.id,b])).sort((a,b)=>a[1].id.localeCompare(b[1].id))
      ok(JSON.stringify(physical(doc))===JSON.stringify(physical(before)),'Outside scope or locked record modified')
      const sp=layoutDocumentSpace(doc.pages,{rendered:true})
      metrics={used:sp.used,printed:Math.round(10000*sp.content/sp.usable)/100,points:points(),scopeTopics:scope.topics.length,note:r.value}
     }
     rows.push({topics:n,scoped,mode,...metrics,medianMs:median(times)})
    }
    return rows
   },{raw,nested,repeats})
  }finally{assert.deepEqual(errors,[]);await p.close()}
 }
 try{
  const before=await benchmark(reference,false),after=await benchmark('.',true)
  for(const [i,b] of before.entries()){
   const a=after[i];assert.equal(a.scopeTopics,b.scopeTopics,'Authorized topic count changed')
   if(a.mode==='pack')assert.deepEqual(a.points,b.points,'Pack altered printed type totals')
  }
  console.log(JSON.stringify({status:'pass',repeats,baseline:'flat leaf groups',candidate:'four-level hierarchy',before,after},null,2))
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
