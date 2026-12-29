'use strict'
const aiTasks={
 full:'Generate entire cheat sheet',audit:'Audit accuracy and coverage',edit:'Edit selected content',new:'Add a new box',format:'Format / organize',
 merge:'Merge into another box',move:'Move box to another page',organize:'Reorganize topics',reference:'Use screenshot, sketch or answer'
}
const aiPurposes=['Content only','Style only','Content and style']
const aiContent={procedure:'Step-by-step solutions',formula:'Formulas',example:'Worked examples',table:'Tables',text:'Concise theory',definition:'Definitions',graph:'Graphs',image:'Images / diagrams',warning:'Common mistakes',condition:'Conditions',variables:'Variable key',subheading:'Headings',divider:'Dividers'}
const aiMethods=['Edit in place','Append','Replace contents']
let aiDialog
function aiOptions(list,value){
 return [...list].map(([id,title])=>'<option value="'+esc(id)+'" '+(id===value?'selected':'')+'>'+esc(title)+'</option>').join('')
}
function aiSelect(label,id,list,value){
 return '<label>'+label+'<select id="'+id+'">'+aiOptions(list,value)+'</select></label>'
}
function aiPreferences(v){
 return Object.fromEntries(Object.entries(v).filter(([k])=>k.startsWith('include-')||['Study source','detail'].includes(k)))
}
function aiSelector({fromExplorer=false,reset=false}={}){
 const s=selectionScope(),o=s.targets[0],key=s.kind==='document'?aiRoot:s.kind==='multiple'?'@multiple':o?.id
 if(s.kind==='missing')return aiInvalid('Select a current target.')
 const prior=reset?'':$('#aiTask')?.value
 const preferences=reset?{}:{...aiDialog?.preferences,...aiPreferences(values())}
 const tasks=Object.entries(aiTasks).filter(([k])=>{
 if(k==='edit'&&o?.data?.type==='divider')return false
 if(k==='full')return s.kind==='document'
 if(k==='new')return !o?.data&&s.kind!=='multiple'
 if(k==='merge')return o?.elements&&s.kind!=='multiple'&&boxes().length>1
 if(k==='move')return o?.elements&&s.kind!=='multiple'&&doc.pages.length>1
 if(k==='organize')return s.container||o?.boxes||s.kind==='document'||s.kind==='multiple'&&o?.elements
 return true
 })
 const context=selectionContext(),nodes=aiTree()
 const sameDoc=aiDialog?.context.documentId===context.documentId
 const ex=aiDialog?.explorer||{location:aiRoot,history:[],query:''}
 aiExplorerReset(ex,nodes,key,!sameDoc)
 ex.revision=context.revision
 ex.documentId=context.documentId
 if(!fromExplorer){
  ex.location=nodes.get(key)?.parent||nodes.get(selection[0])?.parent||aiRoot
  ex.query=''
  ex.history=[]
 }
 const mounted=!!$('#aiExplorer')
 aiDialog={paths:new Map([...nodes].map(([id,n])=>[id,n.path])),key,signature:selection.join(),rev:context.revision,scope:s,context,explorer:ex,preferences}
 if(!mounted){
  $('#promptMode').innerHTML='<div class=ai-target-layout><section id=aiExplorer class=ui-panel aria-label="Target explorer"></section><section id=aiCommitted class=ui-panel aria-labelledby=aiCommittedHeading><h3 id=aiCommittedHeading>Selected target</h3><strong id=aiTargetName></strong><small id=aiTargetType></small><p id=targetPath></p><small id=aiScopeHint>Related sub-boxes can be browsed here; selecting this box authorizes only its own elements.</small></section></div><div id=aiTaskField></div>'
  aiExplorerMount(ex)
 }else if(!fromExplorer||reset)aiExplorerRender(ex)
 $('#aiTaskField').innerHTML=aiSelect('Task','aiTask',[['','Choose a task.'],...tasks],tasks.some(([id])=>id===prior)?prior:'')
 $('#aiTask').onchange=()=>{aiDialog.preferences={...aiDialog.preferences,...aiPreferences(values())};aiForm(false,aiDialog.preferences)}
 aiExplorerSummary()
 if(!fromExplorer)aiExplorerReveal()
 aiForm(false,preferences)
}
function aiInvalid(reason){
 if(!$('#aiTask')||!aiDialog)return
 const s=aiDialog,ex=s.explorer,rev=revisionKey(),id=documentKey()
 if(ex.revision!==rev||ex.documentId!==id){
  aiExplorerReset(ex,aiTree(),s.key,ex.documentId!==id)
  ex.revision=rev;ex.documentId=id
  aiExplorerRender(ex)
 }
 cancelAIExplorerClick(ex)
 s.invalid=true;s.result=null
 $('#aiTask').value='';$('#aiTask').disabled=true
 aiExplorerSummary()
 $('#promptBody').hidden=false
 $('#promptBody').innerHTML='<p role=alert></p><button id=reloadTargets>Refresh targets</button>'
 $('#promptBody p').textContent=reason
 $('#reloadTargets').onclick=()=>aiSelector({reset:true})
}
function syncAI(){
 if(!aiDialog||!modal.open||!$('#aiTask'))return
 const s=aiDialog,rev=revisionKey()
 if(s.context.documentId!==documentKey())return aiInvalid('The document was replaced. Refresh or select a target in the new document.')
 if(s.context.targets.some(t=>!find(t.id)))return aiInvalid('A target was removed. Refresh and choose a valid target.')
 if(s.rev!==rev)return aiInvalid('The sheet changed. Refresh or select a target to use its latest contents.')
 if(s.signature!==selection.join())return aiSelector({fromExplorer:!!s.explorer.committing})
}
function aiForm(keep=false,preferences={}){
 const task=$('#aiTask').value,body=$('#promptBody')
 const old=keep?values():{},s=aiDialog.scope,o=s.targets[0],single=s.kind!=='multiple'
 aiDialog.result=null
 body.hidden=!task;body.replaceChildren()
 if(!task)return
 const full=task==='full',ref=task==='reference',box=!!o?.elements&&single,item=!!o?.data
 const canNew=!item&&single
 const purpose=ref?old.purpose||aiPurposes[0]:task==='format'?'Style only':'Content only'
 const action=ref?(purpose==='Style only'?'format':canNew&&old.use==='Create new box'?'new':'edit'):task
 const content=['full','edit','new'].includes(action),style=action==='format'||purpose==='Content and style'
 let html=''
 if(ref){
 html+=field('Use reference for',purpose,'purpose',aiPurposes)
 if(canNew&&action!=='format')html+=field('Destination',action==='new'?'Create new box':'Update selected target','use',['Update selected target','Create new box'])
 html+=field('Reference type',old.medium||'Screenshot','medium',['Screenshot','Sketch','Copied text / Markdown','AI answer','Example box'])
 if(content)html+=field('Fidelity','Faithful transfer','fidelity',['Faithful transfer','Adapt to my instructions'])
 html+='<label for=reference>Paste the reference or attach it alongside the prompt in the external chat.</label><textarea id=reference data-key=reference placeholder="Optional text, answer or math"></textarea>'
 }
 if(full){
 const c=aiDialog.context.settings
 html+='<p class=aiHint>'+c.pages+(c.pages===1?' page · ':' pages · ')+c.width+' × '+c.height+' in · '+(c.width>c.height?'Landscape':'Portrait')+' · margins '+c.margins.join(' / ')+' in · '+esc(c.layout.density)+' density. Change these in document settings.</p>'
 html+=field('Subject',doc.subject,'subject')+field('Exam topics','','topics')+field('Exam priorities','','priorities')+field('Grouping','','grouping')+field('Formula naming','','naming')
 }
 if(action==='new'||action==='move'||action==='merge'){
 const options=(action==='merge'?boxes():doc.pages).filter(t=>!locked(t)&&t!==o&&!(action==='move'&&t===s.page))
 if(action==='new'&&o)html+='<p>Insert '+(box?'a related sub-box under ':'a box on ')+esc(aiDialog.paths.get(o.id))+'. Existing contents will be retained.</p>'
 else html+=aiSelect(action==='merge'?'Destination box':'Destination page','aiDestination',[['','Choose destination…'],...options.map(t=>[t.id,aiDialog.paths.get(t.id)])])
 if(action==='merge')html+='<p>All elements move to the destination. The empty source box will be removed.</p>'
 }
 if(action==='edit'&&!item)html+=field('Content action',ref&&box?'Replace contents':'Edit in place','method',box?aiMethods:aiMethods.slice(0,2))
 if(s.kind==='page'){
 const a=safe(o),free=Math.max(0,1-sum(o.boxes.map(b=>b.w*b.h))/(a.w*a.h))
 html+='<p class=aiHint>'+Math.round(a.w)+' × '+Math.round(a.h)+' px usable · '+Math.round(free*100)+'% outside boxes</p>'
 }
 if(action==='edit'&&item&&single){
 const specific={formula:'Notation and equation changes',table:'Rows, columns or cells to edit',graph:'Curves, points or axis labels',image:'Image or caption changes',diagram:'Diagram or caption changes',procedure:'Step changes'}
 html+=field(specific[o.data.type]||'Wording or content changes','','elementRequest')
 }
 if(action==='edit'&&item)html+='<p>Edit '+esc(single?o.data.type:'selected element')+' fields only. Keep the element ID and type.</p>'
 if(content){
 html+=field('Detail',ref?'Match reference':'Balanced','detail',['Match reference','Brief','Balanced','Detailed'])
 if(!item)html+='<h3>Include in the answer</h3><div class=aiTypes>'+Object.entries(aiContent).map(([k,label])=>field(label,false,'include-'+k)).join('')+'</div>'
 }
 if(!full&&action!=='audit'){
 if(content&&!ref)html+=field('Also allow formatting',false,'format')
 if(style)html+=field('Presentation goals','','presentation')+field('Spacing and density','Keep current','density',['Keep current','Compact','Balanced','Roomier'])
 if(!['new','merge','move'].includes(action))html+=field('Allow reflow within target',action!=='format','fit')
 if(['document','page'].includes(s.kind))html+=field('Allow reflow of other boxes within target',false,'wider')
 if(action==='organize'||action==='edit'&&!item&&!ref)html+=field('Allow explicit deletions',false,'remove')
 }
 html+='<label for=notes>Additional instructions</label><textarea id=notes data-key=notes placeholder="Describe what to change or emphasize"></textarea>'+
 '<details><summary>Source and preferences</summary>'+field('Study source','Any external chat','Study source',['Any external chat',...Object.keys(sources)])+'<p id=sourceHint></p><div class=row>'+btn('Save preset')+btn('Reset to Defaults')+'</div><div id=aiPresets></div></details>'
 body.innerHTML='<div class=promptGrid><section>'+html+'</section><section><h3>Prompt preview</h3><textarea id=prompt readonly aria-label="Generated prompt"></textarea><p id=feedback role=status></p><div class=row>'+btn('Copy Prompt','Copy Prompt','primary')+btn('Download TXT')+btn('Download context','AI context')+'</div><div class="row promptGroup">'+buttons('Preview Schema|Preview Example|Import Generated File')+'</div></section></div>'
 $('[data-key="Study source"]',body).setAttribute('aria-describedby','sourceHint')
 aiDialog.action=action
 aiDialog.task=task
 aiDialog.style=style
 aiDialog.invalid=false
 const retained=keep?aiPreferences(old):preferences
 for(const n of all('[data-key]',body)){
 const v=retained[n.dataset.key]
 if(v===undefined)continue
 if(n.type==='checkbox')n.checked=!!v
 else if(n.tagName==='SELECT'&&[...n.options].some(o=>o.value===v))n.value=v
 }
 $('#aiPresets').innerHTML=presets('prompt',v=>{
 for(const n of all('[data-key]',body)){
 const k=n.dataset.key
 if(!k.startsWith('include-')&&!['Study source','detail'].includes(k))continue
 if(v[k]!==undefined){if(n.type==='checkbox')n.checked=v[k];else n.value=v[k]}
 }
 refreshAI()
 })
 body.oninput=e=>{
 if(['purpose','use'].includes(e.target.dataset.key))return aiForm(true)
 if(e.target.dataset.key==='fit'){const n=$('[data-key=wider]',body);if(n){n.parentElement.hidden=!e.target.checked;n.checked=false}}
 if(e.target.dataset.key==='method'){
 const deletion=$('[data-key=remove]',body)
 if(deletion){deletion.checked=false;deletion.parentElement.hidden=e.target.value!=='Edit in place'}
 }
 if(e.target.id==='aiDestination'||e.target.dataset.key==='method'){
 $('#notes').value=''
 if($('#reference'))$('#reference').value=''
 }
 refreshAI()
 }
 refreshAI()
}

function aiState(o){
 const result={id:o.id,title:o.title,groupId:o.groupId,foundation:o.foundation,section:o.section,label:o.label,
 x:o.x,y:o.y,w:o.w,h:o.h,style:o.style,layout:o.layout,manual:o.manual,locked:o.locked,positionLock:o.positionLock,sizeLock:o.sizeLock,overlap:o.overlap}
 if(o.data){
 const {src,...data}=dataFields(o.data)
 Object.assign(result,{data,role:o.role,boxed:o.boxed,vertical:o.vertical,frame:o.frame})
 if(src)result.assetId=o.id
 }else if(o.boxes){
 result.bounds=safe(o);result.freeAreaPx2=Math.max(0,result.bounds.w*result.bounds.h-sum(o.boxes.map(b=>b.w*b.h)))
 result.boxes=o.boxes.map(aiState)
 }else result.elements=o.elements.map(aiState)
 return result
}
function aiDocument(){
 return {title:doc.title,subject:doc.subject,requestedPages:targetCount(),width:doc.width,height:doc.height,margins:doc.margins,
 layout:layoutOf(),style:doc.style,adjustments:adjustment(),importMode:'new'}
}
function makePrompt(v){
 const current=aiDocument()
 if(v.subject)current.subject=v.subject
 return ['Create a complete, study-ready exam cheat sheet in one downloadable UTF-8 file Study.cheatsheet.json.',
 'Use the supplied exam topics and available materials. Prioritize past exam questions, corrected reasoning, foundational definitions, equations with conditions, worked steps and common mistakes. Check answers independently. Use concise notation. Match the requested coverage and density to the actual page budget. Report coverage or fit tradeoffs separately. Do not silently drop important topics.',
 'Use this document configuration, replacing the title as appropriate: '+JSON.stringify(current),
 'Return a fresh grouped document, with rectangular rows in tables. Prefer automatic geometry. The following example demonstrates structure only. Do not reuse its topic, page count or dimensions.',
 'Example valid file:\n'+JSON.stringify({...engineeringExample,document:current}),groupPrompt(),
 'For this task use importMode new only, never update or append.'].join('\n')
}
function scopedContract(t){
 const keys=permittedAI(t)
 const operations=Object.fromEntries(keys.map(k=>[k,scopedFields[k]]))
 const envelope={schemaVersion:'1.0',fileType:'scoped',requestId:t.requestId,documentId:t.documentId,baseRevision:t.baseRevision,targetIds:t.targetIds,operations:[]}
 const rules=['Return one downloadable UTF-8 Changes.scoped.json. Copy this envelope exactly and populate operations: '+JSON.stringify(envelope),
 'Each operation is a flat object with "operation" equal to one allowed name and exactly its listed fields. A trailing ? denotes an optional field, omit the ? in JSON. '+JSON.stringify(operations),
 'Only change authorized IDs. Keep omitted content, ordering, IDs, locks and other settings intact. Never return a complete sheet. Optional top-level notes is a string for limitations.']
 if(keys.includes('addTopic'))rules.push('Supply topic {id,title,elements} and pageId '+t.destination+'. Create one new box. The builder handles parent membership and placement.')
 if(keys.includes('mergeTopic'))rules.push('Merge source topicId into destinationId by moving every element in sequence, then removing the empty source. Do not manually delete or duplicate them.')
 if(keys.includes('moveTopic'))rules.push('moveTopic moves the entire box to an authorized pageId.')
 if(keys.includes('moveElement'))rules.push('moveElement uses destination topicId. Index is zero-based.')
 if(keys.includes('updateTopic'))rules.push('updateTopic changes may contain title and section only.')
 if(keys.includes('replaceContents'))rules.push('Replace the entire element list of this topic. Reuse IDs only for corresponding elements of the same type. Keep the box identity.')
 if(keys.includes('updateElement'))rules.push('updateElement changes contains only changed data fields of the existing type, without id or type.')
 if(keys.some(k=>['addTopic','addElement','replaceContents','updateElement'].includes(k))){
 const shapes=t.element&&t.element!=='multiple'?{[t.element]:types[t.element]}:types
 rules.push('New elements need a unique id (letter followed by up to 99 letters, digits, _ or -), type, optional name and the fields for their type. Use these field shapes, substituting real values: '+JSON.stringify(shapes))
 if(!t.element||t.element==='multiple'||t.element==='table')rules.push('Use rectangular string rows in tables. Use arrays of strings for steps and definitions.')
 }
 if(t.task==='new'&&t.format)rules.push('Style only the IDs created by addTopic, after that operation.')
 if(t.format)rules.push('updateFormatting changes is a subset of these native style fields: '+JSON.stringify(Object.fromEntries(Object.entries(base).filter(([k])=>k!=='minimum')))+'. Body, heading and formula are pt. Dimensions and gaps are CSS px (96/in). updateLayout changes can use x,y,w,h for boxes or elements, relative to paper or inner box, and columns,inside,columnGap for pages or boxes. Table widths are percentages. Respect locked or manual geometry. Never lower the document minimum.')
 return {rules:rules.join('\n'),schema:{envelope,operations}}
}
function rootsForExample(targets){
 for(const o of targets.length?targets:doc.pages){if(o.data)return o;const found=rootsForExampleInner(o);if(found)return found}
 function rootsForExampleInner(o){return o.elements?.[0]||o.boxes?.find(b=>b.elements.length)?.elements[0]}
}
function assembleAI(){
 const {scope:s,context:c,action,task,style:styled,paths}=aiDialog
 const v=values(),o=s.targets[0],full=action==='full',dest=$('#aiDestination')?.value
 check(!aiDialog.invalid&&c.revision===revisionKey()&&c.documentId===documentKey()&&aiDialog.signature===selection.join(),'The selection or sheet changed. Refresh the target.')
 if($('#aiDestination'))check(dest&&find(dest),'Choose a destination to authorize this change.')
 if(!full&&action!=='audit')check(!s.targets.some(o=>locked(o)),'Select an unlocked target before generating.')
 const label=$('#targetPath').textContent
 const t={documentId:c.documentId,baseRevision:c.revision,requestId:uid(),targetIds:selection.length?[...selection]:[documentKey()],
 kind:s.kind,element:s.kind==='multiple'&&o?.data?'multiple':o?.data?.type,task:action,method:v.method,format:styled||!!v.format,remove:!!v.remove&&(!v.method||v.method==='Edit in place'),
 fit:v.fit??true,wider:!!v.wider&&v.fit!==false,parentId:action==='new'&&o?.elements?o.id:undefined,
 destination:dest||(action==='new'?s.page?.id:undefined),label,description:aiTasks[task]+(v.method?' · '+v.method:'')+(dest?' → '+paths.get(dest):'')}
 const instructions=['Use only the provided context, this conversation and material actually available to you. Ask for missing sources. Do not assume access to any other chat or local files.',
 sources[v['Study source']]||'', 'Task: '+t.description,'Selected Target: '+label]
 if(v['Study source']===projectMode)instructions.push('Focus on THIS conversation only and the final corrected reasoning.')
 if(v.fit===false)delete v.wider
 if(!t.remove)delete v.remove
 const options=Object.fromEntries(Object.entries(v).filter(([k,x])=>!k.startsWith('include-')&&k!=='Study source'&&x!==''))
 instructions.push('Requested options: '+JSON.stringify(options))
 if(!full&&action!=='audit'){
 instructions.push(t.fit?'Allow fitting within the authorized target. Keep unrelated objects unchanged.':'Keep current placement and dimensions. No automatic reflow.')
 if(!t.format)instructions.push('Preserve existing visual styles. Omit presentation fields (display, widths, ratio, crop, grid, stem) for existing objects. Do not send formatting or layout operations.')
 if(t.method==='Append')instructions.push('Supplement only. Preserve all existing elements and their order.')
 if(t.task==='new')instructions.push('Insert one new native editable '+(t.parentId?'sub-box':'box')+'. Never replace an existing object.')
 }
 const include=Object.keys(aiContent).filter(k=>v['include-'+k])
 if(include.length)instructions.push('Include these content types where applicable: '+include.map(k=>aiContent[k]).join(', ')+'.')
 if(task==='reference'){
 instructions.push('Use the supplied '+v.medium+' as a reference. Ask for it if missing. Translate visible text, math and tables into native editable elements. Never submit a flattened screenshot. Ask about unreadable details instead of guessing. Report unsupported features and identify the closest supported approximation.')
 if(v.fidelity==='Faithful transfer')instructions.push('Keep exact wording, depth, equation notation, step order, grouping and hierarchy. Do not summarize. Match presentation only when formatting is authorized.')
 }
 if(action==='format')instructions.push('Style only. Keep all existing subject content. No new facts, educational content, deletions or content edits. Translate the visual example into supported styles and layout.')
 instructions.push('Use raw LaTeX in latex, $...$ for inline math in prose. Double backslashes in JSON. Use aligned LaTeX for explicit equation breaks. Images need genuine embedded base64 image data. Never invent assets or placeholders. Check JSON syntax and all required fields.')
 let example={...engineeringExample,document:aiDocument()},schema,context
 if(full){instructions.push(makePrompt(v));schema=schema2()}
 else if(action==='audit'){
 context={path:label,targets:(s.kind==='document'?doc.pages:s.targets).map(aiState)}
 const serialized=JSON.stringify(context)
 instructions.push('Return a human-readable audit only. Check accuracy, exam coverage, duplicate material and gaps. Reference the relevant IDs and identify uncertainty. No changes or import file.',
 serialized.length>24000?'Use the attached Selected-context.json. Ask for it if missing.':serialized)
 }
 else{
 const contract=scopedContract(t)
 schema=contract.schema
 const operation=Object.keys(schema.operations)[0]
 const first=o||doc.pages[0]
 const sample={topicId:o?.elements?o.id:'TOPIC_ID',elementId:o?.data?o.id:'ELEMENT_ID',targetId:first.id,destinationId:t.destination||'DESTINATION_ID',pageId:t.destination||'PAGE_ID',changes:operation==='updateFormatting'?{body:7}:{[Object.keys(types[t.element]||types.text)[0]]:Object.values(types[t.element]||types.text)[0]},element:{id:'newText',type:'text',text:'Example'},topic:{id:'newBox',title:'Example',elements:[{id:'newText',type:'text',text:'Example'}]}}
 if(operation==='updateElement'&&!t.element){const e=rootsForExample(s.targets);if(e){sample.elementId=e.id;sample.changes={name:e.data.name||e.data.type}}}
 sample.elements=[sample.element]
 example={...schema.envelope,operations:[{operation,...Object.fromEntries(schema.operations[operation].filter(k=>!k.endsWith('?')).map(k=>[k,sample[k]]))}]}
 const roots=s.kind==='document'?doc.pages:s.targets
 const selected=action==='new'?[]:roots.map(aiState)
 context={scope:s.kind,path:label,targetIds:t.targetIds,targets:selected,permissions:{format:t.format,fit:t.fit,neighborReflow:t.wider,remove:t.remove},
 constraints:c.targets,minimum:doc.style.minimum,offsets:adjustment()}
 if(t.parentId)context.parentId=t.parentId
 if(t.destination){
 const d=find(t.destination)
 context.destination=d.boxes?{id:d.id,path:paths.get(d.id),bounds:safe(d),occupied:d.boxes.map(b=>[b.x,b.y,b.w,b.h])}:aiState(d)
 }
 if(s.kind==='document'&&action!=='new')context.groups=doc.groups
 if(s.kind==='document'||s.kind==='page'||t.format)context.paper={width:doc.width,height:doc.height,margins:doc.margins,layout:layoutOf(),defaults:doc.style}
 instructions.push(contract.rules)
 const serialized=JSON.stringify(context)
 if(serialized.length>24000)instructions.push('Read the accompanying Selected-context.json before creating the update. Ask for the file if it is missing.')
 else instructions.push('Current editable state: '+serialized)
 }
 return {text:instructions.filter(Boolean).join('\n\n'),ticket:full||action==='audit'?null:t,context,schema,example}
}

function refreshAI(){
 const state=aiDialog
 if(!state||!$('#prompt'))return
 state.result=null
 const source=values()['Study source']
 $('#sourceHint').textContent=sources[source]||'No project or earlier conversation required.'
 try{
 const result=assembleAI()
 state.result=result
 $('#prompt').value=result.text
 const large=result.context&&JSON.stringify(result.context).length>24000
 $('#feedback').textContent=large?'Attach Selected-context.json with this prompt.':'Attach any external materials in the AI chat.'
 $('#prompt').oncopy=()=>{if(result.ticket)rememberAI(result.ticket)}
 }catch(e){$('#feedback').textContent=e.message;$('#prompt').value=''}
 for(const n of all('#promptBody section:last-child button')){n.disabled=!state.result;if(['Preview Schema','Preview Example','Import Generated File'].includes(n.dataset.cmd))n.hidden=state.task==='audit'}
 $('[data-cmd="AI context"]',modal).hidden=!state.result?.context
}
function currentAI(){
 syncAI()
 const result=aiDialog?.result
 if(!result||aiDialog.invalid||!$('#prompt'))return
 if(result.ticket)rememberAI(result.ticket)
 return result
}
actions['Generate AI Prompt']=()=>{
 if(modal.open)modal.close()
 cancelAIExplorerClick();aiDialog=null
 dialogFrame(modal,'Generate AI Prompt','<div id=promptMode></div><div id=promptBody hidden></div>','generator')
 modal.show()
 aiSelector()
 focusSurface(modal)
}
actions['Copy Prompt']=async()=>{
 const r=currentAI();if(!r)return
 const feedback=$('#feedback')
 try{await navigator.clipboard.writeText(r.text);feedback.textContent='Copied ✓'}
 catch{$('#prompt').select();feedback.textContent=document.execCommand('copy')?'Copied ✓':'Press Ctrl+C'}
}
actions['Download TXT']=()=>{const r=currentAI();if(r)download('Study-prompt.txt',r.text)}
actions['AI context']=()=>{const r=currentAI();if(r?.context)download('Selected-context.json',r.context)}
actions['Reset to Defaults']=()=>{aiDialog.preferences={};aiForm()}
actions['Save preset']=()=>preset('prompt',Object.fromEntries(Object.entries(values()).filter(([k])=>k.startsWith('include-')||['Study source','detail'].includes(k))))
for(const name of ['Preview Schema','Preview Example'])actions[name]=()=>{
 const r=currentAI();if(!r)return
 const ref=document.createElement('dialog')
 dialogFrame(ref,name,'<textarea aria-label="'+name+'" readonly spellcheck=false></textarea>','reference')
 styleControls(ref)
  $('textarea',ref).value=JSON.stringify(name==='Preview Schema'?r.schema:r.example,null,2)
 ref.onclose=()=>ref.remove();document.body.append(ref);ref.showModal();focusSurface(ref)
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&modal.open&&$('#aiTask')&&!$('dialog:modal')){e.preventDefault();e.stopImmediatePropagation();modal.close()}
},true)
modal.addEventListener('close',()=>{if(!modal.open){cancelAIExplorerClick();aiDialog=null}})


