const {loadApp}=require('./tests/browser/static-app.cjs')
const path=require('path'),assert=require('node:assert/strict')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900},})
 p.setDefaultTimeout(5000)
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 await loadApp(p)
 const open=()=>p.evaluate(()=>actions['Generate AI Prompt']())
 const close=()=>p.evaluate(()=>actions.Close())
 const target=()=>p.getAttribute('#aiCommitted','data-target')
 const location=()=>p.evaluate(()=>aiDialog.explorer.location)
 const row=id=>p.locator('.ai-target-row[data-target="'+id+'"]')
 const search=q=>p.fill('#aiSearch',q)
 const choose=async id=>{await row(id).click();await p.waitForFunction(id=>document.querySelector('#aiCommitted').dataset.target===id,id)}
 const scope=()=>p.evaluate(()=>selection.slice())
 const ticket=()=>p.evaluate(()=>currentAI()?.ticket)
 const ids=await p.evaluate(()=>{
  const draft=fresh();draft.title='Explorer demo';const pg1=draft.pages[0],pg2=page(),pg3=page();draft.pages.push(pg2,pg3)
  pg1.title='Circuits';pg2.title='Signals';pg3.title='Empty'
  const g={id:'groupOne',title:'RC circuits'};draft.groups=[g]
  const a=box(),b=box(),c=box(),remote=box();a.id='foundation';b.id='child';c.id='duplicate';remote.id='remote'
  a.title='Overview';b.title=c.title='Time constant';remote.title='Cross-page';a.groupId=b.groupId=remote.groupId=g.id;a.foundation=true
  for(const type of Object.keys(types)){const e=element(type);e.id='leaf_'+type;e.data.name='Sample '+type;b.elements.push(e)}
  pg1.boxes.push(a,b,c);pg2.boxes.push(remote);installFixture(draft);choose()
  return {pg1:pg1.id,pg2:pg2.id,pg3:pg3.id,doc:documentKey()}
 })
 await open();assert.equal(await target(),'@document');assert.equal(await location(),'@document')
 assert(await p.locator('#aiBack').isDisabled());assert(await p.locator('#aiUp').isDisabled())
 assert.equal(await p.locator('.ai-target-row').count(),3)
 await p.selectOption('#aiTask','full');const initial=await p.inputValue('#prompt')
 // Delayed single-click vs double-click. Browsing must not mint a different scope.
 await row(ids.pg1).dblclick({delay:100});await p.waitForTimeout(610)
 assert.equal(await target(),'@document');assert.deepEqual(await scope(),[]);assert.equal(await location(),ids.pg1);assert.equal(await p.inputValue('#prompt'),initial)
 assert.equal(await row('child').count(),0)
 await row('foundation').dblclick();assert.equal(await location(),'foundation')
 assert.equal(await row('child').count(),1);assert.equal(await target(),'@document')
 await row('child').dblclick();assert.equal(await location(),'child')
 assert.equal(await p.locator('.ai-target-row').count(),14)
 for(const id of await p.locator('.ai-target-row').evaluateAll(nodes=>nodes.map(n=>n.dataset.target))){
  await choose(id);assert.deepEqual(await scope(),[id]);assert.equal(await location(),'child')
  assert.equal(await row(id).getAttribute('aria-pressed'),'true');assert(await p.locator('.el.sel[data-id="'+id+'"]').count())
 }
 await p.click('#aiBack');assert.equal(await location(),'foundation');assert.equal(await target(),'leaf_divider')
 await p.click('#aiUp');assert.equal(await location(),ids.pg1)
 await p.locator('#aiBreadcrumbs button[data-location="@document"]').click()
 assert.equal(await location(),'@document');assert.equal(await target(),'leaf_divider')
 await p.click('#aiSelectContainer');assert.equal(await target(),'@document')
 // Search duplicate names, select without navigation, locate a leaf's containing folder.
 await search('Time constant')
 assert.equal(await row('child').count(),1);assert.equal(await row('duplicate').count(),1)
 assert.notEqual(await row('child').getAttribute('aria-label'),await row('duplicate').getAttribute('aria-label'))
 await choose('child');assert.equal(await location(),'@document')
 await p.selectOption('#aiTask','edit');await p.fill('#notes','target-specific stale notes')
 await p.check('[data-key=remove]');await p.selectOption('[data-key=detail]','Detailed')
 await search('Sample formula');await choose('leaf_formula')
 assert.equal(await p.inputValue('#notes'),'');assert.equal(await p.locator('[data-key=remove]').count(),0)
 assert.equal(await p.inputValue('[data-key=detail]'),'Detailed')
 assert.equal((await ticket()).targetIds[0],'leaf_formula')
 await p.getByRole('button',{name:/Show .*Formula.* in folder/}).click()
 assert.equal(await location(),'child');assert.equal(await p.inputValue('#aiSearch'),'')
 assert.equal(await row('leaf_formula').getAttribute('aria-pressed'),'true')
 assert.equal(await row('leaf_formula').evaluate(n=>n===document.activeElement),true)
 await search('nothing matches zz');assert.match(await p.innerText('#aiFolder'),/No matching/)
 await p.click('#aiClear');assert.equal(await location(),'child');assert.equal(await p.locator('.ai-target-row').count(),14)
 // Keyboard and empty container.
 await p.click('#aiUp');await row('child').focus();await p.keyboard.press('Enter');assert.equal(await location(),'child');assert.equal(await target(),'leaf_formula')
 await row('leaf_table').focus();await p.keyboard.press('Space');assert.equal(await target(),'leaf_table')
 await p.keyboard.press('ArrowDown');assert.notEqual(await p.evaluate(()=>document.activeElement.dataset.target),'leaf_table')
 await search('Empty');await row(ids.pg3).dblclick();assert.equal(await location(),ids.pg3);assert.match(await p.innerText('#aiFolder'),/empty/)
 await p.click('#aiSelectContainer');assert.equal(await target(),ids.pg3)
 // Renderer-driven changes, including reopen, cross-page sub-box and multiple selection.
 await p.evaluate(()=>choose(find('remote')));assert.equal(await target(),'remote');assert.equal(await location(),ids.pg2)
 assert.match(await p.innerText('#targetPath'),/Page 2.*Sub-box.*Cross-page/)
 await close();await open();assert.equal(await target(),'remote');assert.equal(await location(),ids.pg2)
 await p.evaluate(()=>{editFixture(d=>fixtureQueries(d).find('remote').locked=true);refresh()})
 await p.click('#reloadTargets');await p.selectOption('#aiTask','edit')
 assert.equal(await p.inputValue('#prompt'),'');assert.match(await p.innerText('#feedback'),/unlocked/)
 assert(await p.locator('[data-cmd="Copy Prompt"]').isDisabled())
 await p.evaluate(()=>{editFixture(d=>fixtureQueries(d).find('remote').locked=false);refresh()});await p.click('#reloadTargets')
 await p.evaluate(()=>{choose(find('foundation'));choose(find('child'),false,true)})
 assert.equal(await target(),'@multiple');assert.match(await p.innerText('#targetPath'),/Overview.*Time constant/s)
 await p.selectOption('#aiTask','format');assert.deepEqual((await ticket()).targetIds,await scope())
 await p.evaluate(()=>choose(find('child')));await p.selectOption('#aiTask','edit')
 const before=await p.evaluate(()=>JSON.stringify(doc));await ticket();assert.equal(await p.evaluate(()=>JSON.stringify(doc)),before)
 // Stable ID remains the target after explicit refresh of renamed/moved content.
 await p.evaluate(()=>{editFixture(d=>fixtureQueries(d).find('child').title='Renamed');refresh()})
 assert.equal(await target(),'');assert.equal(await p.locator('#prompt').count(),0);assert(await p.locator('#aiTask').isDisabled())
 await p.click('#reloadTargets');assert.equal(await target(),'child');assert.match(await p.innerText('#targetPath'),/Renamed/)
 await p.selectOption('#aiTask','edit');await p.evaluate(()=>{editFixture(d=>{const {find,parent}=fixtureQueries(d),b=find('child');parent(b).boxes.splice(parent(b).boxes.indexOf(b),1);d.pages[1].boxes.push(b)});refresh()})
 assert.equal(await target(),'');await p.click('#reloadTargets');assert.equal(await target(),'child');assert.match(await p.innerText('#targetPath'),/Page 2.*Renamed/)
 await p.selectOption('#aiTask','edit');await p.evaluate(()=>{editFixture(d=>{const {find,parent}=fixtureQueries(d),b=find('child');parent(b).boxes.splice(parent(b).boxes.indexOf(b),1)});refresh()})
 assert.match(await p.innerText('#promptBody'),/removed/);assert.equal(await target(),'')
 await search('Cross-page');await choose('remote');assert.equal(await p.inputValue('#aiTask'),'')
 await p.selectOption('#aiTask','edit');await p.evaluate(()=>{installFixture({...fresh(),title:'Replacement'});refresh()})
 assert.match(await p.innerText('#promptBody'),/replaced/);assert.equal(await target(),'');assert.equal(await location(),'@document')
 await p.click('#aiSelectContainer');assert.equal(await target(),'@document');assert.equal(await p.inputValue('#aiTask'),'')
 // Dense document, all IDs searchable; long folders scroll and keyboard remains usable.
 await p.evaluate(()=>{
  const draft=fresh();draft.title='Dense';
  for(let i=0;i<4;i++){
   const pg=i===0?draft.pages[0]:page();if(i)draft.pages.push(pg)
   for(let j=0;j<45;j++){const b=box();b.id='dense_'+i+'_'+j;b.title='Long repeated time constant and formulas '+j;for(let k=0;k<3;k++){const e=element('text');e.id='entry_'+i+'_'+j+'_'+k;e.data.text='Needle '+k;b.elements.push(e)}pg.boxes.push(b)}
  }
  installFixture(draft);choose()
 })
 await p.click('#reloadTargets');await search('Needle');assert.equal(await p.locator('.ai-target-row').count(),540)
 assert(await p.locator('#aiFolder').evaluate(n=>n.scrollHeight>n.clientHeight))
 await row('entry_3_44_2').focus();await p.keyboard.press('Space');assert.equal(await target(),'entry_3_44_2')
 await p.selectOption('#aiTask','edit');assert.equal((await ticket()).targetIds[0],'entry_3_44_2')
 await close();await p.evaluate(()=>choose(find('dense_3_44')));await open()
 assert(await row('dense_3_44').evaluate(n=>{const r=n.getBoundingClientRect(),f=n.closest('#aiFolder').getBoundingClientRect();return r.top>=f.top&&r.bottom<=f.bottom}))
 for(const size of [{width:1024,height:768},{width:480,height:800},{width:320,height:640}]){
  await p.setViewportSize(size);assert(await p.evaluate(()=>modal.scrollWidth<=modal.clientWidth+1))
 }
 assert.deepEqual(errors,[])
 console.log('AI explorer hierarchy, click resolution, keyboard, search, stale scopes, renderer sync and 540-leaf search passed')
 }finally{await browser.close()}
})()
