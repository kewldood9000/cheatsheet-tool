// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createScoped({appPort,dialogsPort,inspectorPort,layoutPort,modelPort,renderPort,revisionsPort,studioPort,randomPort,tabPort}){
// The caller returns an opaque request ID. Permissions come from the issued
// request in this tab, never from the response itself.
const requestsAI=new Map()
 // Preserve the generation across page reloads within the same tab, separate
 // from the content fingerprint. Even edit + undo invalidates issued work.
 const aiSession=(()=>{
  const key='sheet-ai-session-v1'
  const createId=()=>Array.from(randomPort.bytes(16),n=>n.toString(16).padStart(2,'0')).join('')
  try{let id=tabPort.getItem(key);if(!id){id=createId();tabPort.setItem(key,id)}return id}
  catch{return createId()}
 })()
 function ticketCurrent(ticket){return ticket.session===aiSession&&ticket.generation===modelPort.projectSession.history().generation}

function rememberAI(ticket){
 if(!ticketCurrent(ticket))return
 requestsAI.set(ticket.requestId,ticket)
 if(requestsAI.size>80)requestsAI.delete(requestsAI.keys().next().value)
 try{
 const key='ai-scope/'+ticket.documentId
 const recent=JSON.parse(tabPort.getItem(key)||'[]')
 tabPort.setItem(key,JSON.stringify([ticket,...recent.filter(t=>t.requestId!==ticket.requestId)].slice(0,24)))
 }catch{}
}
function issuedAI(file){
 revisionsPort.checkRevision(file)
 let ticket=requestsAI.get(file.requestId)
 if(!ticket)try{ticket=JSON.parse(tabPort.getItem('ai-scope/'+revisionsPort.documentKey())||'[]').find(t=>t.requestId===file.requestId)}catch{}
 modelPort.check(ticket&&ticket.documentId===revisionsPort.documentKey()&&ticket.baseRevision===revisionsPort.revisionKey(),'Unknown or expired request. Regenerate the prompt in this tab.')
 modelPort.check(ticketCurrent(ticket),'This AI request is out of date. Regenerate the prompt in this tab.')
 modelPort.check(file.fileType==='scoped'&&JSON.stringify(file.targetIds)===JSON.stringify(ticket.targetIds),'The returned target differs from the selected target. Regenerate this update.')
 return ticket
}
const scopedFields={
 updateElement:['elementId','changes'],updateTopic:['topicId','changes'],
 addElement:['topicId','element','index?'],replaceContents:['topicId','elements'],
 addTopic:['pageId','topic'],moveTopic:['topicId','pageId'],moveElement:['elementId','topicId','index?'],
 mergeTopic:['topicId','destinationId'],removeTopic:['topicId'],removeElement:['elementId'],
 updateFormatting:['targetId','changes'],updateLayout:['targetId','changes'],tableWidths:['elementId','widths']
}
function permittedAI(t){
 const keys=[]
 if(t.task==='merge')keys.push('mergeTopic')
 if(t.task==='move')keys.push('moveTopic')
 if(t.task==='new')keys.push('addTopic')
 if(t.task==='organize')keys.push('moveElement',...(t.kind==='document'?['moveTopic','mergeTopic']:[]))
 if(t.task==='edit'&&t.method!=='Append')keys.push(...(t.method==='Replace contents'?['replaceContents']:['updateElement',...(!t.element?['updateTopic']:[])]))
 if(t.task==='edit'&&!t.element&&t.method!=='Replace contents')keys.push('addElement')
 if(t.remove&&(!t.method||t.method==='Edit in place'))keys.push('removeElement',...(['document','page'].includes(t.kind)?['removeTopic']:[]))
 if(t.format)keys.push('updateFormatting','updateLayout',...(!t.element||t.element==='table'?['tableWidths']:[]))
 return keys
}
function exactFields(v,names,where){
 modelPort.check(v&&typeof v==='object'&&!Array.isArray(v),'Expected object for '+where)
 const fields=names.map(n=>n.replace(/\?$/,''))
 for(const k of Object.keys(v))modelPort.check(fields.includes(k),'Unsupported '+where+' field '+k)
 for(const k of names)if(!k.endsWith('?'))modelPort.check(Object.hasOwn(v,k),'Missing '+where+' field '+k)
}
function nativeData(d){
 modelPort.validateData(d)
 if(d.type==='table'){
 const count=d.headers?.length||d.rows[0]?.length
 modelPort.check(count&&d.rows.every(r=>r.length===count)&&(!d.widths?.length||d.widths.length===count&&d.widths.every(v=>v>=0)&&modelPort.sum(d.widths)<=100.01),'Use rectangular table rows and valid column percentages.')
 }
 if(inspectorPort.isImage({data:d}))modelPort.check(d.src,'Supply actual embedded image data.')
 if(d.type==='formula')modelPort.check(d.latex.trim(),'An equation cannot be empty.')
}
function validateNew(d){
 nativeData(d)
 exactFields(d,['type','id','name?',...Object.keys(modelPort.types[d.type]).map(k=>k+'?')],'new element')
 modelPort.check(typeof d.id==='string'&&modelPort.validId.test(d.id),'Give each added element a unique ID.')
}
function scopedDraft(file,t,project){
 const {objects,find,locked,parent,siblings}=modelPort.projectQueries(project)
 exactFields(file,['fileType','schemaVersion','documentId','baseRevision','targetIds','requestId','operations','notes?'],'response')
 if(file.notes!==undefined)modelPort.check(typeof file.notes==='string','Notes must be plain text.')
 modelPort.check(Array.isArray(file.operations)&&file.operations.length,'Provide at least one operation.')
 const allowed=new Set(),touched=new Set(),newBoxes=new Set(),explicit=new Set(),removed=new Set()
 function include(o){
 modelPort.check(o,'Target is missing. Reopen the generator.')
 allowed.add(o.id)
 for(const child of o.boxes||o.elements||[])include(child)
 }
 if(t.kind==='document')project.pages.forEach(include)
 else t.targetIds.forEach(id=>include(find(id)))
 const originalIds=new Set([...objects(),...project.groups||[]].map(x=>x.id))
 function take(id){
 modelPort.check(allowed.has(id),'Outside the authorized selection: '+id)
 const o=find(id);modelPort.check(o&&!locked(o),'Missing or locked object '+id)
 return o
 }
 function movable(b){
 modelPort.check(!layoutPort.anchored(b)&&!locked(b),'Unlock the affected box and its contents before restructuring.')
 }
 function mark(o){
 if(o.boxes)o.boxes.forEach(mark)
 else touched.add(o.data?parent(o).id:o.id)
 }
 const addedIds=new Set()
 const allowedOps=permittedAI(t)
 if(['new','merge','move'].includes(t.task))modelPort.check(file.operations.filter(op=>op?.operation===({new:'addTopic',merge:'mergeTopic',move:'moveTopic'})[t.task]).length===1,'Return exactly one authorized structural change.')
 if(t.method==='Replace contents')modelPort.check(file.operations.filter(op=>op?.operation==='replaceContents').length===1,'Supply exactly one replacement list.')
 for(const op of file.operations){
 const k=op?.operation
 modelPort.check(allowedOps.includes(k),'Operation outside this task: '+k)
 exactFields(op,['operation',...scopedFields[k]],k)
 if(k==='mergeTopic'){
 const src=take(op.topicId),dest=find(op.destinationId)
 modelPort.check(src.elements&&dest?.elements&&dest!==src&&(t.task==='merge'?t.destination===dest.id:allowed.has(dest.id)),'Choose the authorized destination box.')
 movable(src);movable(dest)
 dest.elements.push(...src.elements)
 siblings(src).splice(siblings(src).indexOf(src),1)
 removed.add(src.id);mark(dest)
 continue
 }
 if(k==='addTopic'){
 const p=find(op.pageId),topic=op.topic
 modelPort.check(p?.boxes&&!locked(p)&&p.id===t.destination,'Use the authorized destination page.')
 exactFields(topic,['id','title','elements'],'topic')
 modelPort.check(topic.elements?.length&&typeof topic.id==='string'&&!originalIds.has(topic.id),'Supply a new topic ID and editable elements.')
 topic.elements.forEach(validateNew)
 revisionsPort.applyOperations([op], 'Preserve existing layout',project)
 const b=find(topic.id)
 if(t.parentId){
 const owner=take(t.parentId)
 modelPort.check(owner.elements&&parent(owner)===p,'Invalid parent topic.')
 if(!owner.groupId){
 const g={id:modelPort.uid(),title:owner.title,order:(project.groups||[]).length+1}
 ;(project.groups??=[]).push(g);owner.groupId=g.id;owner.foundation=true
 }
 b.groupId=owner.groupId
 }
 newBoxes.add(b.id);include(b);mark(b)
 for(const obj of [b,...b.elements])addedIds.add(obj.id)
 continue
 }
 const o=take(op.elementId??op.targetId??op.topicId)
 if(t.task==='new')modelPort.check(addedIds.has(o.id),'Only the newly added box may be styled.')
 if(op.elementId!==undefined)modelPort.check(o.data,'Expected an element ID.')
 if(op.topicId!==undefined&&k!=='moveElement')modelPort.check(o.elements,'Expected a topic ID.')
 if(k==='replaceContents'){
 modelPort.check(o.elements&&Array.isArray(op.elements)&&op.elements.length,'Supply replacement elements for a box.')
 movable(o);op.elements.forEach(validateNew)
 const old=new Map(o.elements.map(e=>[e.id,e]))
 o.elements=[]
 for(const d of op.elements){
 const existing=old.get(d.id)
 if(existing){
 modelPort.check(existing.data.type===d.type,'Use a new ID for a different element type.')
 const replacement=modelPort.imported(d)
 if(!t.format)for(const k of ['widths','display','ratio','crop','grid','stem'])if(Object.hasOwn(existing.data,k))replacement[k]=existing.data[k]
 nativeData(replacement)
 existing.data=replacement;o.elements.push(existing);old.delete(d.id)
 }else{
 modelPort.check(!originalIds.has(d.id),'Reused element ID.')
 revisionsPort.applyOperations([{operation:'addElement',topicId:o.id,element:d}], 'Preserve existing layout',project)
 }
 allowed.add(d.id)
 }
 for(const id of old.keys())removed.add(id)
 mark(o);continue
 }
 if(k==='tableWidths'){
 modelPort.check(o.data?.type==='table','Widths require a table.')
 o.data.widths=op.widths;nativeData(o.data);mark(o);continue
 }
 if(k==='addElement'){
 validateNew(op.element)
 modelPort.check(!originalIds.has(op.element.id),'Reused element ID.')
 allowed.add(op.element.id)
 }
 if(k==='moveElement'){const dest=take(op.topicId);modelPort.check(dest.elements&&!layoutPort.pinned(o),'Invalid or locked element move.');mark(parent(o));mark(dest)}
 if(k==='moveTopic'){
 const p=find(op.pageId)
 modelPort.check(p?.boxes&&!locked(p)&&(t.task==='move'?t.destination===p.id:allowed.has(p.id)),'Use an authorized page.')
 movable(o);newBoxes.add(o.id)
 }
 if(k.startsWith('remove')){
 if(o.elements)movable(o)
 else {modelPort.check(!layoutPort.pinned(o),'Cannot remove a protected element.');mark(parent(o))}
 removed.add(o.id)
 }else mark(o)
 if(k==='updateFormatting'){
 modelPort.check(!Object.hasOwn(op.changes,'minimum'),'Use document settings to change the minimum font size.')
 if(op.changes.align!==undefined)modelPort.check(appPort.styleOpts.align.includes(op.changes.align),'Invalid alignment.')
 if(op.changes.borderStyle!==undefined)modelPort.check(appPort.styleOpts.borderStyle.includes(op.changes.borderStyle),'Invalid border style.')
 }
 if(k==='updateLayout'){
 modelPort.check(!o.manual,'Manual geometry is protected.')
 if(o.data)modelPort.check(Object.keys(op.changes).every(k=>['x','y','w','h'].includes(k)),'Element layout requires geometry only.')
 if(Object.keys(op.changes).some(f=>['x','y','w','h'].includes(f)))explicit.add(o.id)
 }
 if(k==='updateElement'&&!t.format){
 const presentation=['widths','display','ratio','crop','grid','stem']
 modelPort.check(!Object.keys(op.changes).some(k=>presentation.includes(k)),'Enable formatting to change presentation.')
 }
 revisionsPort.applyOperations([op], 'Preserve existing layout',project)
 if(k==='updateElement')nativeData(o.data)
 }
 modelPort.checkProject(project)
 return {touched,newBoxes,explicit,removed}
}

// Run layout on a disposable project and validate the rendered result before
// offering one atomic commit. A narrow edit never repacks the entire sheet.
function fitScoped(t,state,before,project){
 const {find,locked}=modelPort.projectQueries(project)
 const {touched,newBoxes,explicit}=state
 const changed=[...touched].map(find).filter(Boolean)
 const affected=new Set([...t.targetIds,...touched])
 for(const b of changed)for(const e of b.elements)affected.add(e.id)
 const problemsNow=()=>{
 return renderPort.withRenderedCandidate(project,()=>layoutPort.validate(project)).filter(([id,m])=>m!=='Empty topic'&&(affected.has(id)||!before.has(JSON.stringify([id,m]))))
 }
 const session=layoutPort.createLayoutMeasurements()
 const refit=b=>layoutPort.reflowAffectedTopic(b,session,[],project)
 for(const b of changed)if(newBoxes.has(b.id)&&!explicit.has(b.id))refit(b)
 let issues=problemsNow()
 if(issues.length&&t.fit){
 if(t.element){
 const e=find(t.targetIds[0])
 if(e&&!layoutPort.pinned(e)&&!explicit.has(e.id)){
 const scope=layoutPort.autoScope('element',[e.id],project),run=layoutPort.solvePackElements(scope,layoutPort.autoOptions(project),session,issues,project)
 while(!run.next().done){}
 }
 }else{
 for(const b of changed){
 if(layoutPort.anchored(b)||locked(b)||explicit.has(b.id)||b.elements.some(e=>explicit.has(e.id)))continue
 if(issues.some(([id])=>id===b.id||b.elements.some(e=>e.id===id)))refit(b)
 }
 }
 issues=problemsNow()
 if(issues.length&&!explicit.size&&!t.element){
 const roots=t.wider?t.targetIds:changed.map(b=>b.id)
 if(roots.length){
 const scope=layoutPort.autoScope(t.wider?t.kind:'multiple',roots,project)
 const run=layoutPort.searchLayout(scope,'pack',{...layoutPort.autoOptions(project),target:project.pages.length},issues,project)
 while(!run.next().done){}
 issues=problemsNow()
 }
 }
 }
 modelPort.check(!issues.length,'Cannot fit this update safely. '+issues.slice(0,3).map(([id,m])=>id+' · '+m).join(', ')+'. Request less material, allow reflow or choose a wider target.')
 modelPort.checkProject(project)
}
function reviewScoped(file){
 const t=issuedAI(file),{source:original,draft,token}=modelPort.projectSession.begin("scoped"),ids=modelPort.selection.slice(),host=modelPort.$('#report')
 const choice=modelPort.$('[data-key=target]',dialogsPort.modal)
 choice.value='Apply Revision';choice.onchange()
 const before=new Set(layoutPort.validate().map(a=>JSON.stringify(a)))
 try{
 const state=scopedDraft(file,t,draft)
 fitScoped(t,state,before,draft)
 modelPort.check(JSON.stringify(draft)!==JSON.stringify(original),'The response makes no changes.')
 host.innerHTML='<h3>Review AI update</h3><p>'+modelPort.esc(t.label)+'</p><p>'+modelPort.esc(t.description)+' · '+file.operations.length+' operations · '+state.removed.size+' removed or replaced IDs</p>'+
 (file.notes?'<p>'+modelPort.esc(file.notes)+'</p>':'')+
 '<details><summary>Inspect operations</summary><pre></pre></details><div id=aiPages></div>'+appPort.btn('Apply AI update','Apply AI update','primary')
 modelPort.$('pre',host).textContent=JSON.stringify(file.operations,null,2)
 renderPort.withRenderedCandidate(draft,()=>studioPort.miniatures(modelPort.$('#aiPages'),Math.min(360,innerWidth*.6),false,draft))
 modelPort.projectSession.stage(token,draft)
 dialogsPort.modal.addEventListener('close',function cancelReview(){if(dialogsPort.modal.open&&host.isConnected)return;modelPort.projectSession.cancel(token);dialogsPort.modal.removeEventListener('close',cancelReview)})
 const source=modelPort.$('#raw').value
 appPort.actions['Apply AI update']=()=>{
 try{
 modelPort.check(modelPort.$('#raw')?.value===source&&choice.value==='Apply Revision'&&modelPort.$('#aiPages'),'Preview this response again.')
 issuedAI(file)
 modelPort.projectSession.apply(token);modelPort.selection=ids.filter(modelPort.find);appPort.refresh()
 dialogsPort.rawSource='';dialogsPort.modal.close();modelPort.notice('AI update applied · Ctrl+Z to undo')
 }catch(e){host.textContent=e.message}
 }
 }catch(error){modelPort.projectSession.cancel(token);throw error}
}
 return Object.freeze({
  aiSession,
  issuedAI,
  permittedAI,
  rememberAI,
  reviewScoped,
  scopedFields
 })
}
