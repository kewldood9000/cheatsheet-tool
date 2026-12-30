const {loadApp}=require('./tests/browser/static-app.cjs')
// Phase 2 regression: compare the same synthetic dense fixture with the
// Phase 1 app when PACK_BASE_APP is provided. No project files are written.
const assert=require('node:assert/strict'),path=require('node:path'),url=require('node:url'),fs=require('node:fs')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 async function open(root){
   const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[]
   p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
   await loadApp(p,root)
   return {p,errors}
 }
 async function dense(root,baseline){
   const {p,errors}=await open(root)
   try{
     const result=await p.evaluate(async baseline=>{
       const ok=(condition,msg)=>{if(!condition)throw Error(msg+' '+($('#working')?.textContent||''))}
       const draft=fresh();draft.pages.push(page(),page());draft.targetPages=2
       draft.layout={...layoutDefaults,columns:2,inside:1,columnGap:4,behavior:'Strict'}
       for(const [i,pg] of draft.pages.entries()){
         const a=fixtureQueries(draft).safe(pg),w=(a.w-4)/2,h=(a.h-11*2)/12
         for(let j=0;j<24;j++){
           const b=box(),e=element('text');b.title='Reference '+(24*i+j+1);e.data.text='Key concept and relationship';b.elements=[e]
           Object.assign(b,{x:a.x+(j%2)*(w+4),y:a.y+Math.floor(j/2)*(h+2),w,h});b.style.padding=1
           Object.assign(e,{x:0,y:0,w:w-4,h:25});pg.boxes.push(b)
         }
       }
       installFixture(draft);choose();await ready();ok(!validate().length,'Dense starting layout')
       const content=()=>layoutKey(boxes().map(b=>[b.id,b.title,b.elements.map(e=>[e.id,e.data])]).sort((a,b)=>a[0].localeCompare(b[0])))
       const type=()=>layoutKey([...layoutIndex(doc)].filter(([,r])=>r.kind!=='page').map(([id,r])=>[id,layoutPrintedPoints(r,doc)]).sort((a,b)=>a[0].localeCompare(b[0])))
       const payload=content(),sizes=type(),before=JSON.stringify(doc)
       if(!baseline){const pending=previewAutomatic('pack');modal.close();await pending;ok(JSON.stringify(doc)===before&&!modal.open,'Cancel mutated source')}
       const start=performance.now()
       await previewAutomatic('pack');const ms=Math.round(performance.now()-start)
       ok(proposal,'No dense Pack proposal');ok(JSON.stringify(doc)===before,'Preview mutated original')
       actions['Apply layout']();const counts=doc.pages.map(p=>p.boxes.length)
       ok(doc.pages.length===3&&doc.targetPages===2,'Pack altered allocated pages')
       ok(content()===payload&&type()===sizes,'Content or typography altered')
       ok(!validate().length,'Dense pack render issues')
       if(!baseline){ok(counts[2]===0&&counts[0]>24,'Failed to consolidate overflow');ok(counts.filter(Boolean).length<=2,'Too many occupied pages')}
       const packed=JSON.stringify(doc);actions.Undo();ok(JSON.stringify(doc)===before,'Undo');actions.Redo();ok(JSON.stringify(doc)===packed,'Redo')
       if(!baseline){await previewAutomatic('pack');ok(!proposal,'Repeated Pack did not converge');modal.close()}
       return {counts,ms,boxed:layoutMetrics([])['Boxed area']}
     },baseline)
     assert.deepEqual(errors,[]);return result
   }finally{await p.close()}
 }
 try{
   const result=await dense('.',false)
   if(process.env.PACK_BASE_APP){const baseline=await dense(process.env.PACK_BASE_APP,true);console.log('72-topic Phase 1:',baseline);assert(result.counts.filter(Boolean).length<baseline.counts.filter(Boolean).length)}
   console.log('72-topic Phase 2:',result)
   const {p,errors}=await open('.')
   try{
     console.log('Bundled 32-topic fixture:',await p.evaluate(async raw=>{
       await applyImport(parse(raw),'New document');choose();await ready()
       const ids=boxes().flatMap(b=>[b.id,...b.elements.map(e=>e.id)]).sort().join(),initial=doc.pages.length
       await previewAutomatic('pack');if(!proposal)throw Error('No bundled Pack proposal');actions['Apply layout']()
       const counts=doc.pages.map(p=>p.boxes.length)
       if(doc.pages.length!==initial||counts.slice(2).some(Boolean)||!counts[0]||!counts[1]||validate().length||ids!==boxes().flatMap(b=>[b.id,...b.elements.map(e=>e.id)]).sort().join())throw Error('Bundled fixture failed to consolidate into consecutive leading pages: '+counts)
       return {counts,boxed:layoutMetrics([])['Boxed area']}
     },fs.readFileSync('examples/final.cheatsheet.json','utf8')))
     console.log(await p.evaluate(async()=>{
       const ok=(x,m)=>{if(!x)throw Error(m+' '+($('#working')?.textContent||''))}
       const apply=async(group)=>{const old=JSON.stringify(doc);await previewAutomatic('pack',undefined,group);ok(proposal,'No Pack proposal');ok(JSON.stringify(doc)===old,'Preview mutated source');actions['Apply layout']();ok(!validate().length,'Render issues '+JSON.stringify(validate()))}
       // A one-column topic must preserve authored table percentages and the
       // explicit image width/ratio even while its children and frame reflow.
       let draft=fresh();draft.pages.push(page());draft.layout={...layoutDefaults,columns:2,behavior:'Flexible',span:true}
       const [p1,p2]=draft.pages,a=fixtureQueries(draft).safe(p1),b=box(),lockedBox=box(),t=element('table'),img=element('image'),formula=element('formula')
       const canvas=document.createElement('canvas');canvas.width=240;canvas.height=100;const ctx=canvas.getContext('2d');ctx.fillStyle='#999';ctx.fillRect(0,0,240,100)
       p1.boxes.push(b);p2.boxes.push(lockedBox);b.title='Media and table';b.elements=[t,img,formula];b.w=a.w;b.h=600;b.x=a.x;b.y=a.y
       t.data.headers=['Name','Value'];t.data.rows=[['R','100'],['C','10']];t.data.widths=[36,64];t.w=310
       img.data.src=canvas.toDataURL();img.data.ratio=2.4;img.w=240;img.imageMode='Contain'
       formula.data.latex='\\frac{1}{1+sRC}+\\frac{1}{1+sL/R}+\\frac{1}{1+s^2LC}';formula.w=310
       let y=0;for(const e of b.elements){e.x=0;e.y=y;e.h=measure(e,style(e,draft),draft).h;y+=e.h+8}
       lockedBox.title='Pinned';lockedBox.elements=[element('text')];lockedBox.x=fixtureQueries(draft).safe(p2).x;lockedBox.y=fixtureQueries(draft).safe(p2).y;lockedBox.w=200;lockedBox.h=100;Object.assign(lockedBox.elements[0],{x:0,y:0,w:180,h:40});lockedBox.positionLock=true
       installFixture(draft);choose();await ready();ok(!validate().length,'Media fixture starting state')
       const preserved=layoutKey(find(lockedBox.id)),media=layoutKey([find(img.id).w,find(img.id).h,find(img.id).data]),widths=layoutKey(find(t.id).data.widths),other=layoutKey(doc.pages[1])
       choose(b);await apply();ok(layoutKey(find(lockedBox.id))===preserved&&layoutKey(doc.pages[1])===other,'Scoped Pack touched other page');ok(layoutKey([find(img.id).w,find(img.id).h,find(img.id).data])===media,'Media dimensions changed');ok(layoutKey(find(t.id).data.widths)===widths,'Custom table widths changed')
       ok(find(b.id).h<600,'Did not tighten outer frame')
       // A strict grid, explicit internal two-column arrangement, and a wide
       // equation: try full-width child fallback instead of shrinking type.
       draft=fresh();draft.layout={...layoutDefaults,columns:1,inside:2,behavior:'Strict',columnGap:5}
       const pg=draft.pages[0],r=fixtureQueries(draft).safe(pg),topic=box(),long=element('formula'),text=element('text')
       topic.title='Wide expression';topic.elements=[long,text];pg.boxes.push(topic)
       Object.assign(topic,{x:r.x,y:r.y,w:r.w,h:400});topic.style.padding=1
       long.data.latex='x+'.repeat(55)+'z';text.data.text='Short explanation'
       Object.assign(long,{x:0,y:0,w:r.w-4,h:50});Object.assign(text,{x:0,y:60,w:200,h:30})
       installFixture(draft);choose();await ready();ok(!validate().length,'Wide equation initial fixture')
       const type=layoutKey(layoutPrintedPoints(layoutIndex(doc).get(long.id),doc))
       const measured=layoutMeasureOne({...long,w:(r.w-4)/2},style(find(long.id)));ok(measured.wide,'Formula must require full-width fallback')
       await apply();ok(find(long.id).w>r.w/2&&layoutKey(layoutPrintedPoints(layoutIndex(doc).get(long.id),doc))===type,'Equation fallback changed font')
       ok(find(topic.id).h<400,'Failed to reflow wide equation')
       // Impossible geometry must not create a destructive proposal.
       editFixture(d=>fixtureQueries(d).find(long.id).data.latex+='+'+'x+'.repeat(300)+'z');refresh();choose()
       const saved=JSON.stringify(doc);await previewAutomatic('pack');ok(!proposal&&JSON.stringify(doc)===saved&&/No collision-free/.test($('#working').textContent),'Infeasible equation was not rejected');modal.close()
       // Manual document mode preserves authored topic widths even though
       // unpinned contents may be tightened and the topic can be moved.
       draft=fresh();draft.mode='Manual';const manual=box(),para=element('text');draft.pages[0].boxes.push(manual)
       manual.title='Manual width';manual.elements=[para];const bounds=fixtureQueries(draft).safe(draft.pages[0]);Object.assign(manual,{x:bounds.x,y:bounds.y,w:321,h:200});Object.assign(para,{x:0,y:0,w:280,h:35})
       installFixture(draft);choose();await ready();await apply();ok(find(manual.id).w===321&&find(manual.id).h<200,'Manual-width behavior')
       return 'Authored media/table sizes, scoped/locked preservation, strict wide-equation fallback and atomic failure passed'
     }))
     assert.deepEqual(errors,[])
   }finally{await p.close()}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
