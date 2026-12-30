// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createDialogs({aiPort,appPort,groupsPort,layoutPort,modelPort,renderPort,revisionsPort,samplesPort,scopedPort,settingsPort,studioPort,surfacesPort,toolbarPort,preferencesPort}){
const modal=modelPort.$('dialog'),ai=appPort.btn('Generate AI Prompt','Generate AI Prompt','primary')
appPort.actions.Close=()=>modal.close()
function show(title,html){
 if(title!=="Review layout")studioPort.cancelLayoutProposal()
 if(modal.open&&modelPort.$('#aiTask'))modal.close()
 surfacesPort.dialogFrame(modal,title,html)
 if(!modal.open)modal.showModal()
 surfacesPort.focusSurface(modal)
}
function values(){return Object.fromEntries(modelPort.all('[data-key]',modal).map(n=>[n.dataset.key,appPort.val(n)]))}
function preset(k,v){let name=prompt('Preset name');if(name)try{preferencesPort.setItem(k+'/'+name,JSON.stringify(v))}catch{alert('Could not save preset')}}
function presets(k,apply){
 try{return preferencesPort.keys().filter(x=>x.startsWith(k+'/')).map(x=>{appPort.actions['load:'+x]=()=>apply(JSON.parse(preferencesPort.getItem(x)));return appPort.btn(x.slice(k.length+1),'load:'+x)}).join('')}catch{return ''}
}
const guide='<p>Choose a target and task in Generate AI Prompt. Paste the prompt into an external chat with your source materials. Bring the resulting JSON back to this tab. Use Import, check the preview and apply. Review packing and validation, refine individual boxes, save a project, then export a PDF.</p>'
appPort.actions.Help=()=>show('Study session workflow','<h3>Build a sheet</h3>'+guide+'<h3>Format a selection</h3><p>Click outside the paper to adjust the document. Text and Formula show document offsets (Δ pt) or the selected size (pt). Open the scope selector beside Insert to choose a parent box, page or the document. On compact screens check Menu and More for folded controls. Open Style &amp; layout for overrides. Apply staged changes before closing. Project saves an editable file. Browser autosave stays on this device.</p><h3>Shortcuts</h3><dl class=helpKeys><dt>Ctrl + S</dt><dd>Save project</dd><dt>Ctrl + Z</dt><dd>Undo</dd><dt>Ctrl + Y or Ctrl + Shift + Z</dt><dd>Redo</dd><dt>Ctrl + C, V or D</dt><dd>Copy, paste or duplicate</dd><dt>Delete</dt><dd>Remove selection</dd><dt>Escape</dt><dd>Clear selection</dd><dt>Arrow keys</dt><dd>Move 1 px or 10 px with Shift</dd><dt>Ctrl-click</dt><dd>Select siblings</dd></dl><p>Hold Alt to bypass snapping. Drag a header to move a topic. Use the corner handle to resize.</p><h3>Writing and printing</h3><p>Use $math$, **bold**, *italic* and lines starting with - for bullets. See README for graph and import syntax. Geometry uses 96 px per inch. Preview opens a real-size window. Enter the monitor diagonal and native resolution, then check the one-inch line with a ruler. Print at actual size without browser headers, footers or extra margins.</p>')
appPort.actions.New=()=>show('New project',appPort.field('Title','Untitled cheatsheet')+appPort.field('Printable pages',1)+settingsPort.presetField('Default layout')+appPort.btn('Create')+'<h3>Try an example</h3><div class=row>'+appPort.buttons('Circuit laws|Signals|Final exam')+'</div>')
appPort.actions.Create=()=>{let v=values();if(!Number.isInteger(v['Printable pages'])||v['Printable pages']<1||v['Printable pages']>100)return alert('Use 1–100 pages')
 const {token}=modelPort.projectSession.begin('file-open'),draft=modelPort.fresh();try{draft.title=v.Title;modelPort.setPreset(draft,settingsPort.presetList().get(v.layoutPreset)||modelPort.defaultPreset());draft.pages=Array.from({length:v['Printable pages']},modelPort.page);studioPort.acceptOpen(token,draft);modal.close()}catch(error){modelPort.projectSession.cancel(token);alert(error.message)}}
const looks={Standard:modelPort.base,Compact:{body:6,padding:3,spacing:2,gap:4},'High Density':{body:6,formula:6,heading:8,padding:2,spacing:2,gap:2,line:1.1},'Black and White':{header:'#ffffff',edge:'#000000',ink:'#000000',graphColor:'#000000'},'Color-Coded Topics':{}}
function format(s=modelPort.currentProject().style){
 show('Global formatting','<h3>Style presets</h3><div class="row presetTools">'+Object.keys(looks).map(k=>appPort.btn(k)).join('')+presets('format',format)+'</div><div class="formatGrid">'+appPort.styleFields(null)+'</div>'+appPort.buttons('Save format|Apply style'))
 modelPort.all('[data-key]',modal).forEach(n=>{let v=s[n.dataset.key.slice(6)];if(n.type==='checkbox')n.checked=v;else n.value=v})
}
for(let k in looks)appPort.actions[k]=()=>{format({...modelPort.base,...looks[k]});modal.dataset.palette=k}
appPort.actions.Formatting=()=>{modal.dataset.palette='';format()}
function readStyle(){return Object.fromEntries(Object.entries(values()).map(([k,v])=>[k.slice(6),v]))}
appPort.actions['Save format']=()=>preset('format',readStyle())
appPort.actions['Apply style']=()=>{appPort.change(project=>{project.style=readStyle();if(modal.dataset.palette==='Color-Coded Topics')modelPort.projectQueries(project).boxes().forEach((b,i)=>b.style.header??=['#e5dbff','#d2f0ed','#ffebc7'][i%3])});modal.close()}
const blankMode='Project — Blank Chat',projectMode='Project — Current Chat',directMode='Standalone Chat',genericMode='Generic — Custom Request'
const sources={
 [blankMode]:'Use relevant available files and instructions from the new project conversation. Stay within the requested task.',
 [projectMode]:'Extract what you learned in this specific project conversation, using project files for supporting context.',
 [directMode]:'Use this conversation and directly uploaded materials only.',
 [genericMode]:'Follow the supplied request and its authorized scope. No project history is needed.'
}
let pending,rawSource=''
function importDialog(raw=rawSource,exampleFile=false,expected=null){
 pending=null
 show('Import content','<label>Choose a JSON, Markdown or text file<input id=upload type=file accept=".json,.md,.txt"></label><label for=raw>Or paste the contents</label><textarea id=raw spellcheck=false>'+modelPort.esc(raw)+'</textarea>'+'<label>Import mode<select data-key=target><option value="New document">Replace</option><option>Append</option><option>Fill Empty Space</option><optgroup label="Advanced"><option>Selected page</option><option>Selected topic</option><option>Update by ID</option><option>Apply Revision</option></optgroup></select></label><p id=modeHelp class=ui-help></p>'+settingsPort.presetField()+studioPort.importOptions()+appPort.btn('Preview import')+'<div id=report tabindex="-1" aria-live="polite"></div>')
 modelPort.$('#raw').expectedAI=expected
 const modeField=modelPort.$('[data-key=target]',modal)
 modeField.setAttribute('aria-describedby','modeHelp')
 const occupied=modelPort.boxes().length||modelPort.currentProject().pages.some(p=>p.ink?.length)||modelPort.targetCount()>1
 modeField.value=occupied?'Append':'New document'
 modeField.oninput=()=>modeField.dataset.chosen='yes'
 modeField.onchange=()=>{
 let target=modeField.value
 modelPort.$('#modeHelp').textContent=({
 'New document':'Replace the entire current sheet with the incoming document.',
 'Append':'Continue after the last occupied area. Add overflow pages as needed. Existing boxes stay in place.',
 'Fill Empty Space':'Search gaps on all existing pages. Only incoming boxes may be resized or repositioned. Ask before adding pages.',
 'Update by ID':'Revise matching IDs and add new IDs.',
 'Selected page':'Add topics on a specific page.',
 'Selected topic':'Insert elements into an existing topic.',
 'Apply Revision':'Review individual edits against the original sheet.'
 })[target]
 modelPort.$('[data-key=layoutPreset]',modal).parentElement.hidden=target==='Apply Revision'
 modelPort.$('#where').parentElement.hidden=!['Selected topic','Selected page'].includes(target)
 for(let opt of modelPort.$('#where').options)opt.disabled=target==='Selected topic'?!modelPort.find(opt.value)?.elements:!modelPort.find(opt.value)?.boxes
 modelPort.$('#where').value=target==='Selected topic'?modelPort.currentBox()?.id||modelPort.boxes()[0]?.id:modelPort.currentPage().id
 modelPort.$('#incoming').parentElement.hidden=target==='Selected topic'||target==='Apply Revision'
 }
 modeField.onchange()
 modelPort.$('#upload').onchange=async e=>{modelPort.$('#raw').value=await e.target.files[0].text();appPort.actions['Preview import']()}
 modelPort.$('#raw').oninput=()=>{pending=null;rawSource=modelPort.$('#raw').value;modelPort.$('#report').textContent=''}
 if(raw)appPort.actions['Preview import']()
}
appPort.actions['Import Content']=()=>importDialog()
appPort.actions['Import Generated File']=()=>{const r=aiPort.currentAI();if(r)importDialog('',false,r.ticket?.requestId||'full')}
appPort.actions['Preview import']=()=>{
 rawSource=modelPort.$('#raw').value;pending=null
 try{
 const incoming=rawSource.trim().startsWith('{')?JSON.parse(rawSource):null
 const expected=modelPort.$('#raw').expectedAI
 if(expected==='full')modelPort.check(incoming?.schemaVersion==='2.0','Expected a complete grouped 2.0 sheet. Use Import for other file types.')
 else if(expected)modelPort.check(incoming?.fileType==='scoped'&&incoming.requestId===expected,'This response does not match the active AI request. Return the requested scoped JSON.')
 const choice=modelPort.$('[data-key=target]',modal)
 if(incoming?.fileType==='scoped'||incoming?.requestId||incoming?.targetIds)return scopedPort.reviewScoped(incoming)
 if(!choice.dataset.chosen){
 const hint=incoming?.document?.importMode
 if(hint==='new'&&incoming?.schemaVersion==='2.0'&&!modelPort.boxes().length&&!modelPort.currentProject().pages.some(p=>p.ink?.length))choice.value='New document'
 if(hint==='append')choice.value='Append'
 if(hint==='fill')choice.value='Fill Empty Space'
 if(hint==='update')choice.value='Update by ID'
 }
 choice.onchange()
 if(incoming?.schemaVersion==='2.0'){
 pending=modelPort.validateV2(incoming)

 modelPort.$('#report').innerHTML='<h3>Grouped layout · 2.0</h3>'+pending.groups.map(g=>'<p>'+modelPort.esc(g.title)+' · '+g.boxes.length+' boxes</p>').join('')+appPort.btn('Apply import','Apply import','primary')
 return
 }
 if(['editable','revision'].includes(incoming?.fileType))return revisionsPort.reviewRevision(incoming)
 if(modelPort.$('[data-key=target]',modal).value==='Apply Revision')throw Error('Choose a content import mode for this file.')
 pending=modelPort.parse(rawSource)
 modelPort.$('#report').innerHTML='<h3>'+pending.topics.length+' topics</h3>'+studioPort.duplicates(pending)+pending.topics.map(t=>'<div>'+modelPort.esc(t.title)+' · '+t.elements.map(d=>modelPort.esc(d.type)).join(', ')+'</div>').join('')+appPort.btn('Apply import','Apply import','primary')}
 catch(e){modelPort.$('#report').textContent=e.message+' — source retained above.'}
 finally{
   const report=modelPort.$('#report')
   if(report?.textContent){
     report.classList.toggle('failed',!report.querySelector('button'))
     report.focus({preventScroll:true})
     report.scrollIntoView({block:'start'})
   }
 }
}
async function applyImport(a,mode,opts={}){
 if(mode==='Replace')mode='New document'
 modelPort.check(mode!=='Apply Revision','Preview a revision JSON first.')
 const request=modelPort.projectSession.begin('import'),{source:old,token}=request,view=modal.open?modelPort.$('#raw'):null
 let draft=request.draft
 let {find,parent,objects,locked,style}=modelPort.projectQueries(draft)
 let p=find(modelPort.currentPage().id),target=find(modelPort.currentBox()?.id),added=[]
 function commit(){
  if(view&&(!modal.open||!view.isConnected)){modelPort.projectSession.cancel(token);throw Error('Import canceled. Your sheet is unchanged.')}
  if(!modelPort.projectSession.isCurrent(token))throw Error('Import canceled. Your document changed while preparing the import.')
  modelPort.projectSession.commit(token,draft)
  modelPort.selection=[];if(mode==='New document')studioPort.fileHandle=null
  rawSource='';modal.close();appPort.refresh()
 }
 try{
 if(['Append','Fill Empty Space'].includes(mode)){
 const beforeWarnings=new Set(layoutPort.validate().map(w=>JSON.stringify(w)))
 const result=await supplementalImport(a,mode,opts,draft)
 modelPort.checkProject(draft)
 const existing=layoutPort.layoutIndex(draft)
 for(const [id,previous] of layoutPort.layoutIndex(old)){
   const next=existing.get(id);modelPort.check(next,'Supplemental import removed existing content.')
   const record=o=>previous.kind==='page'?layoutPort.layoutWithout(o,'boxes'):o
   modelPort.check(layoutPort.layoutKey(record(previous.o))===layoutPort.layoutKey(record(next.o))&&previous.page.id===next.page.id,'Supplemental import changed existing content.')
 }
 const invalid=renderPort.withRenderedCandidate(draft,()=>layoutPort.validate(draft)).filter(w=>!beforeWarnings.has(JSON.stringify(w))&&!['Small heading','Below minimum font','Empty topic'].includes(w[1]))
 modelPort.check(!invalid.length,'Cannot safely place incoming content: '+invalid[0]?.[1]+'. Original sheet unchanged.')
 commit()
 renderPort.node(result.first)?.scrollIntoView({block:'nearest'})
 modelPort.notice('Added '+result.total+' boxes · '+result.extra+' extra pages')
 return
 }
 if(a.schemaVersion==='2.0'){
 draft=await groupsPort.importGroups(a,mode,draft);commit();
 if(modelPort.excess()||appPort.alerts.length)modelPort.notice('Imported · '+modelPort.pageSummary()+' · '+appPort.alerts.length+' layout issues. Review before printing.')
 return
 }
 if(opts.where&&mode!=='New document'){let dest=find(opts.where);if(dest?.boxes)p=dest;else if(dest?.elements){target=dest;p=parent(dest)}}
 if(mode==='New document'){
 let v=a.document||{};draft={...modelPort.fresh(),style:{...old.style},mode:old.mode,width:old.width,height:old.height,margins:old.margins,even:old.even,duplex:false,layout:modelPort.copy(old.layout),view:modelPort.copy(old.view),title:v.title||'Imported study sheet',subject:v.subject||'',pages:Array.from({length:v.requestedPages||old.targetPages||old.pages.length},modelPort.page)};p=draft.pages[0];({find,parent,objects,locked,style}=modelPort.projectQueries(draft))
 }
 if(opts.preset){
 if(mode==='New document')modelPort.setPreset(draft,opts.preset)
 }
 let ids=new Set(objects().map(o=>o.id)),unique=id=>{if(ids.has(id)&&['Append','Selected page','Selected topic'].includes(mode))id=modelPort.uid();modelPort.check(!ids.has(id),'ID already present: '+id+'. Use Update by ID or change the identifier.');ids.add(id);return id}
 for(let t of a.topics){
 let {elements,...meta}=t,b=mode==='Selected topic'?target:mode==='Update by ID'?find(t.id):null
 if(mode==='Selected topic')modelPort.check(b,'Select a topic first')
 if(!b){b={...modelPort.box(),id:unique(t.id),title:t.title,meta};b.meta.id=b.id;if(opts.preset&&mode!=='New document'){b.layout=modelPort.copy(opts.preset.layout);b.style=modelPort.copy(opts.preset.style)}if(opts.section)b.section=opts.section;p.boxes.push(b);added.push(b)}
 else {modelPort.check(b.elements&&!locked(b),'Locked or incompatible topic');if(mode==='Update by ID'){b.title=t.title;b.meta=meta}}
 for(let d of elements){
 let e=mode==='Update by ID'&&b.elements.find(x=>x.id===d.id)
 if(e){modelPort.check(!e.locked&&e.data.type===d.type,'Locked element or type mismatch '+d.id);e.data={...e.data,...d}}
 else {let e={...modelPort.element(d.type),id:unique(d.id),data:modelPort.imported(d)};e.data.id=e.id;if(!added.includes(b)&&mode==='Update by ID'){e.y=Math.max(0,...b.elements.map(x=>x.y+x.h+style(b).spacing));e.w=layoutPort.room(b,draft).w;e.h=layoutPort.measure(e,style(b),draft).h}b.elements.push(e)}
 }}
 modelPort.checkProject(draft);await appPort.readyCandidate(draft)
 if(mode==='Selected topic')layoutPort.fit(target,undefined,false,undefined,undefined,draft)
 if(added.length)layoutPort.pack(added,mode==='Selected page'?[p]:draft.pages,true,true,false,draft)
 modelPort.checkProject(draft);commit();if(mode==='Append'&&added.length)renderPort.node(find(added[0].id))?.scrollIntoView({block:'center'});else modelPort.$('article').scrollTo(0,0)
 }catch(e){modelPort.projectSession.cancel(token);throw e}
}
appPort.actions['Apply import']=async()=>{
 const mode=values().target
 if(mode==='New document'&&(modelPort.boxes().length||modelPort.currentProject().pages.some(p=>p.ink?.length))&&!confirm('Replace the current sheet and all its content?'))return
 const button=modelPort.$('[data-cmd="Apply import"]',modal)
 if(button)button.disabled=true
 try{await applyImport(pending,mode,studioPort.importSettings())}
 catch(e){if(e.message.startsWith('Import canceled'))modelPort.notice(e.message);else alert(e.message)}
 finally{if(button)button.disabled=false}
}
for(let [i,name] of ['Circuit laws','Signals','Final exam'].entries())appPort.actions[name]=()=>importDialog(JSON.stringify(samplesPort.samples[i],null,2),true)
function startWorkspace(){toolbarPort.buildToolbar();studioPort.startStudio();appPort.refresh();appPort.ready().then(appPort.audit)}

// Supplemental imports are measured in isolation. Only the new boxes are candidates.
async function supplementalImport(data,mode,opts,project){
 const fill=mode==='Fill Empty Space',a=modelPort.copy(data)
 const current=project.pages.find(p=>!p.locked)
 modelPort.check(current,'Unlock a page before importing supplemental content.')
 const stage=modelPort.page()
 let staged={...project,pages:[stage],groups:[],targetPages:1}
 if(a.schemaVersion==='2.0'){
 for(const g of a.groups){
 delete g.preferredPage
 for(const b of g.boxes){
 delete b.page;delete b.x;delete b.y
 if(opts.preset){b.style={...opts.preset.style,...b.style};b.layout={...opts.preset.layout,...b.layout}}
 if(opts.section)b.section=opts.section
 }
 }
 staged=await groupsPort.importGroups(a,'Append',staged)
 }else{
 for(const t of a.topics){
 const {elements,...meta}=t
 const b={...modelPort.box(),title:t.title,id:t.id,meta,section:opts.section||''}
 if(opts.preset){b.layout=modelPort.copy(opts.preset.layout);b.style=modelPort.copy(opts.preset.style)}
 b.elements=elements.map(d=>({...modelPort.element(d.type),id:d.id,data:modelPort.imported(d)}))
 stage.boxes.push(b)
 }
 await appPort.readyCandidate(staged)
 layoutPort.pack(stage.boxes.slice(),[stage],true,true,false,staged)
 }
 const incoming=modelPort.projectQueries(staged).boxes(),groups=staged.groups
 const {objects,safe,style}=modelPort.projectQueries(project)
 modelPort.check(incoming.length,'There are no boxes to import.')
 const taken=new Set([...objects(),...(project.groups||[])].map(o=>o.id))
 function unique(id){
 while(taken.has(id))id=modelPort.uid()
 taken.add(id);return id
 }
 const map=new Map()
 for(const g of groups){const id=g.id;g.id=unique(id);map.set(id,g.id)}
 if(groups.length)(project.groups??=[]).push(...groups)
 for(const b of incoming){
 if(b.groupId)b.groupId=map.get(b.groupId)
 b.id=unique(b.id);if(b.meta)b.meta.id=b.id
 for(const e of b.elements){e.id=unique(e.id);e.data.id=e.id}
 }
 const last=project.pages.findLastIndex(p=>p.boxes.length||p.ink?.length)
 const areas=new Map()
 for(const [i,p] of project.pages.entries()){
 if(p.locked||!fill&&i<last)continue
 const r=safe(p)
 if(!fill&&i===last){
 const y=Math.max(r.y,...p.boxes.map(b=>b.y+b.h+style(p).gap))
 r.h-=y-r.y;r.y=y
 }
 areas.set(p,r)
 }
 const waiting=[],session=layoutPort.createLayoutMeasurements(true)
 const ordered=fill?[...incoming].sort((b,c)=>c.w*c.h-b.w*b.h):incoming
 for(const b of ordered){
 if(!seatSupplement(b,areas,fill,session,project))waiting.push(b)
 }
 if(waiting.length&&fill&&!confirm(waiting.length+' of '+incoming.length+' boxes did not fit. Add overflow pages for those boxes? Cancel keeps your original sheet unchanged.'))throw new Error('Import canceled. Your sheet is unchanged.')
 const extra=new Map()
 for(const b of waiting){
 if(seatSupplement(b,extra,false,session,project))continue
 const p=modelPort.page()
 project.targetPages??=project.pages.length
 project.pages.push(p);extra.set(p,safe(p))
 modelPort.check(seatSupplement(b,extra,false,session,project),'“'+b.title+'” is larger than the available page. Resize the incoming box and try again.')
 }
 return {first:incoming[0],total:incoming.length,extra:extra.size}
}

// Use the same measured shapes, destination column rules and foreground
// obstacle envelopes as Pack. Only incoming topics participate in placement.
function seatSupplement(b,areas,fill,session=layoutPort.createLayoutMeasurements(true),project=modelPort.currentProject()){
 const {style}=modelPort.projectQueries(project)
 for(const [p,r] of areas){
   if(r.h<=0||p.locked)continue
   const used=layoutPort.layoutPageObstacles(p,p.boxes.slice(),project),s=style(p)
   p.boxes.push(b);let accepted=false
   try{
     const scope={topics:[b],mutable:[b],pages:[p],global:false,idsInScope:new Set([b.id,...b.elements.map(e=>e.id)])}
     const opts={...layoutPort.autoOptions(project),target:project.pages.length,gap:fill?0:s.gap},c=layoutPort.packContext(scope,opts,[],project),rule=c.rules.get(b.id)[0]
     if(!rule)continue
     rule.area=r;c.areas[0]=r
     const measured=layoutPort.packMeasureExisting(b,style(b),session,project);let outcome;do{outcome=measured.next()}while(!outcome.done)
     const original=outcome.value?[b]:[],flexible=!layoutPort.anchored(b)
     let shapes=original
     if(flexible){
       if(fill&&!rule.strict&&rule.manual===null){
         const starts=[r.x,...used.map(t=>t.x+t.w)],ends=[r.x+r.w,...used.map(t=>t.x)],gaps=new Set()
         for(const x of starts)for(const end of ends){const w=Math.floor((end-x)*100)/100;if(w>=48&&w<=r.w&&Math.abs(w-b.w)>1)gaps.add(w)}
         c.extraWidths=new Map([[b.id,[...gaps].sort((x,y)=>Math.abs(b.w-x)-Math.abs(b.w-y)).slice(0,12)]])
       }
       const run=layoutPort.packChoices(c,session,v=>v,()=>false);do{outcome=run.next()}while(!outcome.done)
       shapes=[...original,...(outcome.value.get(b.id)||[])]
     }
     // Keep valid incoming geometry when it works. Reflow only as needed.
     for(const gap of fill?[opts.gap]:[opts.gap,0]){
       opts.gap=gap
       const spot=original.length&&layoutPort.packPlace(c,b,original,0,used,'Horizontal','edge')||layoutPort.packPlace(c,b,shapes,0,used,'Horizontal','balanced')
       if(spot){Object.assign(b,spot);accepted=true;return true}
     }
   }finally{if(!accepted)p.boxes.pop()}
 }
 return false
}
 return Object.freeze({
  ai,
  applyImport,
  directMode,
  importDialog,
  modal,
  preset,
  presets,
  projectMode,
  get rawSource(){return rawSource},set rawSource(value){rawSource=value},
  show,
  sources,
  startWorkspace,
  values
 })
}
