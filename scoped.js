'use strict'
// The caller returns an opaque request ID. Permissions come from the issued
// request in this tab, never from the response itself.
const requestsAI=new Map()
function rememberAI(ticket){
 requestsAI.set(ticket.requestId,ticket)
 if(requestsAI.size>80)requestsAI.delete(requestsAI.keys().next().value)
 try{
 const key='ai-scope/'+ticket.documentId
 const recent=JSON.parse(sessionStorage.getItem(key)||'[]')
 sessionStorage.setItem(key,JSON.stringify([ticket,...recent.filter(t=>t.requestId!==ticket.requestId)].slice(0,24)))
 }catch{}
}
function issuedAI(file){
 checkRevision(file)
 let ticket=requestsAI.get(file.requestId)
 if(!ticket)try{ticket=JSON.parse(sessionStorage.getItem('ai-scope/'+documentKey())||'[]').find(t=>t.requestId===file.requestId)}catch{}
 check(ticket&&ticket.documentId===documentKey()&&ticket.baseRevision===revisionKey(),'Unknown or expired request. Regenerate the prompt in this tab.')
 check(file.fileType==='scoped'&&JSON.stringify(file.targetIds)===JSON.stringify(ticket.targetIds),'The returned target differs from the selected target. Regenerate this update.')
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
 check(v&&typeof v==='object'&&!Array.isArray(v),'Expected object for '+where)
 const fields=names.map(n=>n.replace(/\?$/,''))
 for(const k of Object.keys(v))check(fields.includes(k),'Unsupported '+where+' field '+k)
 for(const k of names)if(!k.endsWith('?'))check(Object.hasOwn(v,k),'Missing '+where+' field '+k)
}
function nativeData(d){
 validateData(d)
 if(d.type==='table'){
 const count=d.headers?.length||d.rows[0]?.length
 check(count&&d.rows.every(r=>r.length===count)&&(!d.widths?.length||d.widths.length===count&&d.widths.every(v=>v>=0)&&sum(d.widths)<=100.01),'Use rectangular table rows and valid column percentages.')
 }
 if(isImage({data:d}))check(d.src,'Supply actual embedded image data.')
 if(d.type==='formula')check(d.latex.trim(),'An equation cannot be empty.')
}
function validateNew(d){
 nativeData(d)
 exactFields(d,['type','id','name?',...Object.keys(types[d.type]).map(k=>k+'?')],'new element')
 check(typeof d.id==='string'&&validId.test(d.id),'Give each added element a unique ID.')
}
function scopedDraft(file,t){
 exactFields(file,['fileType','schemaVersion','documentId','baseRevision','targetIds','requestId','operations','notes?'],'response')
 if(file.notes!==undefined)check(typeof file.notes==='string','Notes must be plain text.')
 check(Array.isArray(file.operations)&&file.operations.length,'Provide at least one operation.')
 const allowed=new Set(),touched=new Set(),newBoxes=new Set(),explicit=new Set(),removed=new Set()
 function include(o){
 check(o,'Target is missing. Reopen the generator.')
 allowed.add(o.id)
 for(const child of o.boxes||o.elements||[])include(child)
 }
 if(t.kind==='document')doc.pages.forEach(include)
 else t.targetIds.forEach(id=>include(find(id)))
 const originalIds=new Set([...objects(),...doc.groups||[]].map(x=>x.id))
 function take(id){
 check(allowed.has(id),'Outside the authorized selection: '+id)
 const o=find(id);check(o&&!locked(o),'Missing or locked object '+id)
 return o
 }
 function movable(b){
 check(!anchored(b)&&!locked(b),'Unlock the affected box and its contents before restructuring.')
 }
 function mark(o){
 if(o.boxes)o.boxes.forEach(mark)
 else touched.add(o.data?parent(o).id:o.id)
 }
 const addedIds=new Set()
 const allowedOps=permittedAI(t)
 if(['new','merge','move'].includes(t.task))check(file.operations.filter(op=>op?.operation===({new:'addTopic',merge:'mergeTopic',move:'moveTopic'})[t.task]).length===1,'Return exactly one authorized structural change.')
 if(t.method==='Replace contents')check(file.operations.filter(op=>op?.operation==='replaceContents').length===1,'Supply exactly one replacement list.')
 for(const op of file.operations){
 const k=op?.operation
 check(allowedOps.includes(k),'Operation outside this task: '+k)
 exactFields(op,['operation',...scopedFields[k]],k)
 if(k==='mergeTopic'){
 const src=take(op.topicId),dest=find(op.destinationId)
 check(src.elements&&dest?.elements&&dest!==src&&(t.task==='merge'?t.destination===dest.id:allowed.has(dest.id)),'Choose the authorized destination box.')
 movable(src);movable(dest)
 dest.elements.push(...src.elements)
 siblings(src).splice(siblings(src).indexOf(src),1)
 removed.add(src.id);mark(dest)
 continue
 }
 if(k==='addTopic'){
 const p=find(op.pageId),topic=op.topic
 check(p?.boxes&&!locked(p)&&p.id===t.destination,'Use the authorized destination page.')
 exactFields(topic,['id','title','elements'],'topic')
 check(topic.elements?.length&&typeof topic.id==='string'&&!originalIds.has(topic.id),'Supply a new topic ID and editable elements.')
 topic.elements.forEach(validateNew)
 applyOperations([op],'Preserve existing layout')
 const b=find(topic.id)
 if(t.parentId){
 const owner=take(t.parentId)
 check(owner.elements&&parent(owner)===p,'Invalid parent topic.')
 if(!owner.groupId){
 const g={id:uid(),title:owner.title,order:(doc.groups||[]).length+1}
 ;(doc.groups??=[]).push(g);owner.groupId=g.id;owner.foundation=true
 }
 b.groupId=owner.groupId
 }
 newBoxes.add(b.id);include(b);mark(b)
 for(const obj of [b,...b.elements])addedIds.add(obj.id)
 continue
 }
 const o=take(op.elementId??op.targetId??op.topicId)
 if(t.task==='new')check(addedIds.has(o.id),'Only the newly added box may be styled.')
 if(op.elementId!==undefined)check(o.data,'Expected an element ID.')
 if(op.topicId!==undefined&&k!=='moveElement')check(o.elements,'Expected a topic ID.')
 if(k==='replaceContents'){
 check(o.elements&&Array.isArray(op.elements)&&op.elements.length,'Supply replacement elements for a box.')
 movable(o);op.elements.forEach(validateNew)
 const old=new Map(o.elements.map(e=>[e.id,e]))
 o.elements=[]
 for(const d of op.elements){
 const existing=old.get(d.id)
 if(existing){
 check(existing.data.type===d.type,'Use a new ID for a different element type.')
 const replacement=imported(d)
 if(!t.format)for(const k of ['widths','display','ratio','crop','grid','stem'])if(Object.hasOwn(existing.data,k))replacement[k]=existing.data[k]
 nativeData(replacement)
 existing.data=replacement;o.elements.push(existing);old.delete(d.id)
 }else{
 check(!originalIds.has(d.id),'Reused element ID.')
 applyOperations([{operation:'addElement',topicId:o.id,element:d}],'Preserve existing layout')
 }
 allowed.add(d.id)
 }
 for(const id of old.keys())removed.add(id)
 mark(o);continue
 }
 if(k==='tableWidths'){
 check(o.data?.type==='table','Widths require a table.')
 o.data.widths=op.widths;nativeData(o.data);mark(o);continue
 }
 if(k==='addElement'){
 validateNew(op.element)
 check(!originalIds.has(op.element.id),'Reused element ID.')
 allowed.add(op.element.id)
 }
 if(k==='moveElement'){const dest=take(op.topicId);check(dest.elements&&!pinned(o),'Invalid or locked element move.');mark(parent(o));mark(dest)}
 if(k==='moveTopic'){
 const p=find(op.pageId)
 check(p?.boxes&&!locked(p)&&(t.task==='move'?t.destination===p.id:allowed.has(p.id)),'Use an authorized page.')
 movable(o);newBoxes.add(o.id)
 }
 if(k.startsWith('remove')){
 if(o.elements)movable(o)
 else {check(!pinned(o),'Cannot remove a protected element.');mark(parent(o))}
 removed.add(o.id)
 }else mark(o)
 if(k==='updateFormatting'){
 check(!Object.hasOwn(op.changes,'minimum'),'Use document settings to change the minimum font size.')
 if(op.changes.align!==undefined)check(styleOpts.align.includes(op.changes.align),'Invalid alignment.')
 if(op.changes.borderStyle!==undefined)check(styleOpts.borderStyle.includes(op.changes.borderStyle),'Invalid border style.')
 }
 if(k==='updateLayout'){
 check(!o.manual,'Manual geometry is protected.')
 if(o.data)check(Object.keys(op.changes).every(k=>['x','y','w','h'].includes(k)),'Element layout requires geometry only.')
 if(Object.keys(op.changes).some(f=>['x','y','w','h'].includes(f)))explicit.add(o.id)
 }
 if(k==='updateElement'&&!t.format){
 const presentation=['widths','display','ratio','crop','grid','stem']
 check(!Object.keys(op.changes).some(k=>presentation.includes(k)),'Enable formatting to change presentation.')
 }
 applyOperations([op],'Preserve existing layout')
 if(k==='updateElement')nativeData(o.data)
 }
 checkProject(doc)
 return {touched,newBoxes,explicit,removed}
}

// Run layout on a disposable project and validate the rendered result before
// offering one atomic commit. A narrow edit never repacks the entire sheet.
function fitScoped(t,state,before){
 const {touched,newBoxes,explicit}=state
 const changed=[...touched].map(find).filter(Boolean)
 const affected=new Set([...t.targetIds,...touched])
 for(const b of changed)for(const e of b.elements)affected.add(e.id)
 const problemsNow=()=>{
 draw()
 return validate().filter(([id,m])=>m!=='Empty topic'&&(affected.has(id)||!before.has(JSON.stringify([id,m]))))
 }
 function refit(b){
 const p=parent(b),safeArea=safe(p),used=obstacles(p,p.boxes.filter(x=>x!==b))
 const cols=columnWidth(b,p)
 const original=copy(b)
 for(const w of new Set([b.w,cols,safeArea.w/3,safeArea.w/2,safeArea.w])){
 if(w>safeArea.w+.01)continue
 Object.assign(b,copy(original))
 fit(b,'pack',false,w,true)
 const inner=room(b)
 if(b.elements.some(e=>outside(e,inner)||measure(e,style(e)).wide))continue
 if(!outside(b,safeArea)&&!used.some(x=>hit(x,b)))return
 const spot=place(b,safeArea,used,0)
 if(spot){Object.assign(b,spot);return}
 }
 Object.assign(b,original)
 }
 for(const b of changed)if(newBoxes.has(b.id)&&!explicit.has(b.id))refit(b)
 let issues=problemsNow()
 if(issues.length&&t.fit){
 if(t.element){
 const e=find(t.targetIds[0])
 if(e&&!pinned(e)){
 const a=area(e),others=siblings(e).filter(x=>x!==e)
 for(const w of [e.w,a.w-e.x,a.w,a.w/2]){
 if(w<=0)continue
 const r={...e,w},m=measure(r,style(e));r.h=m.h
 if(m.wide)continue
 const spot=!outside(r,a)&&!others.some(x=>hit(x,r))?r:place(r,a,others,0)
 if(spot){Object.assign(e,spot);break}
 }
 }
 }else{
 for(const b of changed){
 if(anchored(b)||locked(b)||explicit.has(b.id)||b.elements.some(e=>explicit.has(e.id)))continue
 if(issues.some(([id])=>id===b.id||b.elements.some(e=>e.id===id)))refit(b)
 }
 }
 issues=problemsNow()
 if(issues.length&&!explicit.size&&!t.element){
 const roots=t.wider?t.targetIds:changed.map(b=>b.id)
 if(roots.length){
 const scope=autoScope(t.wider?t.kind:'multiple',roots)
 const run=searchLayout(scope,'pack',{...autoOptions(),target:doc.pages.length},issues)
 while(!run.next().done){}
 issues=problemsNow()
 }
 }
 }
 check(!issues.length,'Cannot fit this update safely. '+issues.slice(0,3).map(([id,m])=>id+' · '+m).join(', ')+'. Request less material, allow reflow or choose a wider target.')
 checkProject(doc)
}
function reviewScoped(file){
 const t=issuedAI(file),original=doc,ids=selection.slice(),host=$('#report')
 const choice=$('[data-key=target]',modal)
 choice.value='Apply Revision';choice.onchange()
 const before=new Set(validate().map(a=>JSON.stringify(a)))
 try{
 doc=copy(original)
 const state=scopedDraft(file,t)
 fitScoped(t,state,before)
 const draft=doc
 check(JSON.stringify(draft)!==JSON.stringify(original),'The response makes no changes.')
 host.innerHTML='<h3>Review AI update</h3><p>'+esc(t.label)+'</p><p>'+esc(t.description)+' · '+file.operations.length+' operations · '+state.removed.size+' removed or replaced IDs</p>'+
 (file.notes?'<p>'+esc(file.notes)+'</p>':'')+
 '<details><summary>Inspect operations</summary><pre></pre></details><div id=aiPages></div>'+btn('Apply AI update','Apply AI update','primary')
 $('pre',host).textContent=JSON.stringify(file.operations,null,2)
 miniatures($('#aiPages'),Math.min(360,innerWidth*.6))
 const source=$('#raw').value
 actions['Apply AI update']=()=>{
 try{
 check($('#raw')?.value===source&&choice.value==='Apply Revision'&&$('#aiPages'),'Preview this response again.')
 issuedAI(file)
 change(()=>{doc=draft;selection=ids.filter(find)})
 rawSource='';modal.close();notice('AI update applied · Ctrl+Z to undo')
 }catch(e){host.textContent=e.message}
 }
 }finally{doc=original;selection=ids;draw();audit()}
}
