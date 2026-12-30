const {loadApp}=require('./tests/browser/static-app.cjs')
const assert=require('node:assert/strict'),path=require('node:path')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome',headless:true})
 try{
  const page=await browser.newPage(),errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await loadApp(page)
  const result=await page.evaluate(async()=>{
   const check=(condition,message)=>{if(!condition)throw Error(message)}
   const initial=JSON.stringify(doc),initialStorage=localStorage.getItem('sheet-v1')
   const savedHistory=projectSession.history(),sample=copy(samples[0])
      let release
   // Keep import suspended while another application operation changes the document.
   setCandidateReadiness((_project,rendered)=>new Promise(resolve=>{release=()=>resolve(rendered)}))
   try{
    const work=applyImport(sample,'New document').then(()=>null,e=>e.message)
    check(typeof release==='function','import did not reach candidate measurement')
    check(JSON.stringify(doc)===initial,'import exposed uncommitted document')
    check(localStorage.getItem('sheet-v1')===initialStorage,'import persisted uncommitted document')
    check(projectSession.history().generation===savedHistory.generation,'import advanced history before commit')
    change(project=>project.title='Newer edit')
    const edited=JSON.stringify(doc),history=projectSession.history(),storage=localStorage.getItem('sheet-v1')
    release()
    check(/document changed/i.test(await work),'stale import not rejected')
    check(JSON.stringify(doc)===edited,'stale import overwrote newer document')
    check(projectSession.history().generation===history.generation,'stale import changed history')
    check(localStorage.getItem('sheet-v1')===storage,'stale import changed autosave')
   }finally{setCandidateReadiness(null)}
   // A file picker can remain open while the project changes.
   let openResolve
   window.showOpenFilePicker=()=>new Promise(resolve=>{openResolve=resolve})
   const opening=openProject(),old=copy(doc)
   change(project=>project.title='Keep this edit')
   const active=JSON.stringify(doc),currentHandle=fileHandle
   openResolve([{getFile:async()=>({text:async()=>JSON.stringify(old)})}])
   await opening
   check(JSON.stringify(doc)===active&&fileHandle===currentHandle,'stale picker replaced document or file association')
   // A pending save must not start a second writer or associate an old
   // document's handle with a new active document.
   let releaseWrite,entered
   const started=new Promise(resolve=>{entered=resolve})
   const captured=[]
   window.showSaveFilePicker=async()=>({
    createWritable:async()=>({
     write:async value=>{captured.push(value);entered();await new Promise(resolve=>{releaseWrite=resolve})},
     close:async()=>{}
    })
   })
   const saving=manualSave(true)
   await started
   await manualSave(true)
   check(captured.length===1,'concurrent file saves wrote out of order')
   change(project=>project.title='Edit during save')
   const currentAfterSave=JSON.stringify(doc)
   releaseWrite();await saving
   check(JSON.stringify(doc)===currentAfterSave&&fileHandle===currentHandle,'stale save replaced document or file association')
   check(JSON.parse(captured[0]).title==='Keep this edit','manual save wrote a live mutable object')
   // Cancellation while import is suspended cannot commit the candidate.
   actions['Import Content']()
   setCandidateReadiness((_project,rendered)=>new Promise(resolve=>{release=()=>resolve(rendered)}))
   try{
    const pending=applyImport(sample,'New document').then(()=>null,e=>e.message)
    modal.close();release()
    check(/Import canceled/.test(await pending),'closed import was accepted')
    check(JSON.stringify(doc)===currentAfterSave,'canceled import changed document')
   }finally{setCandidateReadiness(null)}
   // A live input renders a draft but leaves the active document, history
   // and autosave unchanged until blur/finish. Cancellation discards it.
   const beforeInput=JSON.stringify(doc),beforeInputHistory=projectSession.history(),beforeInputStorage=localStorage.getItem('sheet-v1')
   const field=$('#title');field.value='Live candidate';edit(field)
   check(JSON.stringify(doc)===beforeInput,'live input exposed uncommitted content')
   check(projectSession.history().generation===beforeInputHistory.generation,'live input advanced history')
   check(localStorage.getItem('sheet-v1')===beforeInputStorage,'live input autosaved before commit')
   cancelLiveEdit()
   check(JSON.stringify(doc)===beforeInput,'canceled live input changed document')
   $('#title').value='Accepted input';edit($('#title'));finish()
   check(doc.title==='Accepted input','live input was not committed')
   check(projectSession.history().generation===beforeInputHistory.generation+1,'live input did not commit once')
   actions.Undo();check(JSON.stringify(doc)===beforeInput,'live input undo changed unrelated content')
   const ticket={session:aiSession,generation:projectSession.history().generation,requestId:uid(),documentId:documentKey(),baseRevision:revisionKey(),targetIds:[documentKey()]}
   rememberAI(ticket)
   const reply={schemaVersion:'1.0',fileType:'scoped',requestId:ticket.requestId,documentId:ticket.documentId,baseRevision:ticket.baseRevision,targetIds:ticket.targetIds}
   check(issuedAI(reply).requestId===ticket.requestId,'fresh AI request unavailable')
   change(project=>project.title='Temporary change');actions.Undo()
   check(revisionKey()===ticket.baseRevision,'edit and undo did not restore revision')
   let rejected=false;try{issuedAI(reply)}catch(error){rejected=/out of date/.test(error.message)}
   check(rejected,'old AI request survived edit followed by undo')
   return 'Import, save/open, live edit, and AI generation races passed'
  })
  await page.evaluate(async()=>{await applyImport(copy(samples[0]),'New document');choose(boxes()[0])})
  const heading=page.locator('#pages .head').first(),r=await heading.boundingBox()
  assert(r,'missing test heading')
  const beforeDrag=await page.evaluate(()=>({doc:JSON.stringify(doc),generation:projectSession.history().generation,storage:localStorage.getItem('sheet-v1')}))
  await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down()
  await page.mouse.move(r.x+r.width/2+35,r.y+r.height/2+20,{steps:3})
  assert.equal(await page.evaluate(()=>JSON.stringify(doc)),beforeDrag.doc,'pointer preview exposed mutable document')
  assert.equal(await page.evaluate(()=>localStorage.getItem('sheet-v1')),beforeDrag.storage,'pointer preview persisted')
  await page.keyboard.press('Escape');await page.mouse.up()
  assert.equal(await page.evaluate(()=>JSON.stringify(doc)),beforeDrag.doc,'canceled pointer preview changed document')
  assert.equal(await page.evaluate(()=>projectSession.history().generation),beforeDrag.generation)
  const next=await heading.boundingBox()
  await page.mouse.move(next.x+next.width/2,next.y+next.height/2);await page.mouse.down()
  await page.mouse.move(next.x+next.width/2+40,next.y+next.height/2+22,{steps:3})
  await page.evaluate(()=>change(project=>project.title='Changed during drag'))
  const newer=await page.evaluate(()=>JSON.stringify(doc))
  await page.mouse.up()
  assert.equal(await page.evaluate(()=>JSON.stringify(doc)),newer,'stale pointer release replaced newer document')
  const issued=await page.evaluate(()=>{
   const t={session:aiSession,generation:projectSession.history().generation,requestId:uid(),documentId:documentKey(),baseRevision:revisionKey(),targetIds:[documentKey()]}
   rememberAI(t);return {schemaVersion:'1.0',fileType:'scoped',requestId:t.requestId,documentId:t.documentId,baseRevision:t.baseRevision,targetIds:t.targetIds}
  })
  await page.reload()
  assert.equal(await page.evaluate(file=>issuedAI(file).requestId,issued),issued.requestId,'unchanged same-tab reload invalidated issued request')
  assert.deepEqual(errors,[])
  console.log(result)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
