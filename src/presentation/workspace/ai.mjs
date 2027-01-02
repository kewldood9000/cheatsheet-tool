import {academicLocations,referencedLocations} from '../../domain/document/hierarchy.mjs'
// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createAi({aiExplorerPort,appPort,dialogsPort,groupsPort,layoutPort,modelPort,revisionsPort,scopedPort,surfacesPort,toolbarPort,clipboardPort}){
const aiTasks={
 full:'Generate entire cheat sheet',outline:'Generate V0 academic outline',populate:'Populate selected branch',audit:'Audit accuracy and coverage',edit:'Edit selected content',new:'Add a new box',format:'Format / organize',
 merge:'Merge into another box',move:'Move box to another page',organize:'Reorganize topics',reference:'Use screenshot, sketch or answer'
}
const aiPurposes=['Content only','Style only','Content and style']
const aiContent={procedure:'Step-by-step solutions',formula:'Formulas',example:'Worked examples',table:'Tables',text:'Concise theory',definition:'Definitions',graph:'Graphs',image:'Images / diagrams',warning:'Common mistakes',condition:'Conditions',variables:'Variable key',subheading:'Headings',divider:'Dividers'}
const aiMethods=['Edit in place','Append','Replace contents']
let aiDialog
function aiOptions(list,value){
 return [...list].map(([id,title])=>'<option value="'+modelPort.esc(id)+'" '+(id===value?'selected':'')+'>'+modelPort.esc(title)+'</option>').join('')
}
function aiSelect(label,id,list,value){
 return '<label>'+label+'<select id="'+id+'">'+aiOptions(list,value)+'</select></label>'
}
function aiPreferences(v){
 return Object.fromEntries(Object.entries(v).filter(([k])=>k.startsWith('include-')||['Study source','detail'].includes(k)))
}
function aiSelector({fromExplorer=false,reset=false}={}){
 const s=modelPort.selectionScope(),o=s.targets[0],key=s.kind==='document'?aiExplorerPort.aiRoot:s.kind==='multiple'?'@multiple':o?.id
 if(s.kind==='missing')return aiInvalid('Select a current target.')
 const prior=reset?'':modelPort.$('#aiTask')?.value
 const preferences=reset?{}:{...aiDialog?.preferences,...aiPreferences(dialogsPort.values())}
 const tasks=Object.entries(aiTasks).filter(([k])=>{
 if(k==='edit'&&o?.data?.type==='divider')return false
 if(['full','outline'].includes(k))return s.kind==='document'
 if(k==='populate')return s.kind==='branch'
 if(s.kind==='branch'){if(['new','merge','move','reference'].includes(k))return false;if(k!=='audit'&&!modelPort.branchTopics(o.id).length)return false}
 if(k==='new')return !o?.data&&s.kind!=='multiple'
 if(k==='merge')return o?.elements&&s.kind!=='multiple'&&modelPort.boxes().length>1
 if(k==='move')return o?.elements&&s.kind!=='multiple'&&modelPort.currentProject().pages.length>1
 if(k==='organize')return s.container||o?.boxes||s.kind==='document'||s.kind==='multiple'&&o?.elements
 return true
 })
 const context=toolbarPort.selectionContext(),nodes=aiExplorerPort.aiTree()
 const sameDoc=aiDialog?.context.documentId===context.documentId
 const ex=aiDialog?.explorer||{location:aiExplorerPort.aiRoot,history:[],query:''}
 aiExplorerPort.aiExplorerReset(ex,nodes,key,!sameDoc)
 ex.revision=context.revision
 ex.documentId=context.documentId
 if(!fromExplorer){
  ex.location=nodes.get(key)?.parent||nodes.get(modelPort.selection[0])?.parent||aiExplorerPort.aiRoot
  ex.query=''
  ex.history=[]
 }
 const mounted=!!modelPort.$('#aiExplorer')
 aiDialog={paths:new Map([...nodes].map(([id,n])=>[id,n.path])),key,signature:modelPort.selection.join(),rev:context.revision,scope:s,context,explorer:ex,preferences}
 if(!mounted){
  modelPort.$('#promptMode').innerHTML='<div class=ai-target-layout><section id=aiExplorer class=ui-panel aria-label="Target explorer"></section><section id=aiCommitted class=ui-panel aria-labelledby=aiCommittedHeading><h3 id=aiCommittedHeading>Selected target</h3><strong id=aiTargetName></strong><small id=aiTargetType></small><p id=targetPath></p><small id=aiScopeHint>Related sub-boxes can be browsed here; selecting this box authorizes only its own elements.</small></section></div><div id=aiTaskField></div>'
  aiExplorerPort.aiExplorerMount(ex)
 }else if(!fromExplorer||reset)aiExplorerPort.aiExplorerRender(ex)
 modelPort.$('#aiTaskField').innerHTML=aiSelect('Task','aiTask',[['','Choose a task.'],...tasks],tasks.some(([id])=>id===prior)?prior:'')
 modelPort.$('#aiTask').onchange=()=>{aiDialog.preferences={...aiDialog.preferences,...aiPreferences(dialogsPort.values())};aiForm(false,aiDialog.preferences)}
 aiExplorerPort.aiExplorerSummary()
 if(!fromExplorer)aiExplorerPort.aiExplorerReveal()
 aiForm(false,preferences)
}
function aiInvalid(reason){
 if(!modelPort.$('#aiTask')||!aiDialog)return
 const s=aiDialog,ex=s.explorer,rev=revisionsPort.revisionKey(),id=revisionsPort.documentKey()
 if(ex.revision!==rev||ex.documentId!==id){
  aiExplorerPort.aiExplorerReset(ex,aiExplorerPort.aiTree(),s.key,ex.documentId!==id)
  ex.revision=rev;ex.documentId=id
  aiExplorerPort.aiExplorerRender(ex)
 }
 aiExplorerPort.cancelAIExplorerClick(ex)
 s.invalid=true;s.result=null
 modelPort.$('#aiTask').value='';modelPort.$('#aiTask').disabled=true
 aiExplorerPort.aiExplorerSummary()
 modelPort.$('#promptBody').hidden=false
 modelPort.$('#promptBody').innerHTML='<p role=alert></p><button id=reloadTargets>Refresh targets</button>'
 modelPort.$('#promptBody p').textContent=reason
 modelPort.$('#reloadTargets').onclick=()=>aiSelector({reset:true})
}
function syncAI(){
 if(!aiDialog||!dialogsPort.modal.open||!modelPort.$('#aiTask'))return
 const s=aiDialog,rev=revisionsPort.revisionKey()
 if(s.context.documentId!==revisionsPort.documentKey())return aiInvalid('The document was replaced. Refresh or select a target in the new document.')
 if(s.context.targets.some(t=>!modelPort.find(t.id)))return aiInvalid('A target was removed. Refresh and choose a valid target.')
 if(s.rev!==rev)return aiInvalid('The sheet changed. Refresh or select a target to use its latest contents.')
 if(s.signature!==modelPort.selection.join())return aiSelector({fromExplorer:!!s.explorer.committing})
}
function aiForm(keep=false,preferences={}){
 const task=modelPort.$('#aiTask').value,body=modelPort.$('#promptBody')
 const old=keep?dialogsPort.values():{},s=aiDialog.scope,o=s.targets[0],single=s.kind!=='multiple'
 aiDialog.result=null
 body.hidden=!task;body.replaceChildren()
 if(!task)return
 const full=['full','outline'].includes(task),ref=task==='reference',box=!!o?.elements&&single,item=!!o?.data
 const canNew=!item&&single
 const purpose=ref?old.purpose||aiPurposes[0]:task==='format'?'Style only':'Content only'
 const action=ref?(purpose==='Style only'?'format':canNew&&old.use==='Create new box'?'new':'edit'):task
 const content=['full','outline','populate','edit','new'].includes(action),style=action==='format'||purpose==='Content and style'
 let html=''
 if(ref){
 html+=appPort.field('Use reference for',purpose,'purpose',aiPurposes)
 if(canNew&&action!=='format')html+=appPort.field('Destination',action==='new'?'Create new box':'Update selected target','use',['Update selected target','Create new box'])
 html+=appPort.field('Reference type',old.medium||'Screenshot','medium',['Screenshot','Sketch','Copied text / Markdown','AI answer','Example box'])
 if(content)html+=appPort.field('Fidelity','Faithful transfer','fidelity',['Faithful transfer','Adapt to my instructions'])
 html+='<label for=reference>Paste the reference or attach it alongside the prompt in the external chat.</label><textarea id=reference data-key=reference placeholder="Optional text, answer or math"></textarea>'
 }
 if(full){
 const c=aiDialog.context.settings
 html+='<p class=aiHint>'+c.pages+(c.pages===1?' page · ':' pages · ')+c.width+' × '+c.height+' in · '+(c.width>c.height?'Landscape':'Portrait')+' · margins '+c.margins.join(' / ')+' in · '+modelPort.esc(c.layout.density)+' density. Change these in document settings.</p>'
 html+=appPort.field('Subject',modelPort.currentProject().subject,'subject')+appPort.field('Exam topics','','topics')+appPort.field('Exam priorities','','priorities')+appPort.field('Grouping','','grouping')+appPort.field('Formula naming','','naming')
 }
 if(['new','move','merge','populate'].includes(action)){
 const options=(action==='merge'?modelPort.boxes():modelPort.currentProject().pages).filter(t=>!modelPort.locked(t)&&t!==o&&!(action==='move'&&t===s.page))
 if(action==='new'&&o)html+='<p>Insert '+(box?'a related sub-box under ':'a box on ')+modelPort.esc(aiDialog.paths.get(o.id))+'. Existing contents will be retained.</p>'
 else html+=aiSelect(action==='merge'?'Destination box':'Destination page','aiDestination',[['','Choose destination…'],...options.map(t=>[t.id,aiDialog.paths.get(t.id)])])
 if(action==='merge')html+='<p>All elements move to the destination. The empty source box will be removed.</p>'
 }
 if(full)html+=appPort.field('Reference style','Formula / method','referenceStyle',['Formula / method','Worked solutions','Hybrid'])+appPort.field('Permitted resources and constraints','','examConstraints')
 if(action==='edit'&&!item)html+=appPort.field('Content action',ref&&box?'Replace contents':'Edit in place','method',box?aiMethods:aiMethods.slice(0,2))
 if(s.kind==='page'){
 const a=modelPort.safe(o),free=Math.max(0,1-modelPort.sum(o.boxes.map(b=>b.w*b.h))/(a.w*a.h))
 html+='<p class=aiHint>'+Math.round(a.w)+' × '+Math.round(a.h)+' px usable · '+Math.round(free*100)+'% outside boxes</p>'
 }
 if(action==='edit'&&item&&single){
 const specific={formula:'Notation and equation changes',table:'Rows, columns or cells to edit',graph:'Curves, points or axis labels',image:'Image or caption changes',diagram:'Diagram or caption changes',procedure:'Step changes'}
 html+=appPort.field(specific[o.data.type]||'Wording or content changes','','elementRequest')
 }
 if(action==='edit'&&item)html+='<p>Edit '+modelPort.esc(single?o.data.type:'selected element')+' fields only. Keep the element ID and type.</p>'
 if(content){
 html+=appPort.field('Detail',ref?'Match reference':'Balanced','detail',['Match reference','Brief','Balanced','Detailed'])
 if(!item)html+='<h3>Include in the answer</h3><div class=aiTypes>'+Object.entries(aiContent).map(([k,label])=>appPort.field(label,false,'include-'+k)).join('')+'</div>'
 }
 if(!full&&action!=='audit'){
 if(content&&!ref&&action!=='populate')html+=appPort.field('Also allow formatting',false,'format')
 if(action==='edit')html+=appPort.field('Allow academic reference changes',false,'academic')
 if(style)html+=appPort.field('Presentation goals','','presentation')+appPort.field('Spacing and density','Keep current','density',['Keep current','Compact','Balanced','Roomier'])
 if(!['new','merge','move'].includes(action))html+=appPort.field('Allow reflow within target',action!=='format','fit')
 if(['document','page','branch'].includes(s.kind))html+=appPort.field('Allow reflow of other boxes within target',false,'wider')
 if(action==='organize'||action==='edit'&&!item&&!ref)html+=appPort.field('Allow explicit deletions',false,'remove')
 }
 html+='<label for=notes>Additional instructions</label><textarea id=notes data-key=notes placeholder="Describe what to change or emphasize"></textarea>'+
 '<details><summary>Source and preferences</summary>'+appPort.field('Study source','Any external chat','Study source',['Any external chat',...Object.keys(dialogsPort.sources)])+'<p id=sourceHint></p><div class=row>'+appPort.btn('Save preset')+appPort.btn('Reset to Defaults')+'</div><div id=aiPresets></div></details>'
 body.innerHTML='<div class=promptGrid><section>'+html+'</section><section><h3>Prompt preview</h3><textarea id=prompt readonly aria-label="Generated prompt"></textarea><p id=feedback role=status></p><div class=row>'+appPort.btn('Copy Prompt','Copy Prompt','primary')+appPort.btn('Download TXT')+appPort.btn('Download context','AI context')+'</div><div class="row promptGroup">'+appPort.buttons('Preview Schema|Preview Example|Import Generated File')+'</div></section></div>'
 modelPort.$('[data-key="Study source"]',body).setAttribute('aria-describedby','sourceHint')
 aiDialog.action=action
 aiDialog.task=task
 aiDialog.style=style
 aiDialog.invalid=false
 const retained=keep?aiPreferences(old):preferences
 for(const n of modelPort.all('[data-key]',body)){
 const v=retained[n.dataset.key]
 if(v===undefined)continue
 if(n.type==='checkbox')n.checked=!!v
 else if(n.tagName==='SELECT'&&[...n.options].some(o=>o.value===v))n.value=v
 }
 modelPort.$('#aiPresets').innerHTML=dialogsPort.presets('prompt',v=>{
 for(const n of modelPort.all('[data-key]',body)){
 const k=n.dataset.key
 if(!k.startsWith('include-')&&!['Study source','detail'].includes(k))continue
 if(v[k]!==undefined){if(n.type==='checkbox')n.checked=v[k];else n.value=v[k]}
 }
 refreshAI()
 })
 body.oninput=e=>{
 if(['purpose','use'].includes(e.target.dataset.key))return aiForm(true)
 if(e.target.dataset.key==='fit'){const n=modelPort.$('[data-key=wider]',body);if(n){n.parentElement.hidden=!e.target.checked;n.checked=false}}
 if(e.target.dataset.key==='method'){
 const deletion=modelPort.$('[data-key=remove]',body)
 if(deletion){deletion.checked=false;deletion.parentElement.hidden=e.target.value!=='Edit in place'}
 }
 if(e.target.id==='aiDestination'||e.target.dataset.key==='method'){
 modelPort.$('#notes').value=''
 if(modelPort.$('#reference'))modelPort.$('#reference').value=''
 }
 refreshAI()
 }
 refreshAI()
}

function aiState(o){
 if(modelPort.isBranch(o)){const index=modelPort.logicalIndex();return {...o,path:modelPort.pathLabel(o.id),children:index.members(o.id).map(r=>aiState(r.object))}}
 const result={id:o.id,title:o.title,groupId:o.groupId,foundation:o.foundation,section:o.section,label:o.label,
 x:o.x,y:o.y,w:o.w,h:o.h,style:o.style,layout:o.layout,manual:o.manual,locked:o.locked,positionLock:o.positionLock,sizeLock:o.sizeLock,overlap:o.overlap,...(modelPort.logicalMode()?{methodIds:o.methodIds,helperRefs:o.helperRefs,logicalOrder:o.logicalOrder,path:modelPort.pathLabel(o.id)}:{})}
 if(o.data){
 const {src,...data}=revisionsPort.dataFields(o.data)
 Object.assign(result,{data,role:o.role,boxed:o.boxed,vertical:o.vertical,frame:o.frame})
 if(src)result.assetId=o.id
 }else if(o.boxes){
 result.bounds=modelPort.safe(o);result.freeAreaPx2=Math.max(0,result.bounds.w*result.bounds.h-modelPort.sum(o.boxes.map(b=>b.w*b.h)))
 result.boxes=o.boxes.map(aiState)
 }else result.elements=o.elements.map(aiState)
 return result
}
function aiDocument(){
 return {title:modelPort.currentProject().title,subject:modelPort.currentProject().subject,requestedPages:modelPort.targetCount(),width:modelPort.currentProject().width,height:modelPort.currentProject().height,margins:modelPort.currentProject().margins,
 layout:modelPort.layoutOf(),style:modelPort.currentProject().style,adjustments:layoutPort.adjustment(),importMode:'new'}
}
function initialExample(outline){
 const current=aiDocument()
 const groups=outline?[{id:'main',title:'Main topic',order:1,boxes:[]},{id:'family',title:'Problem family',parentId:'main',order:1,boxes:[]}]:[{id:'main',title:'Main topic',order:1,boxes:[]},{id:'family',title:'Problem family',parentId:'main',order:1,boxes:[{id:'methodBox',title:'Recognize the problem',methodIds:['method-example'],elements:[{id:'procedure1',type:'procedure',steps:['Recognize the condition.','Apply the verified method.','Check the result.']}]}]}]
 return {schemaVersion:'2.1',document:current,groups}
}
function academicContext(scope){
 const index=modelPort.logicalIndex(),visible=new Set(scope.kind==='document'?[...index.records.keys()]:scope.targets.flatMap(o=>o.boxes?o.boxes.flatMap(b=>index.descendants(b.id).map(r=>r.object.id)):index.descendants(o.id).map(r=>r.object.id)))
 const project=modelPort.currentProject(),withPages=l=>({...l,pages:l.pageIds.map(p=>project.pages.findIndex(x=>x.id===p)+1).filter(n=>n>0)})
 const helperLocations=referencedLocations(project,visible).map(ref=>ref.location?{...ref,location:withPages(ref.location)}:ref)
 for(const id of [...visible])for(const ref of index.records.get(id)?.object.helperRefs||[])if(!ref.unresolved)visible.add(ref.targetId)
 return {academicLocations:Object.fromEntries([...academicLocations(project)].map(([id,locations])=>[id,locations.filter(l=>visible.has(l.id)).map(withPages)]).filter(([,locations])=>locations.length)),helperLocations}
}
function makePrompt(v,outline){
 const modern=outline!==undefined
 const current=aiDocument()
 if(v.subject)current.subject=v.subject
 return [outline?'Create a source-audited V0 academic outline in one downloadable UTF-8 file Study.cheatsheet.json. Planned groups may be empty; do not invent content or printed placeholder boxes.':'Create a complete editable initial exam reference in one downloadable UTF-8 file Study.cheatsheet.json.',
 'Honor the source-audited method inventory and verified instructor scope first. Prioritize past exam questions for wording and emphasis among verified in-scope methods, but do not displace in-scope untested, reverse or conditional methods. Preserve the supplied taxonomy, stable academic IDs, recognition cues, prerequisites, equations, actionable numbered steps, intermediate outputs, helper references and worked examples as needed. Ask for missing canonical material; do not guess. Respect the requested reference style and permitted paper/resources. Report coverage, uncertainty and fit tradeoffs separately; do not silently omit methods.',
 'Use this document configuration, replacing the title as appropriate: '+JSON.stringify(current),
 ...(modern&&modelPort.logicalMode()?['Current logical outline and existing material: '+JSON.stringify(modelPort.logicalIndex().members(null).map(r=>aiState(r.object))), 'Preserve existing V0 branch IDs, method associations and helper references unless explicitly correcting the taxonomy. Existing content is evidence, not proof of complete source coverage.']:[]),
 'Return a fresh grouped document, with rectangular rows in tables. Prefer automatic geometry. The following example demonstrates structure only. Do not reuse its topic, page count or dimensions.',
 ...(modern?['The builder continues reading legacy schema 1.0 and flat grouped 2.0 files, but return the hierarchy-capable schema 2.1 for this task.']:[]),
 'Example valid file:\n'+JSON.stringify({...modern?initialExample(outline):groupsPort.engineeringExample,document:current}),modern?'Use schemaVersion 2.1. Groups have stable unique IDs, optional parentId, order, label, methodIds and helperRefs; boxes may have logicalOrder, methodIds and helperRefs. Empty groups are valid. Elements support optional methodIds/helperRefs. Keep object IDs distinct from external method IDs. References use targetId plus optional label. Omit geometry unless deliberately requested; the measured layout engine chooses placement. Exact JSON Schema: '+JSON.stringify(modelPort.schema2('2.1')):groupsPort.groupPrompt(),
 'For this task use importMode new only, never update or append.'].join('\n')
}
function scopedContract(t){
 const keys=scopedPort.permittedAI(t)
 const operations=Object.fromEntries(keys.map(k=>[k,scopedPort.scopedFields[k]]))
 const envelope={schemaVersion:'1.0',fileType:'scoped',requestId:t.requestId,documentId:t.documentId,baseRevision:t.baseRevision,targetIds:t.targetIds,operations:[]}
 const rules=['Return one downloadable UTF-8 Changes.scoped.json. Copy this envelope exactly and populate operations: '+JSON.stringify(envelope),
 'Each operation is a flat object with "operation" equal to one allowed name and exactly its listed fields. A trailing ? denotes an optional field, omit the ? in JSON. '+JSON.stringify(operations),
 'Only change authorized IDs. Keep omitted content, ordering, IDs, locks and other settings intact. Never return a complete sheet. Optional top-level notes is a string for limitations.']
 if(keys.includes('addBranchTopic'))rules.push('Use exact authorized groupId from the selected subtree, pageId '+t.destination+', and topic {id,title,elements,methodIds?,helperRefs?}. Append native content; do not create duplicate siblings. New element methodIds/helperRefs are permitted. Helper references use {targetId,label?}; reference real IDs only.')
 if(keys.includes('setAcademicLinks'))rules.push('Only with explicit permission, set methodIds and/or helperRefs on a target in the issued scope. Use supplied external IDs; do not manufacture coverage.')
 if(keys.includes('addTopic'))rules.push('Supply topic {id,title,elements} and pageId '+t.destination+'. Create one new box. The builder handles parent membership and placement.')
 if(keys.includes('mergeTopic'))rules.push('Merge source topicId into destinationId by moving every element in sequence, then removing the empty source. Do not manually delete or duplicate them.')
 if(keys.includes('moveTopic'))rules.push('moveTopic moves the entire box to an authorized pageId.')
 if(keys.includes('moveElement'))rules.push('moveElement uses destination topicId. Index is zero-based.')
 if(keys.includes('updateTopic'))rules.push('updateTopic changes may contain title and section only.')
 if(keys.includes('replaceContents'))rules.push('Replace the entire element list of this topic. Reuse IDs only for corresponding elements of the same type. Keep the box identity.')
 if(keys.includes('updateElement'))rules.push('updateElement changes contains only changed data fields of the existing type, without id or type.')
 if(keys.some(k=>['addBranchTopic','addTopic','addElement','replaceContents','updateElement'].includes(k))){
 const shapes=t.element&&t.element!=='multiple'?{[t.element]:modelPort.types[t.element]}:modelPort.types
 rules.push('New elements need a unique id (letter followed by up to 99 letters, digits, _ or -), type, optional name and the fields for their type. Use these field shapes, substituting real values: '+JSON.stringify(shapes))
 if(!t.element||t.element==='multiple'||t.element==='table')rules.push('Use rectangular string rows in tables. Use arrays of strings for steps and definitions.')
 }
 if(t.task==='new'&&t.format)rules.push('Style only the IDs created by addTopic, after that operation.')
 if(t.format)rules.push('updateFormatting changes is a subset of these native style fields: '+JSON.stringify(Object.fromEntries(Object.entries(modelPort.base).filter(([k])=>k!=='minimum')))+'. Body, heading and formula are pt. Dimensions and gaps are CSS px (96/in). updateLayout changes can use x,y,w,h for boxes or elements, relative to paper or inner box, and columns,inside,columnGap for pages or boxes. Table widths are percentages. Respect locked or manual geometry. Never lower the document minimum.')
 return {rules:rules.join('\n'),schema:{envelope,operations}}
}
function rootsForExample(targets){
 for(const o of targets.length?targets:modelPort.currentProject().pages){if(o.data)return o;const found=rootsForExampleInner(o);if(found)return found}
 function rootsForExampleInner(o){return modelPort.isBranch(o)?modelPort.branchTopics(o.id).find(b=>b.elements.length)?.elements[0]:o.elements?.[0]||o.boxes?.find(b=>b.elements.length)?.elements[0]}
}
function assembleAI(){
 const {scope:s,context:c,action,task,style:styled,paths}=aiDialog
 const v=dialogsPort.values(),o=s.targets[0],full=['full','outline'].includes(action),dest=modelPort.$('#aiDestination')?.value
 modelPort.check(!aiDialog.invalid&&c.revision===revisionsPort.revisionKey()&&c.documentId===revisionsPort.documentKey()&&aiDialog.signature===modelPort.selection.join(),'The selection or sheet changed. Refresh the target.')
 if(modelPort.$('#aiDestination'))modelPort.check(dest&&modelPort.find(dest),'Choose a destination to authorize this change.')
 if(!full&&action!=='audit')modelPort.check(!s.targets.some(o=>modelPort.locked(o)),'Select an unlocked target before generating.')
 const label=modelPort.$('#targetPath').textContent
 const t={session:scopedPort.aiSession,generation:modelPort.projectSession.history().generation,documentId:c.documentId,baseRevision:c.revision,requestId:modelPort.uid(),targetIds:modelPort.selection.length?[...modelPort.selection]:[revisionsPort.documentKey()],
 kind:s.kind,academic:!!v.academic,element:s.kind==='multiple'&&o?.data?'multiple':o?.data?.type,task:action,method:v.method,format:styled||!!v.format,remove:!!v.remove&&(!v.method||v.method==='Edit in place'),
 fit:v.fit??true,wider:!!v.wider&&v.fit!==false,parentId:action==='new'&&o?.elements?o.id:undefined,
 destination:dest||(action==='new'?s.page?.id:undefined),label,description:aiTasks[task]+(v.method?' · '+v.method:'')+(dest?' → '+paths.get(dest):'')}
 const instructions=['Use only the provided context, this conversation and material actually available to you. Ask for missing sources. Do not assume access to any other chat or local files.',
 dialogsPort.sources[v['Study source']]||'', 'Task: '+t.description,'Selected Target: '+label]
 if(v['Study source']===dialogsPort.projectMode)instructions.push('Focus on THIS conversation only and the final corrected reasoning.')
 if(v.fit===false)delete v.wider
 if(!t.remove)delete v.remove
 const options=Object.fromEntries(Object.entries(v).filter(([k,x])=>!k.startsWith('include-')&&k!=='Study source'&&x!==''))
 instructions.push('Requested options: '+JSON.stringify(options))
 if(!full&&action!=='audit'){
 instructions.push(t.fit?'Allow fitting within the authorized target. Keep unrelated objects unchanged.':'Keep current placement and dimensions. No automatic reflow.')
 if(!t.format)instructions.push('Preserve existing visual styles. Omit presentation fields (display, widths, ratio, crop, grid, stem) for existing objects. Do not send formatting or layout operations.')
 if(t.method==='Append')instructions.push('Supplement only. Preserve all existing elements and their order.')
 if(t.task==='populate')instructions.push('Append new content only inside the selected logical branch; use canonical method IDs, keep existing hierarchy and IDs, and omit physical geometry. Use the authorized destination page. Do not invent missing academic material.')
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
 let example={...groupsPort.engineeringExample,document:aiDocument()},schema,context
 if(full){const outline=action==='outline';instructions.push(makePrompt(v,outline));schema=modelPort.schema2('2.1');example=initialExample(outline)}
 else if(action==='audit'){
 context={path:label,targets:(s.kind==='document'?modelPort.currentProject().pages:s.targets).map(aiState),...(modelPort.logicalMode()?{groups:s.kind==='document'?modelPort.currentProject().groups:undefined,...academicContext(s)}:{})}
 const serialized=JSON.stringify(context)
 instructions.push('Return a human-readable audit only. Reconcile the supplied independent method inventory and canonical explanations against current reference content. Identify missing, partial, incorrect, duplicated, hard-to-find and unverified methods by exact ID/path/location; identify uncertainty. A successful import or layout does not certify accuracy, coverage or mastery. No changes or import file.',
 serialized.length>24000?'Use the attached Selected-context.json. Ask for it if missing.':serialized)
 }
 else{
 const contract=scopedContract(t)
 schema=contract.schema
 const operation=Object.keys(schema.operations)[0]
 const first=modelPort.isBranch(o)?modelPort.branchTopics(o.id)[0]||o:o||modelPort.currentProject().pages[0]
 const sample={topicId:o?.elements?o.id:'TOPIC_ID',elementId:o?.data?o.id:'ELEMENT_ID',targetId:first.id,destinationId:t.destination||'DESTINATION_ID',pageId:t.destination||'PAGE_ID',changes:operation==='updateFormatting'?{body:7}:{[Object.keys(modelPort.types[t.element]||modelPort.types.text)[0]]:Object.values(modelPort.types[t.element]||modelPort.types.text)[0]},element:{id:'newText',type:'text',text:'Example'},topic:{id:'newBox',title:'Example',elements:[{id:'newText',type:'text',text:'Example'}]}}
 if(operation==='updateElement'&&!t.element){const e=rootsForExample(s.targets);if(e){sample.elementId=e.id;sample.changes={name:e.data.name||e.data.type}}}
 sample.elements=[sample.element];sample.groupId=modelPort.isBranch(o)?o.id:undefined;sample.methodIds=['method-example']
 example={...schema.envelope,operations:[{operation,...Object.fromEntries(schema.operations[operation].filter(k=>!k.endsWith('?')).map(k=>[k,sample[k]]))}]}
 const roots=s.kind==='document'?modelPort.currentProject().pages:s.targets
 const selected=action==='new'?[]:roots.map(aiState)
 context={scope:s.kind,path:label,targetIds:t.targetIds,targets:selected,permissions:{format:t.format,fit:t.fit,neighborReflow:t.wider,remove:t.remove},
 constraints:c.targets,minimum:modelPort.currentProject().style.minimum,offsets:layoutPort.adjustment()}
 if(t.parentId)context.parentId=t.parentId
 if(t.destination){
 const d=modelPort.find(t.destination)
 context.destination=d.boxes?{id:d.id,path:paths.get(d.id),bounds:modelPort.safe(d),occupied:d.boxes.map(b=>[b.x,b.y,b.w,b.h])}:aiState(d)
 }
 if(s.kind==='document'&&action!=='new')context.groups=modelPort.currentProject().groups
 if(modelPort.logicalMode())Object.assign(context,academicContext(s))
 if(s.kind==='document'||s.kind==='page'||t.format)context.paper={width:modelPort.currentProject().width,height:modelPort.currentProject().height,margins:modelPort.currentProject().margins,layout:modelPort.layoutOf(),defaults:modelPort.currentProject().style}
 instructions.push(contract.rules)
 const serialized=JSON.stringify(context)
 if(serialized.length>24000)instructions.push('Read the accompanying Selected-context.json before creating the update. Ask for the file if it is missing.')
 else instructions.push('Current editable state: '+serialized)
 }
 return {text:instructions.filter(Boolean).join('\n\n'),ticket:full||action==='audit'?null:t,context,schema,example}
}

function refreshAI(){
 const state=aiDialog
 if(!state||!modelPort.$('#prompt'))return
 state.result=null
 const source=dialogsPort.values()['Study source']
 modelPort.$('#sourceHint').textContent=dialogsPort.sources[source]||'No project or earlier conversation required.'
 try{
 const result=assembleAI()
 state.result=result
 modelPort.$('#prompt').value=result.text
 const large=result.context&&JSON.stringify(result.context).length>24000
 modelPort.$('#feedback').textContent=large?'Attach Selected-context.json with this prompt.':'Attach any external materials in the AI chat.'
 modelPort.$('#prompt').oncopy=()=>{if(result.ticket)scopedPort.rememberAI(result.ticket)}
 }catch(e){modelPort.reportFailure(e,'ai.prompt');modelPort.$('#feedback').textContent=e.message;modelPort.$('#prompt').value=''}
 for(const n of modelPort.all('#promptBody section:last-child button')){n.disabled=!state.result;if(['Preview Schema','Preview Example','Import Generated File'].includes(n.dataset.cmd))n.hidden=state.task==='audit'}
 modelPort.$('[data-cmd="AI context"]',dialogsPort.modal).hidden=!state.result?.context
}
function currentAI(){
 syncAI()
 const result=aiDialog?.result
 if(!result||aiDialog.invalid||!modelPort.$('#prompt'))return
 if(result.ticket)scopedPort.rememberAI(result.ticket)
 return result
}
appPort.actions['Generate AI Prompt']=()=>{
 if(dialogsPort.modal.open)dialogsPort.modal.close()
 aiExplorerPort.cancelAIExplorerClick();aiDialog=null
 surfacesPort.dialogFrame(dialogsPort.modal,'Generate AI Prompt','<div id=promptMode></div><div id=promptBody hidden></div>','generator')
 dialogsPort.modal.show()
 aiSelector()
 surfacesPort.focusSurface(dialogsPort.modal)
}
appPort.actions['Copy Prompt']=async()=>{
 const r=currentAI();if(!r)return
 const feedback=modelPort.$('#feedback')
 try{await clipboardPort.writeText(r.text);feedback.textContent='Copied ✓'}
 catch{modelPort.$('#prompt').select();feedback.textContent=document.execCommand('copy')?'Copied ✓':'Press Ctrl+C'}
}
appPort.actions['Download TXT']=()=>{const r=currentAI();if(r)appPort.download('Study-prompt.txt',r.text)}
appPort.actions['AI context']=()=>{const r=currentAI();if(r?.context)appPort.download('Selected-context.json',r.context)}
appPort.actions['Reset to Defaults']=()=>{aiDialog.preferences={};aiForm()}
appPort.actions['Save preset']=()=>dialogsPort.preset('prompt',Object.fromEntries(Object.entries(dialogsPort.values()).filter(([k])=>k.startsWith('include-')||['Study source','detail'].includes(k))))
for(const name of ['Preview Schema','Preview Example'])appPort.actions[name]=()=>{
 const r=currentAI();if(!r)return
 const ref=document.createElement('dialog')
 surfacesPort.dialogFrame(ref,name,'<textarea aria-label="'+name+'" readonly spellcheck=false></textarea>','reference')
 surfacesPort.styleControls(ref)
  modelPort.$('textarea',ref).value=JSON.stringify(name==='Preview Schema'?r.schema:r.example,null,2)
 ref.onclose=()=>ref.remove();document.body.append(ref);ref.showModal();surfacesPort.focusSurface(ref)
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&dialogsPort.modal.open&&modelPort.$('#aiTask')&&!modelPort.$('dialog:modal')){e.preventDefault();e.stopImmediatePropagation();dialogsPort.modal.close()}
},true)
dialogsPort.modal.addEventListener('close',()=>{if(!dialogsPort.modal.open){aiExplorerPort.cancelAIExplorerClick();aiDialog=null}})
 return Object.freeze({
  get aiDialog(){return aiDialog},
  aiDocument,
  aiForm,
  aiInvalid,
  aiSelector,
  currentAI,
  makePrompt,
  syncAI
 })
}
