'use strict';
const modal=$('dialog'),ai=btn('Generate AI Prompt','Generate AI Prompt','primary')
buildToolbar()
actions.Close=()=>modal.close()
function show(title,html){
 if(modal.open&&$('#aiTask'))modal.close()
 dialogFrame(modal,title,html)
 if(!modal.open)modal.showModal()
 focusSurface(modal)
}
function values(){return Object.fromEntries(all('[data-key]',modal).map(n=>[n.dataset.key,val(n)]))}
function preset(k,v){let name=prompt('Preset name');if(name)try{localStorage.setItem(k+'/'+name,JSON.stringify(v))}catch{alert('Could not save preset')}}
function presets(k,apply){
 try{return Object.keys(localStorage).filter(x=>x.startsWith(k+'/')).map(x=>{actions['load:'+x]=()=>apply(JSON.parse(localStorage.getItem(x)));return btn(x.slice(k.length+1),'load:'+x)}).join('')}catch{return ''}
}
const guide='<p>Choose a target and task in Generate AI Prompt. Paste the prompt into an external chat with your source materials. Bring the resulting JSON back to this tab. Use Import, check the preview and apply. Review packing and validation, refine individual boxes, save a project, then export a PDF.</p>'
actions.Help=()=>show('Study session workflow','<h3>Build a sheet</h3>'+guide+'<h3>Format a selection</h3><p>Click outside the paper to adjust the document. Text and Formula show document offsets (Δ pt) or the selected size (pt). Open the scope selector beside Insert to choose a parent box, page or the document. On compact screens check Menu and More for folded controls. Open Style &amp; layout for overrides. Apply staged changes before closing. Project saves an editable file. Browser autosave stays on this device.</p><h3>Shortcuts</h3><dl class=helpKeys><dt>Ctrl + S</dt><dd>Save project</dd><dt>Ctrl + Z</dt><dd>Undo</dd><dt>Ctrl + Y or Ctrl + Shift + Z</dt><dd>Redo</dd><dt>Ctrl + C, V or D</dt><dd>Copy, paste or duplicate</dd><dt>Delete</dt><dd>Remove selection</dd><dt>Escape</dt><dd>Clear selection</dd><dt>Arrow keys</dt><dd>Move 1 px or 10 px with Shift</dd><dt>Ctrl-click</dt><dd>Select siblings</dd></dl><p>Hold Alt to bypass snapping. Drag a header to move a topic. Use the corner handle to resize.</p><h3>Writing and printing</h3><p>Use $math$, **bold**, *italic* and lines starting with - for bullets. See README for graph and import syntax. Geometry uses 96 px per inch. Preview opens a real-size window. Enter the monitor diagonal and native resolution, then check the one-inch line with a ruler. Print at actual size without browser headers, footers or extra margins.</p>')
actions.New=()=>show('New project',field('Title','Untitled cheatsheet')+field('Printable pages',1)+presetField('Default layout')+btn('Create')+'<h3>Try an example</h3><div class=row>'+buttons('Circuit laws|Signals|Final exam')+'</div>')
actions.Create=()=>{let v=values();if(!Number.isInteger(v['Printable pages'])||v['Printable pages']<1||v['Printable pages']>100)return alert('Use 1–100 pages')
 change(()=>{fileHandle=null;doc=fresh();doc.title=v.Title;setPreset(doc,presetList().get(v.layoutPreset)||defaultPreset());doc.pages=Array.from({length:v['Printable pages']},page)});modal.close()}
const looks={Standard:base,Compact:{body:6,padding:3,spacing:2,gap:4},'High Density':{body:6,formula:6,heading:8,padding:2,spacing:2,gap:2,line:1.1},'Black and White':{header:'#ffffff',edge:'#000000',ink:'#000000',graphColor:'#000000'},'Color-Coded Topics':{}}
function format(s=doc.style){
 show('Global formatting','<h3>Style presets</h3><div class="row presetTools">'+Object.keys(looks).map(k=>btn(k)).join('')+presets('format',format)+'</div><div class="formatGrid">'+styleFields(null)+'</div>'+buttons('Save format|Apply style'))
 all('[data-key]',modal).forEach(n=>{let v=s[n.dataset.key.slice(6)];if(n.type==='checkbox')n.checked=v;else n.value=v})
}
for(let k in looks)actions[k]=()=>{format({...base,...looks[k]});modal.dataset.palette=k}
actions.Formatting=()=>{modal.dataset.palette='';format()}
function readStyle(){return Object.fromEntries(Object.entries(values()).map(([k,v])=>[k.slice(6),v]))}
actions['Save format']=()=>preset('format',readStyle())
actions['Apply style']=()=>{change(()=>{doc.style=readStyle();if(modal.dataset.palette==='Color-Coded Topics')boxes().forEach((b,i)=>b.style.header??=['#e5dbff','#d2f0ed','#ffebc7'][i%3])});modal.close()}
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
 show('Import content','<label>Choose a JSON, Markdown or text file<input id=upload type=file accept=".json,.md,.txt"></label><label for=raw>Or paste the contents</label><textarea id=raw spellcheck=false>'+esc(raw)+'</textarea>'+'<label>Import mode<select data-key=target><option value="New document">Replace</option><option>Append</option><option>Fill Empty Space</option><optgroup label="Advanced"><option>Selected page</option><option>Selected topic</option><option>Update by ID</option><option>Apply Revision</option></optgroup></select></label><p id=modeHelp class=ui-help></p>'+presetField()+importOptions()+btn('Preview import')+'<div id=report tabindex="-1" aria-live="polite"></div>')
 $('#raw').expectedAI=expected
 const modeField=$('[data-key=target]',modal)
 modeField.setAttribute('aria-describedby','modeHelp')
 const occupied=boxes().length||doc.pages.some(p=>p.ink?.length)||targetCount()>1
 modeField.value=occupied?'Append':'New document'
 modeField.oninput=()=>modeField.dataset.chosen='yes'
 modeField.onchange=()=>{
 let target=modeField.value
 $('#modeHelp').textContent=({
 'New document':'Replace the entire current sheet with the incoming document.',
 'Append':'Continue after the last occupied area. Add overflow pages as needed. Existing boxes stay in place.',
 'Fill Empty Space':'Search gaps on all existing pages. Only incoming boxes may be resized or repositioned. Ask before adding pages.',
 'Update by ID':'Revise matching IDs and add new IDs.',
 'Selected page':'Add topics on a specific page.',
 'Selected topic':'Insert elements into an existing topic.',
 'Apply Revision':'Review individual edits against the original sheet.'
 })[target]
 $('[data-key=layoutPreset]',modal).parentElement.hidden=target==='Apply Revision'
 $('#where').parentElement.hidden=!['Selected topic','Selected page'].includes(target)
 for(let opt of $('#where').options)opt.disabled=target==='Selected topic'?!find(opt.value)?.elements:!find(opt.value)?.boxes
 $('#where').value=target==='Selected topic'?currentBox()?.id||boxes()[0]?.id:currentPage().id
 $('#incoming').parentElement.hidden=target==='Selected topic'||target==='Apply Revision'
 }
 modeField.onchange()
 $('#upload').onchange=async e=>{$('#raw').value=await e.target.files[0].text();actions['Preview import']()}
 $('#raw').oninput=()=>{pending=null;rawSource=$('#raw').value;$('#report').textContent=''}
 if(raw)actions['Preview import']()
}
actions['Import Content']=()=>importDialog()
actions['Import Generated File']=()=>{const r=currentAI();if(r)importDialog('',false,r.ticket?.requestId||'full')}
actions['Preview import']=()=>{
 rawSource=$('#raw').value;pending=null
 try{
 const incoming=rawSource.trim().startsWith('{')?JSON.parse(rawSource):null
 const expected=$('#raw').expectedAI
 if(expected==='full')check(incoming?.schemaVersion==='2.0','Expected a complete grouped 2.0 sheet. Use Import for other file types.')
 else if(expected)check(incoming?.fileType==='scoped'&&incoming.requestId===expected,'This response does not match the active AI request. Return the requested scoped JSON.')
 const choice=$('[data-key=target]',modal)
 if(incoming?.fileType==='scoped'||incoming?.requestId||incoming?.targetIds)return reviewScoped(incoming)
 if(!choice.dataset.chosen){
 const hint=incoming?.document?.importMode
 if(hint==='new'&&incoming?.schemaVersion==='2.0'&&!boxes().length&&!doc.pages.some(p=>p.ink?.length))choice.value='New document'
 if(hint==='append')choice.value='Append'
 if(hint==='fill')choice.value='Fill Empty Space'
 if(hint==='update')choice.value='Update by ID'
 }
 choice.onchange()
 if(incoming?.schemaVersion==='2.0'){
 pending=validateV2(incoming)

 $('#report').innerHTML='<h3>Grouped layout · 2.0</h3>'+pending.groups.map(g=>'<p>'+esc(g.title)+' · '+g.boxes.length+' boxes</p>').join('')+btn('Apply import','Apply import','primary')
 return
 }
 if(['editable','revision'].includes(incoming?.fileType))return reviewRevision(incoming)
 if($('[data-key=target]',modal).value==='Apply Revision')throw Error('Choose a content import mode for this file.')
 pending=parse(rawSource)
 $('#report').innerHTML='<h3>'+pending.topics.length+' topics</h3>'+duplicates(pending)+pending.topics.map(t=>'<div>'+esc(t.title)+' · '+t.elements.map(d=>esc(d.type)).join(', ')+'</div>').join('')+btn('Apply import','Apply import','primary')}
 catch(e){$('#report').textContent=e.message+' — source retained above.'}
 finally{
   const report=$('#report')
   if(report?.textContent){
     report.classList.toggle('failed',!report.querySelector('button'))
     report.focus({preventScroll:true})
     report.scrollIntoView({block:'start'})
   }
 }
}
async function applyImport(a,mode,opts={}){
 if(mode==='Replace')mode='New document'
 check(mode!=='Apply Revision','Preview a revision JSON first.')
 let old=copy(doc),sel=selection.slice(),p=currentPage(),target=currentBox(),added=[]
 try{
 if(['Append','Fill Empty Space'].includes(mode)){
 const beforeWarnings=new Set(validate().map(w=>JSON.stringify(w)))
 doc=copy(old)
 const result=await supplementalImport(a,mode,opts)
 checkProject(doc)
 const existing=layoutIndex(doc)
 for(const [id,previous] of layoutIndex(old)){
   const next=existing.get(id);check(next,'Supplemental import removed existing content.')
   const record=o=>previous.kind==='page'?layoutWithout(o,'boxes'):o
   check(layoutKey(record(previous.o))===layoutKey(record(next.o))&&previous.page.id===next.page.id,'Supplemental import changed existing content.')
 }
 draw();const invalid=validate().filter(w=>!beforeWarnings.has(JSON.stringify(w))&&!['Small heading','Below minimum font','Empty topic'].includes(w[1]))
 check(!invalid.length,'Cannot safely place incoming content: '+invalid[0]?.[1]+'. Original sheet unchanged.')
 selection=[];remember(old);rawSource='';modal.close();refresh()
 node(result.first)?.scrollIntoView({block:'nearest'})
 notice('Added '+result.total+' boxes · '+result.extra+' extra pages')
 return
 }
 if(a.schemaVersion==='2.0'){
 await importGroups(a,mode);selection=[]
 if(mode==='New document')fileHandle=null
 remember(old);rawSource='';modal.close();refresh();
 if(excess()||alerts.length)notice('Imported · '+pageSummary()+' · '+alerts.length+' layout issues. Review before printing.')
 return
 }
 if(opts.where&&mode!=='New document'){let dest=find(opts.where);if(dest?.boxes)p=dest;else if(dest?.elements){target=dest;p=parent(dest)}}
 if(mode==='New document'){
 let v=a.document||{};doc={...fresh(),style:{...old.style},mode:old.mode,width:old.width,height:old.height,margins:old.margins,even:old.even,duplex:false,layout:copy(old.layout),view:copy(old.view),title:v.title||'Imported study sheet',subject:v.subject||'',pages:Array.from({length:v.requestedPages||old.targetPages||old.pages.length},page)};p=doc.pages[0]
 }
 if(opts.preset){
 if(mode==='New document')setPreset(doc,opts.preset)
 }
 let ids=new Set(objects().map(o=>o.id)),unique=id=>{if(ids.has(id)&&['Append','Selected page','Selected topic'].includes(mode))id=uid();check(!ids.has(id),'ID already present: '+id+'. Use Update by ID or change the identifier.');ids.add(id);return id}
 for(let t of a.topics){
 let {elements,...meta}=t,b=mode==='Selected topic'?target:mode==='Update by ID'?find(t.id):null
 if(mode==='Selected topic')check(b,'Select a topic first')
 if(!b){b={...box(),id:unique(t.id),title:t.title,meta};b.meta.id=b.id;if(opts.preset&&mode!=='New document'){b.layout=copy(opts.preset.layout);b.style=copy(opts.preset.style)}if(opts.section)b.section=opts.section;p.boxes.push(b);added.push(b)}
 else {check(b.elements&&!locked(b),'Locked or incompatible topic');if(mode==='Update by ID'){b.title=t.title;b.meta=meta}}
 for(let d of elements){
 let e=mode==='Update by ID'&&b.elements.find(x=>x.id===d.id)
 if(e){check(!e.locked&&e.data.type===d.type,'Locked element or type mismatch '+d.id);e.data={...e.data,...d}}
 else {let e={...element(d.type),id:unique(d.id),data:imported(d)};e.data.id=e.id;if(!added.includes(b)&&mode==='Update by ID'){e.y=Math.max(0,...b.elements.map(x=>x.y+x.h+style(b).spacing));e.w=room(b).w;e.h=measure(e,style(b)).h}b.elements.push(e)}
 }}
 checkProject(doc);selection=[];draw();await ready()
 if(mode==='Selected topic')fit(target)
 if(added.length)pack(added,mode==='Selected page'?[p]:doc.pages,true,true)
 checkProject(doc);if(mode==='New document')fileHandle=null;remember(old);rawSource='';modal.close();refresh();if(mode==='Append'&&added.length)node(find(added[0].id))?.scrollIntoView({block:'center'});else $('article').scrollTo(0,0)
 }catch(e){doc=old;selection=sel;refresh();throw e}
}
actions['Apply import']=async()=>{
 const mode=values().target
 if(mode==='New document'&&(boxes().length||doc.pages.some(p=>p.ink?.length))&&!confirm('Replace the current sheet and all its content?'))return
 const button=$('[data-cmd="Apply import"]',modal)
 if(button)button.disabled=true
 try{await applyImport(pending,mode,importSettings())}
 catch(e){if(e.message.startsWith('Import canceled'))notice(e.message);else alert(e.message)}
 finally{if(button)button.disabled=false}
}
for(let [i,name] of ['Circuit laws','Signals','Final exam'].entries())actions[name]=()=>importDialog(JSON.stringify(samples[i],null,2),true)
try{let a=localStorage.getItem('sheet-v1');if(a)doc=checkProject(JSON.parse(a));else setPreset(doc,defaultPreset())}catch{notice('Recovery unavailable')}
// Native modules initialize before DOMContentLoaded. Start the legacy UI once.
document.addEventListener('DOMContentLoaded',()=>{startStudio();refresh();ready().then(audit)},{once:true})

// Supplemental imports are measured in isolation. Only the new boxes are candidates.
async function supplementalImport(data,mode,opts){
 const source=doc,fill=mode==='Fill Empty Space',a=copy(data)
 const current=doc.pages.find(p=>!p.locked)
 check(current,'Unlock a page before importing supplemental content.')
 const stage=page()
 doc={...source,pages:[stage],groups:[],targetPages:1}
 try{
 if(a.schemaVersion==='2.0'){
 for(const g of a.groups){
 delete g.preferredPage
 for(const b of g.boxes){
 delete b.page;delete b.x;delete b.y
 if(opts.preset){b.style={...opts.preset.style,...b.style};b.layout={...opts.preset.layout,...b.layout}}
 if(opts.section)b.section=opts.section
 }
 }
 await importGroups(a,'Append')
 }else{
 for(const t of a.topics){
 const {elements,...meta}=t
 const b={...box(),title:t.title,id:t.id,meta,section:opts.section||''}
 if(opts.preset){b.layout=copy(opts.preset.layout);b.style=copy(opts.preset.style)}
 b.elements=elements.map(d=>({...element(d.type),id:d.id,data:imported(d)}))
 stage.boxes.push(b)
 }
 draw();await ready()
 pack(stage.boxes.slice(),[stage],true,true)
 }
 const incoming=boxes(),groups=doc.groups
 doc=source
 check(incoming.length,'There are no boxes to import.')
 const taken=new Set([...objects(),...(doc.groups||[])].map(o=>o.id))
 function unique(id){
 while(taken.has(id))id=uid()
 taken.add(id);return id
 }
 const map=new Map()
 for(const g of groups){const id=g.id;g.id=unique(id);map.set(id,g.id)}
 if(groups.length)(doc.groups??=[]).push(...groups)
 for(const b of incoming){
 if(b.groupId)b.groupId=map.get(b.groupId)
 b.id=unique(b.id);if(b.meta)b.meta.id=b.id
 for(const e of b.elements){e.id=unique(e.id);e.data.id=e.id}
 }
 const last=doc.pages.findLastIndex(p=>p.boxes.length||p.ink?.length)
 const areas=new Map()
 for(const [i,p] of doc.pages.entries()){
 if(p.locked||!fill&&i<last)continue
 const r=safe(p)
 if(!fill&&i===last){
 const y=Math.max(r.y,...p.boxes.map(b=>b.y+b.h+style(p).gap))
 r.h-=y-r.y;r.y=y
 }
 areas.set(p,r)
 }
 const waiting=[],session=createLayoutMeasurements(true)
 const ordered=fill?[...incoming].sort((b,c)=>c.w*c.h-b.w*b.h):incoming
 for(const b of ordered){
 if(!seatSupplement(b,areas,fill,session))waiting.push(b)
 }
 if(waiting.length&&fill&&!confirm(waiting.length+' of '+incoming.length+' boxes did not fit. Add overflow pages for those boxes? Cancel keeps your original sheet unchanged.'))throw new Error('Import canceled. Your sheet is unchanged.')
 const extra=new Map()
 for(const b of waiting){
 if(seatSupplement(b,extra,false,session))continue
 const p=page()
 doc.targetPages??=doc.pages.length
 doc.pages.push(p);extra.set(p,safe(p))
 check(seatSupplement(b,extra,false,session),'“'+b.title+'” is larger than the available page. Resize the incoming box and try again.')
 }
 return {first:incoming[0],total:incoming.length,extra:extra.size}
 }finally{doc=source}
}

// Use the same measured shapes, destination column rules and foreground
// obstacle envelopes as Pack. Only incoming topics participate in placement.
function seatSupplement(b,areas,fill,session=createLayoutMeasurements(true)){
 for(const [p,r] of areas){
   if(r.h<=0||p.locked)continue
   const used=layoutPageObstacles(p,p.boxes.slice()),s=style(p)
   p.boxes.push(b);let accepted=false
   try{
     const scope={topics:[b],mutable:[b],pages:[p],global:false,idsInScope:new Set([b.id,...b.elements.map(e=>e.id)])}
     const opts={...autoOptions(),target:doc.pages.length,gap:fill?0:s.gap},c=packContext(scope,opts,[]),rule=c.rules.get(b.id)[0]
     if(!rule)continue
     rule.area=r;c.areas[0]=r
     const measured=packMeasureExisting(b,style(b),session);let outcome;do{outcome=measured.next()}while(!outcome.done)
     const original=outcome.value?[b]:[],flexible=!anchored(b)
     let shapes=original
     if(flexible){
       if(fill&&!rule.strict&&rule.manual===null){
         const starts=[r.x,...used.map(t=>t.x+t.w)],ends=[r.x+r.w,...used.map(t=>t.x)],gaps=new Set()
         for(const x of starts)for(const end of ends){const w=Math.floor((end-x)*100)/100;if(w>=48&&w<=r.w&&Math.abs(w-b.w)>1)gaps.add(w)}
         c.extraWidths=new Map([[b.id,[...gaps].sort((x,y)=>Math.abs(b.w-x)-Math.abs(b.w-y)).slice(0,12)]])
       }
       const run=packChoices(c,session,v=>v,()=>false);do{outcome=run.next()}while(!outcome.done)
       shapes=[...original,...(outcome.value.get(b.id)||[])]
     }
     // Keep valid incoming geometry when it works. Reflow only as needed.
     for(const gap of fill?[opts.gap]:[opts.gap,0]){
       opts.gap=gap
       const spot=original.length&&packPlace(c,b,original,0,used,'Horizontal','edge')||packPlace(c,b,shapes,0,used,'Horizontal','balanced')
       if(spot){Object.assign(b,spot);accepted=true;return true}
     }
   }finally{if(!accepted)p.boxes.pop()}
 }
 return false
}
