'use strict';
const modal=$('dialog'),ai=btn('Generate AI Prompt','Generate AI Prompt','primary')
$('#file').innerHTML=btn('Import Content')+btn('Export Content')+ai
buildToolbar()
actions.Close=()=>modal.close()
function show(title,html){
 modal.innerHTML='<div style="float:right">'+btn('Close')+'</div><h2>'+title+'</h2>'+html
 if(!modal.open)modal.showModal()
}
function values(){return Object.fromEntries(all('[data-key]',modal).map(n=>[n.dataset.key,val(n)]))}
function preset(k,v){let name=prompt('Preset name');if(name)try{localStorage.setItem(k+'/'+name,JSON.stringify(v))}catch{alert('Could not save preset')}}
function presets(k,apply){
 try{return Object.keys(localStorage).filter(x=>x.startsWith(k+'/')).map(x=>{actions['load:'+x]=()=>apply(JSON.parse(localStorage.getItem(x)));return btn(x.slice(k.length+1),'load:'+x)}).join('')}catch{return ''}
}
const guide='<p>Study in ChatGPT. Generate and copy a prompt here, paste it into that same study conversation and download the resulting .cheatsheet.json. Use Import Content, check the preview and apply. Review packing and validation, refine individual boxes, save a project, then export a PDF.</p>'
actions.Help=()=>show('Study session workflow',guide+ai+'<p>Ctrl + S save, Z undo, Y or Shift + Z redo, C copy, V paste, D duplicate. Delete removes a selection. Arrows move by one pixel, Shift by ten. Escape clears selection. Ctrl-click selects siblings. Hold Alt to bypass object snapping. Drag a header to move a topic. Use the corner handle to resize.</p><p>Use $math$, **bold**, *italic* and lines starting with - for bullets. See README for graph and import syntax. Geometry uses 96 px per inch. Preview opens a real-size window. Enter the monitor diagonal and native resolution, then check the one-inch line with a ruler. Print at actual size without browser headers, footers or extra margins.</p>')
actions.New=()=>show('New project',field('Title','Untitled cheatsheet')+field('Printable pages',1)+presetField('Default layout')+buttons('Create|Import Content')+ai+'<h3>Try an example</h3>'+buttons('Circuit laws|Signals|Final exam'))
actions.Create=()=>{let v=values();if(!Number.isInteger(v['Printable pages'])||v['Printable pages']<1||v['Printable pages']>100)return alert('Use 1–100 pages')
 change(()=>{fileHandle=null;doc=fresh();doc.title=v.Title;setPreset(doc,presetList().get(v.layoutPreset)||defaultPreset());doc.pages=Array.from({length:v['Printable pages']},page)});modal.close()}
const looks={Standard:base,Compact:{body:6,padding:3,spacing:2,gap:4},'High Density':{body:6,formula:6,heading:8,padding:2,spacing:2,gap:2,line:1.1},'Black and White':{header:'#ffffff',edge:'#000000',ink:'#000000',graphColor:'#000000'},'Color-Coded Topics':{}}
function format(s=doc.style){
 show('Global formatting',Object.keys(looks).map(k=>btn(k)).join('')+presets('format',format)+'<div style="columns:2;column-gap:30px">'+styleFields(null)+'</div>'+buttons('Save format|Apply style'))
 all('[data-key]',modal).forEach(n=>{let v=s[n.dataset.key.slice(6)];if(n.type==='checkbox')n.checked=v;else n.value=v})
}
for(let k in looks)actions[k]=()=>{format({...base,...looks[k]});modal.dataset.palette=k}
actions.Formatting=()=>{modal.dataset.palette='';format()}
function readStyle(){return Object.fromEntries(Object.entries(values()).map(([k,v])=>[k.slice(6),v]))}
actions['Save format']=()=>preset('format',readStyle())
actions['Apply style']=()=>{change(()=>{doc.style=readStyle();if(modal.dataset.palette==='Color-Coded Topics')boxes().forEach((b,i)=>b.style.header??=['#e5dbff','#d2f0ed','#ffebc7'][i%3])});modal.close()}
const prefs='Academic subject|Course|Exam|Printable pages|Detail|Density|Preferred types|Grouping|Historical exam priorities|Formula naming'.split('|')
const toggles='Worked examples|Procedures|Definitions|Concepts|Short-answer theory|Common mistakes|Graphs|Tables|Conditions'.split('|')
function schema(){
 return 'Version 1.0. Root requires schemaVersion "1.0" and topics array. Optional document {title:string, subject:string, requestedPages:integer 1–100, importMode:"append", "update" or "new"}. Each topic requires title and elements array. Optional priority high/medium/low, preferredPage (1-based), preferredWidth (px). Give each topic and element a globally unique stable id starting with a letter, then letters/digits/_/- up to 100 characters. Every element needs type; name optional. The following type registry shows field shapes and sample values. Replace sample content. Required fields by type are '+Object.entries(types).map(([t,f])=>[t,requiredFields.filter(k=>k in f).join(",")]).filter(([,k])=>k).map(a=>a.join(".")).join(", ")+'.  Graph needs curves or points. Other fields optional. Use only these types:\n'+JSON.stringify(types,null,1)+'\nArrays of strings for steps, headers, definitions, curves. Table rows are arrays of strings; widths are percentages. Graph curves use x, pi, + - * / ^, sin cos abs exp sqrt log tan, explicit multiplication. For piecewise use "x^2;0;3" (expression;min;max). points are numeric [x,y] pairs. Set curves:[] for data only, stem:true for spectra. Images require embedded base64 data URLs; omit images if unavailable.'
}
const blankMode='Project — Blank Chat',projectMode='Project — Current Chat',directMode='Standalone Chat',genericMode='Generic — Custom Request'
const sources={
 [blankMode]:'Start a new conversation within a project and generate a comprehensive cheatsheet using relevant project files and instructions.',
 [projectMode]:'Extract what you learned in this specific project conversation, using project files for supporting context.',
 [directMode]:'Generate a cheatsheet using the current conversation, directly uploaded files and existing study context.',
 [genericMode]:'Provide JSON formatting and compatibility requirements for a custom request. You determine the content and scope.'
}
let sourceMode=''
function makePrompt(input){
 const v={...input},mode=v['Study source'],topic=mode===projectMode
 const notes=String(v['Additional Notes']||'').trim()
 delete v['Additional Notes']
 const config=presetList().get(v.layoutPreset)||{layout:layoutOf(),style:doc.style}
 const instructions='For revisions, reuse the exact topic and element IDs supplied by the user. Include complete replacement fields for each changed element within its original topic. Use new IDs only for additions. Set document.importMode to "update" for Update by ID. If IDs are unavailable for a revision, ask for the original JSON before attempting an in-place update.\n'+(mode===genericMode?'':'Validate solutions against the question and corrections independently of answer keys.\n')+(notes?'Additional Notes (take priority over general preferences while keeping valid JSON)\n'+notes+'\n':'')
 let intro=mode===blankMode?'This is a new chat in a project. Follow project instructions and review all relevant available project files, including lectures, assignments, historical exams and references. Identify recurring problem types without assuming prior discussion. ':topic?'You are in an existing project. Extract everything learned in THIS conversation only, from the first exchange through the latest correction. Infer its specific topic or topics from our discussion. Use available project files and instructions to clarify notation, facts and conventions for these topics only. Exclude unrelated project material and other chats. Trace each question, follow-up, worked solution, misconception, correction, shortcut, edge case and exam hint. Consolidate repetitions, keep the final corrected reasoning and explain why common wrong approaches fail. This file will be appended alongside files from other topic chats. For new topics set document.importMode to "append". Prefix all NEW IDs with a short stable topic slug. The page budget applies to the combined sheet. Do not pad or truncate this topic to fill it. ':'Use the entire existing study conversation and all directly uploaded materials, including lectures, previous exam patterns, instructor conventions, corrections, problem-solving methods and my weak areas. '
 if([objectives[2],objectives[3]].includes(v.Objective))return objectivePrompt(v,intro,notes)
 if(v.Objective===objectives[0])intro=intro.split('This file will be appended')[0]
 const goal=v.Objective===objectives[1]?'Produce only additional material. Set document.importMode to "append". ':v.Objective===objectives[0]?'Create a fresh document with document.importMode set to "new". ':''
 const brief=mode===genericMode?'Follow only my custom request and the notes below. Do not expand the scope. ':intro+'Infer unspecified preferences from context. Produce a complete academic import for Cheatsheet Builder, which handles layout locally. Group related content in logical exam order. Include descriptive formula names, units, symbols, assumptions, applicability, exceptions, common errors and ordered solution methods where relevant. Preserve important intermediate steps. Include complete formulas, variable definitions, relevant graphs and tables, worked examples, conceptual explanations and short-answer theory. Respect explicit preferences below. Prioritize past exam questions. Flag uncertainty separately. Do not invent facts or silently omit important topics to meet the page budget. Keep content editable. Use a separate formula element for each main equation, with a concise name, raw KaTeX-compatible latex, boolean display, and separate string fields for description, variables and conditions. Use inline math only for short references. Use text for prose, procedure.steps for ordered instructions and variables.definitions for glossaries. Use table elements for comparisons, never Markdown tables, screenshots or aligned spaces. Use optional headers and rectangular rows of matching length, quote even numeric cells, and use widths:[] for automatic sizing or positive percentages totaling 100. Use graph elements for plots with explicit axis bounds and labels. Keep every type and its fields directly on the element, without a data wrapper. Normally omit geometry for automatic layout.\n'+JSON.stringify(Object.fromEntries(Object.entries(v).filter(([,x])=>x&&x!=='Infer')))+'\nLayout preferences: '+JSON.stringify(config.layout)+'. Body '+config.style.body+' pt, formulas '+config.style.formula+' pt. Prefer concise procedures and narrow tables for multi-column sheets.\n'
 return goal+(v.Objective===objectives[1]?brief.replace('Produce a complete academic import','Produce only requested additions'):brief)+instructions+groupPrompt()+'\nUse raw LaTeX without delimiters in latex, $...$ for inline math in prose. Escape every backslash in JSON (e.g. "\\\\frac{a}{b}"). Example valid file:\n'+JSON.stringify(engineeringExample)+'\nValidate by parsing JSON, checking version, fields, unique stable IDs, escaping, complete coverage and math. Create and attach an actual downloadable UTF-8 file named '+(mode===genericMode?'Custom.cheatsheet.json':topic?'Course_Topic.cheatsheet.json':'Course_Exam.cheatsheet.json')+', substituting appropriate names. Return the download link and a short coverage summary with any omissions. Do not just paste JSON. Only if file creation is unavailable return the entire valid JSON in one code block without commentary inside.'
}
function projectPrefs(){
 return {'Academic subject':doc.subject,Exam:doc.title,'Printable pages':targetCount(),Density:layoutOf().density}
}
function generator(v=projectPrefs()){
 const current=v['Study source']||''
 show('Generate AI Prompt','<div id=promptMode>'+field('Study source',current,'Study source',['',...Object.keys(sources)])+'<p></p></div><div id=promptBody hidden></div>')
 const select=$('#promptMode select'),body=$('#promptBody')
 select.options[0].value='';select.options[0].textContent='Select a study source…'
 function mount(){
 sourceMode=select.value
 $('#promptMode p').textContent=sources[sourceMode]||'Choose where you intend to paste this prompt to configure generation settings.'
 body.hidden=!sourceMode
 if(!sourceMode){body.replaceChildren();return}
 const generic=sourceMode===genericMode
 body.innerHTML='<div class=promptGrid><section>'+field('Generation objective',v.Objective||(sourceMode===projectMode?objectives[1]:objectives[0]),'Objective',objectives)+(generic?'<h3>Custom request</h3><p>Describe the request here or in your chat. Supply previous IDs for updates.</p>':presetField()+prefs.map(k=>field(k,v[k]??'',k)).join('')+'<details><summary>Content preferences</summary>'+toggles.map(k=>field(k,v[k]||'Infer',k,['Infer','Yes','No'])).join('')+'</details>')+
 '<div class=promptGroup><strong>Presets</strong><div class=row>'+btn('Save preset')+(generic?'':btn('Use Current Project Settings'))+btn('Reset to Defaults')+presets('prompt',generator)+'</div></div><div class=promptGroup><strong>Reference</strong><div class=row>'+buttons('Preview Schema|Preview Example')+'</div></div></section>'+
 '<section><label for=prompt>Generated prompt</label><textarea readonly id=prompt></textarea><label for=notes>Additional Notes</label><textarea id=notes data-key="Additional Notes" placeholder="For example, emphasize op-amp saturation and include a worked example.">'+esc(v['Additional Notes']??v['Additional instructions']??'')+'</textarea><div class=row>'+btn('Copy Prompt','Copy Prompt','primary')+buttons('Download TXT|Import Generated File')+'</div><p role=status id=feedback></p></section></div>'
 if(!generic&&v.layoutPreset&&presetList().has(v.layoutPreset))$('[data-key=layoutPreset]',body).value=v.layoutPreset
 if(!generic)$('[data-key=layoutPreset]',body).oninput=e=>{
 const preset=presetList().get(e.target.value)
 $('[data-key=Density]',body).value=(preset?.layout||layoutOf()).density
 }
 body.oninput=()=>{$('#prompt').value=makePrompt(values());$('#feedback').textContent=''}
 body.oninput()
 }
 select.onchange=()=>{v={...v,...values()};mount()};mount()
}
actions['Generate AI Prompt']=()=>generator()
actions['Use Current Project Settings']=()=>generator({...values(),...projectPrefs(),layoutPreset:'Current settings'})
actions['Reset to Defaults']=()=>generator({'Study source':sourceMode})
actions['Save preset']=()=>{let v=values();preset('prompt',v);generator(v)}
actions['Copy Prompt']=async()=>{let t=makePrompt(values());$('#prompt').value=t;try{await navigator.clipboard.writeText(t);$('#feedback').textContent='Copied ✓'}catch{$('#prompt').select();$('#feedback').textContent=document.execCommand('copy')?'Copied ✓':'Press Ctrl+C'}}
actions['Download TXT']=()=>download('Study-prompt.txt',makePrompt(values()))
for(const name of ['Preview Schema','Preview Example'])actions[name]=()=>{
 const ref=document.createElement('dialog')
 ref.innerHTML='<button style="float:right">Close</button><h2>'+name+'</h2><textarea readonly style="height:58vh"></textarea>'
 $('textarea',ref).value=JSON.stringify(values().Objective===objectives[2]?{schemaVersion:'1.0',fileType:'revision',documentId:'COPY_ID',baseRevision:'COPY_REVISION',operations:name==='Preview Schema'?opFields:[{operation:'updateElement',elementId:'existingId',changes:{text:'Updated material'}}]}:name==='Preview Schema'?schema2():engineeringExample,null,2)
 $('button',ref).onclick=()=>ref.close();ref.onclose=()=>ref.remove();document.body.append(ref);ref.showModal()
}
let pending,rawSource=''
function importDialog(raw=rawSource,exampleFile=false){
 pending=null
 show('Import content',ai+'<p>Choose a JSON, Markdown or text file, or paste its contents.</p><input id=upload type=file accept=".json,.md,.txt"><textarea id=raw style="height:22vh">'+esc(raw)+'</textarea>'+'<label>Import mode<select data-key=target><option value="New document">Replace</option><option>Append</option><option>Fill Empty Space</option><optgroup label="Advanced"><option>Selected page</option><option>Selected topic</option><option>Update by ID</option><option>Apply Revision</option></optgroup></select></label><p id=modeHelp></p>'+presetField()+importOptions()+btn('Preview import')+'<div id=report></div>')
 const modeField=$('[data-key=target]',modal)
 const occupied=boxes().length||doc.pages.some(p=>p.ink?.length)||targetCount()>1
 modeField.value=occupied||sourceMode===projectMode&&!exampleFile?'Append':'New document'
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
actions['Import Content']=actions['Import Generated File']=()=>importDialog()
actions['Preview import']=()=>{
 rawSource=$('#raw').value;pending=null
 try{
 const incoming=rawSource.trim().startsWith('{')?JSON.parse(rawSource):null
 const choice=$('[data-key=target]',modal)
 if(!choice.dataset.chosen){
 const hint=incoming?.document?.importMode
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
}
async function applyImport(a,mode,opts={}){
 if(mode==='Replace')mode='New document'
 check(mode!=='Apply Revision','Preview a revision JSON first.')
 let old=copy(doc),sel=selection.slice(),p=currentPage(),target=currentBox(),added=[]
 try{
 if(['Append','Fill Empty Space'].includes(mode)){
 doc=copy(old)
 const result=await supplementalImport(a,mode,opts)
 checkProject(doc);selection=[];remember(old);rawSource='';modal.close();refresh()
 node(result.first)?.scrollIntoView({block:'nearest'})
 notice('Added '+result.total+' boxes · '+result.extra+' extra pages')
 return
 }
 if(a.schemaVersion==='2.0'){
 await importGroups(a,mode);selection=[]
 if(mode==='New document')fileHandle=null
 remember(old);rawSource='';modal.close();refresh();return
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
startStudio();refresh();ready().then(audit)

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
 const waiting=[]
 const ordered=fill?[...incoming].sort((b,c)=>c.w*c.h-b.w*b.h):incoming
 for(const b of ordered){
 if(!seatSupplement(b,areas,fill))waiting.push(b)
 }
 if(waiting.length&&fill&&!confirm(waiting.length+' of '+incoming.length+' boxes did not fit. Add overflow pages for those boxes? Cancel keeps your original sheet unchanged.'))throw new Error('Import canceled. Your sheet is unchanged.')
 const extra=new Map()
 for(const b of waiting){
 if(seatSupplement(b,extra,false))continue
 const p=page()
 doc.targetPages??=doc.pages.length
 doc.pages.push(p);extra.set(p,safe(p))
 check(seatSupplement(b,extra,false),'“'+b.title+'” is larger than the available page. Resize the incoming box and try again.')
 }
 return {first:incoming[0],total:incoming.length,extra:extra.size}
 }finally{doc=source}
}

function seatSupplement(b,areas,fill){
 for(const [p,r] of areas){
 if(r.h<=0)continue
 const used=obstacles(p,p.boxes.slice())
 for(const ink of p.ink||[]){
 if(!ink.points?.length)continue
 const padding=(ink.weight||1)/2
 used.push(bounds(ink.points.map(([x,y])=>({x:x-padding,y:y-padding,w:padding*2,h:padding*2}))))
 }
 // Measuring against the destination also accounts for page-specific typography.
 p.boxes.push(b)
 let accepted=false
 try{
 const original=copy(b),s=style(p)
 const widths=[b.w]
 const flexible=fill&&!fixedGeometry(b)&&!b.locked&&!b.elements.some(e=>e.locked||fixedGeometry(e))
 if(flexible){
 const edges=[r.x,...used.map(t=>t.x+t.w)]
 const ends=[r.x+r.w,...used.map(t=>t.x)]
 const gaps=new Set()
 for(const x of edges)for(const end of ends){
 const w=Math.floor((end-x)*100)/100
 if(w>=48&&w<=r.w&&Math.abs(w-b.w)>1)gaps.add(w)
 }
 widths.push(...[...gaps].sort((x,y)=>Math.abs(b.w-x)-Math.abs(b.w-y)).slice(0,12))
 }
 for(const w of widths){
 if(w>r.w+.01)continue
 if(w!==original.w){
 Object.assign(b,copy(original),{w})
 try{fit(b)}catch{continue}
 const inner=room(b)
 if(b.elements.some(e=>outside(e,inner)||measure(e,style(e)).wide))continue
 }
 const spot=place(b,r,used,fill?0:s.gap)||(!fill&&place(b,r,used,0))
 if(spot){Object.assign(b,spot);accepted=true;return true}
 }
 Object.assign(b,original)
 }finally{if(!accepted)p.boxes.pop()}
 }
 return false
}

actions['Repack group']=()=>{const group=currentBox()?.groupId;if(group)propose(()=>organizeTopics(boxes().filter(b=>b.groupId===group)))}
