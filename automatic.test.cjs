const {loadApp}=require('./tests/browser/static-app.cjs')
const path=require('path'),assert=require('node:assert/strict')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 await loadApp(p)
 console.log(await p.evaluate(async()=>{
 const assert=(ok,msg)=>{if(!ok)throw Error(msg+' '+($('#working')?.textContent||''))}
 const contentKey=()=>JSON.stringify(boxes().map(b=>[b.id,b.title,b.elements.map(e=>{
 const {widths,...data}=e.data;return [e.id,data]
 })]).sort((a,b)=>a[0].localeCompare(b[0])))
 const apply=async(mode,settings={})=>{
 const old=JSON.stringify(doc),ids=contentKey(),sel=selection.join()
 if(mode==='fill'||mode==='cram'){
 actions[mode==='fill'?'Auto-Fill':'Fit limits']()
 for(const [key,v] of Object.entries(settings)){
 const n=$('[data-key="'+key+'"]',modal)
 if(n.type==='checkbox')n.checked=v;else n.value=v
 }
 await actions['Preview '+mode]()
 }else await actions['Auto-Pack']()
 assert(JSON.stringify(doc)===old&&selection.join()===sel,'Review mutated original')
 assert(proposal,'No '+mode+' proposal')
 $('[data-cmd="Apply layout"]',modal).click()
 assert(contentKey()===ids&&selection.join()===sel,'Changed content or selection')
 assert(!validate().length,mode+JSON.stringify(validate().slice(0,3)))
 }
 const sample=copy(engineeringExample)
 sample.document.requestedPages=2
 await applyImport(sample,'New document')
 const id='inv'
 const other=()=>JSON.stringify(boxes().filter(b=>b.id!==id))
 const original=other()
 editFixture(d=>fixtureQueries(d).find(id).h+=40);choose(find(id))
 const h=selected().h
 await apply('pack')
 assert(selected().h<h&&original===other(),'Sub-box boundary')
 const sub=JSON.stringify(doc)
 await actions['Auto-Pack']()
 assert(!proposal&&JSON.stringify(doc)===sub,'Repeated pack')
 modal.close()
 const p2=JSON.stringify(doc.pages[1])
 choose(doc.pages[0]);const before=sum(boxes().map(b=>b.w*b.h))
 await apply('pack')
 assert(sum(boxes().map(b=>b.w*b.h))<before&&adjustment().text===0,'No geometry improvement')
 assert(p2===JSON.stringify(doc.pages[1]),'Page isolation')
 await apply('fill',{boost:.5})
 assert(p2===JSON.stringify(doc.pages[1]),'Local fill leaked')
 const filled=JSON.stringify(doc)
 await actions['Auto-Cram']()
 assert(!proposal&&JSON.stringify(doc)===filled,'Already-fitting Cram')
 modal.close()
 installFixture(fresh())
 const data=copy(samples[2])
 await applyImport(parse(JSON.stringify(data)),'New document')
 // Use three occupied pages. The third is partially occupied.
 editFixture(d=>{
 const list=fixtureQueries(d).boxes()
 d.pages.length=3
 delete d.targetPages
 for(const [i,pg] of d.pages.entries()){
 const a=fixtureQueries(d).safe(pg)
 pg.boxes=list.slice(i*12,i*12+12)
 pg.boxes.forEach((b,j)=>{
 b.style.padding=1
 Object.assign(b,{x:a.x+j%2*a.w/2,y:a.y+Math.floor(j/2)*a.h/6,w:a.w/2,h:a.h/6})
 })
 }})
 choose()
 assert(!alerts.length,'Initial three-page layout '+JSON.stringify(alerts.slice(0,3)))
 const first=copy(doc)
 await apply('cram',{target:2})
 assert(doc.pages.length===2&&adjustment().text===0,'Cram allocation')
 const compressed=JSON.stringify(doc)
 actions.Undo();assert(JSON.stringify(doc)===JSON.stringify(first),'Undo')
 actions.Redo();assert(JSON.stringify(doc)===compressed,'Redo')
 await apply('fill',{boost:.5})
 assert(doc.pages.length===2&&adjustment().text>0&&adjustment().text<=.5,'Fill within target')
 const current=JSON.stringify(doc)
 await actions['Auto-Fill']();actions['Preview fill']()
 assert(!proposal&&JSON.stringify(doc)===current,'Runaway Fill')
 modal.close()
 editFixture(d=>d.pages[1].boxes[0].positionLock=true)
 refresh()
 const lockedDoc=JSON.stringify(doc)
 actions['Fit limits']();$('[data-key=target]',modal).value=1;actions['Preview cram']()
 assert(!proposal&&JSON.stringify(doc)===lockedDoc&&/Locked/.test($('#working').textContent),'Cram lock failure')
 modal.close()
 installFixture(fresh());refresh()
 await applyImport(parse(JSON.stringify(samples[0])),'New document');choose()
 await apply('pack')
 const group=boxes()[0]
 choose(group);actions['Add topic']()
 const added=selected().id
 document.querySelector('[data-cmd="add:formula"]').click()
 choose()
 await apply('fill',{boost:1})
 assert(find(added).elements.length===1,'Added equation lost')
 installFixture(fresh());refresh()
 await applyImport(parse(JSON.stringify(samples[0])),'New document');choose()
 await apply('fill',{boost:2,text:true,formula:false})
 assert(adjustment().text===2&&adjustment().formula===0,'Text-only Fill')
 await apply('fill',{boost:2,text:true,formula:true})
 assert(adjustment().text===2&&adjustment().formula===2,'Formula Fill blocked by text limit')
 return 'Scoped pack, fill, cram, convergence, content identity, page limits, undo, locks and additions passed'
 }))
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
