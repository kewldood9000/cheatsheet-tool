import {defaultImportMode,routeImportPreview} from '../../domain/document/import-preview.mjs'
// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createDialogs({aiPort,appPort,modelPort,renderPort,revisionsPort,samplesPort,scopedPort,settingsPort,studioPort,surfacesPort,toolbarPort,presetOperations,importOperations,readText}){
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
function preset(k,v){let name=prompt('Preset name');if(name)try{presetOperations.save(k,name,v)}catch{alert('Could not save preset')}}
function presets(k,apply){
 try{return presetOperations.list(k).map(({key,name})=>{appPort.actions['load:'+key]=()=>apply(presetOperations.read(key));return appPort.btn(name,'load:'+key)}).join('')}catch{return ''}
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
 modeField.value=defaultImportMode(modelPort.currentProject())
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
 modelPort.$('#upload').onchange=async e=>{modelPort.$('#raw').value=await readText(e.target.files[0]);appPort.actions['Preview import']()}
 modelPort.$('#raw').oninput=()=>{pending=null;rawSource=modelPort.$('#raw').value;modelPort.$('#report').textContent=''}
 if(raw)appPort.actions['Preview import']()
}
appPort.actions['Import Content']=()=>importDialog()
appPort.actions['Import Generated File']=()=>{const r=aiPort.currentAI();if(r)importDialog('',false,r.ticket?.requestId||'full')}
appPort.actions['Preview import']=()=>{
 rawSource=modelPort.$('#raw').value;pending=null
 try{
 const expected=modelPort.$('#raw').expectedAI
 const choice=modelPort.$('[data-key=target]',modal)
 const route=routeImportPreview(modelPort.currentProject(),rawSource,expected,choice.value,choice.dataset.chosen)
 const {incoming,kind}=route
 if(kind==='scoped')return scopedPort.reviewScoped(incoming)
 choice.value=route.mode
 choice.onchange()
 if(kind==='grouped'){
 pending=modelPort.validateV2(incoming)

 modelPort.$('#report').innerHTML='<h3>Grouped layout · 2.0</h3>'+pending.groups.map(g=>'<p>'+modelPort.esc(g.title)+' · '+g.boxes.length+' boxes</p>').join('')+appPort.btn('Apply import','Apply import','primary')
 return
 }
 if(kind==='revision')return revisionsPort.reviewRevision(incoming)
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
 const view=modal.open?modelPort.$('#raw'):null
 const result=await importOperations.apply(a,mode,{...opts,pageId:modelPort.currentPage().id,topicId:modelPort.currentBox()?.id},{
  isActive:()=>!view||modal.open&&view.isConnected,
  approveOverflow:({waiting,total})=>confirm(waiting+' of '+total+' boxes did not fit. Add overflow pages for those boxes? Cancel keeps your original sheet unchanged.')
 })
 modelPort.reportPersistence(result.commit);modelPort.selection=[];rawSource='';modal.close();appPort.refresh()
 if(result.kind==='supplemental'){
  renderPort.node(modelPort.find(result.firstId))?.scrollIntoView({block:'nearest'})
  modelPort.notice('Added '+result.total+' boxes · '+result.extra+' extra pages')
 }else if(result.kind==='grouped'){
  if(modelPort.excess()||appPort.alerts.length)modelPort.notice('Imported · '+modelPort.pageSummary()+' · '+appPort.alerts.length+' layout issues. Review before printing.')
 }else modelPort.$('article').scrollTo(0,0)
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
