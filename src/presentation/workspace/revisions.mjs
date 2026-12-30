// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createRevisions({appPort,automaticPort,dialogsPort,groupsPort,layoutPort,modelPort,renderPort,studioPort,typographyPort}){
const revisionLayouts=['Fit affected topics','Preserve existing layout','Optimize affected pages','Auto-Cram','Auto-Fill']
const opFields={
 addTopic:'pageId, topic {id,title,elements}',updateTopic:'topicId, changes {title or section}',removeTopic:'topicId',
 addElement:'topicId, element {id,type,...}',updateElement:'elementId, changes {only changed data fields}',removeElement:'elementId',
 moveElement:'elementId, topicId, optional index',moveTopic:'topicId, pageId, optional section and index',
 updateFormatting:'targetId, changes {style fields}',updateLayout:'targetId, changes {x,y,w,h or columns,inside,columnGap}'
}
function stable(value){
 return JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
}
function documentKey(){return modelPort.currentProject().documentId||modelPort.currentProject().pages[0].id}
function revisionKey(){
 const normalized=modelPort.copy(modelPort.currentProject())
 for(const page of normalized.pages)for(const box of page.boxes)for(const e of box.elements)delete e.data.id
 const s=stable(normalized)
 let a=2166136261,b=5381
 for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b,33)^s.charCodeAt(i)}
 return 'r'+(a>>>0).toString(16)+'-'+(b>>>0).toString(16)
}
function dataFields(d){
 modelPort.check(d&&Object.hasOwn(modelPort.types,d.type),'Unknown element type')
 return Object.fromEntries(['type','name',...Object.keys(modelPort.types[d.type])].filter(k=>Object.hasOwn(d,k)).map(k=>[k,d[k]]))
}
function exportSheet(full=true,embed=false){
 const {pages,...settings}=modelPort.currentProject()
 const capacity=modelPort.sum(pages.map(p=>modelPort.safe(p).w*modelPort.safe(p).h)),occupied=modelPort.sum(modelPort.boxes().map(b=>b.w*b.h))
 const fraction=Math.min(1,occupied/capacity)
 const topics=pages.flatMap(p=>p.boxes.map(b=>{
 const {elements,id,title,...placement}=b
 return {id,title,...(full?{pageId:p.id,placement}:{}),elements:elements.map(e=>{
 const {data,id,...placement}=e
 const d=dataFields(data)
 if(full&&!embed&&d.src){delete d.src;d.assetId=id}
 return {id,...d,...(full?{placement}:{})}
 })}
 }))
 const basic={schemaVersion:'1.0',document:{title:modelPort.currentProject().title,subject:modelPort.currentProject().subject,requestedPages:modelPort.targetCount()},topics}
 if(!full)return basic
 return {...basic,fileType:'editable',appVersion:'3.0',documentId:documentKey(),baseRevision:revisionKey(),settings,
 pages:pages.map(({boxes,...rest})=>rest),layoutSummary:{averagePageUtilization:fraction,estimatedFreeSpace:1-fraction,adjustments:layoutPort.adjustment(),targetPages:modelPort.targetCount(),currentPages:pages.length,...studioPort.layoutMetrics(appPort.alerts),warnings:appPort.alerts},
 revisionOperations:opFields}
}
appPort.actions['Export Content']=()=>{
 dialogsPort.show('Export Content',appPort.field('Export format','AI Editable Document','kind',['AI Editable Document','Content Only','Full Project Backup','Grouped layout (2.0)'])+appPort.field('Embed image data',false,'embed')+'<p id=exportHelp></p>'+appPort.btn('Download JSON','Download export','primary'))
 const mode=modelPort.$('[data-key=kind]',dialogsPort.modal)
 mode.onchange=()=>{
 modelPort.$('[data-key=embed]',dialogsPort.modal).parentElement.hidden=mode.selectedIndex!==0
 modelPort.$('#exportHelp').textContent=[
 'Includes content, IDs, layout, drawings and revision information. Keep this project open or save a backup before asking for changes. Image references require the original project unless embedded.',
 'Academic content and embedded images for a new import. Layout and revision information are omitted.',
 'Exact editable project with images, drawings and layout. Restore with Project → Open.',
 'Portable grouped content, exact geometry, embedded images and typography. Use a native backup for drawings and full project recovery.'
 ][mode.selectedIndex]
 };mode.onchange()
}
appPort.actions['Download export']=()=>{
 const v=dialogsPort.values(),full=v.kind==='AI Editable Document'
 if(v.kind==='Grouped layout (2.0)'){try{appPort.download(modelPort.currentProject().title+'.groups.json',groupsPort.groupExport())}catch(e){return alert(e.message)}}
 else if(v.kind==='Full Project Backup')appPort.download(modelPort.currentProject().title+'.project.json',modelPort.currentProject())
 else appPort.download(modelPort.currentProject().title+(full?'.editable.json':'.cheatsheet.json'),exportSheet(full,v.embed))
 dialogsPort.modal.close()
}
function restoreSheet(file){
 modelPort.check(file.schemaVersion==='1.0'&&file.settings&&Array.isArray(file.pages),'Invalid editable document')
 const project={...file.settings,pages:file.pages.map(p=>({...p,boxes:[]}))}
 for(const t of file.topics){
 const p=project.pages.find(p=>p.id===t.pageId)
 modelPort.check(p,'Unknown page '+t.pageId)
 p.boxes.push({...t.placement,id:t.id,title:t.title,elements:t.elements.map(e=>{
 modelPort.check(!e.assetId||e.src,'This file references external image data. Reopen the original project to apply edits.')
 const data=modelPort.imported(dataFields(e))
 return {...e.placement,id:e.id,data:{...data,id:e.id}}
 })})
 }
 return modelPort.checkProject(project)
}
function fullChanges(file){
 const ops=[],seen=new Set()
 function placement(o,p){
 if(!p)return
 const geo=Object.fromEntries(['x','y','w','h'].filter(k=>k in p&&p[k]!==o[k]).map(k=>[k,p[k]]))
 if(Object.keys(geo).length)ops.push({operation:'updateLayout',targetId:o.id,changes:geo})
 const formatting=Object.fromEntries(Object.entries(p.style||{}).filter(([k,v])=>o.style[k]!==v))
 if(Object.keys(formatting).length)ops.push({operation:'updateFormatting',targetId:o.id,changes:formatting})
 }
 function rememberId(id){modelPort.check(modelPort.validId.test(id)&&!seen.has(id),'Invalid or duplicate ID '+id);seen.add(id)}
 for(const t of file.topics){
 rememberId(t.id)
 const b=modelPort.find(t.id)
 if(!b)ops.push({operation:'addTopic',pageId:t.pageId,topic:{id:t.id,title:t.title,elements:[]}})
 else{
 modelPort.check(b.elements,'ID is not a topic '+t.id)
 placement(b,t.placement)
 if(t.placement?.section!==undefined&&t.placement.section!==b.section)ops.push({operation:'updateTopic',topicId:t.id,changes:{section:t.placement.section}})
 if(t.title!==undefined&&t.title!==b.title)ops.push({operation:'updateTopic',topicId:t.id,changes:{title:t.title}})
 if(t.pageId&&modelPort.parent(b).id!==t.pageId)ops.push({operation:'moveTopic',topicId:t.id,pageId:t.pageId})
 }
 for(const d of t.elements){
 rememberId(d.id)
 const e=modelPort.find(d.id),data=dataFields(d)
 if(!e){ops.push({operation:'addElement',topicId:t.id,element:{id:d.id,...data}});continue}
 modelPort.check(e.data?.type===d.type,'Element type mismatch '+d.id)
 placement(e,d.placement)
 if(modelPort.parent(e).id!==t.id)ops.push({operation:'moveElement',elementId:d.id,topicId:t.id})
 const changes=Object.fromEntries(Object.entries(data).filter(([k,v])=>stable(e.data[k])!==stable(v)))
 if(Object.keys(changes).length)ops.push({operation:'updateElement',elementId:d.id,changes})
 }
 }
 return ops
}
function checkRevision(file){
 modelPort.check(file.schemaVersion==='1.0','Unsupported revision schema')
 modelPort.check(file.documentId===documentKey(),'Different document. Open the original project before applying revisions.')
 modelPort.check(file.baseRevision===revisionKey(),'This revision is out of date. Export the current document and regenerate the changes.')
}
function applyOperations(ops,mode,project){
 const {objects,find,locked,parent,safe,style,siblings,boxes}=modelPort.projectQueries(project)
 const touched=new Set(),affected=new Set(),reserved=new Set(objects().map(o=>o.id))
 const take=(id,kind)=>{
 const item=find(id)
 modelPort.check(item&&(!kind||item[kind]),'Missing or incompatible target '+id)
 modelPort.check(!locked(item),'Locked target '+id)
 return item
 }
 function newId(id){modelPort.check(typeof id==='string'&&modelPort.validId.test(id)&&!reserved.has(id),'Invalid or duplicate ID '+id);reserved.add(id);return id}
 function mark(b){touched.add(b.id);affected.add(parent(b).id)}
 function insertAt(list,o,i=list.length){modelPort.check(Number.isInteger(i)&&i>=0&&i<=list.length,'Invalid insertion index');list.splice(i,0,o)}
 function add(b,d,index){
 const data=dataFields(d);modelPort.validateData(data)
 const id=newId(d.id),e={...modelPort.element(d.type),id,data:modelPort.imported({...data,id})}
 e.w=layoutPort.room(b,project).w;e.y=Math.max(0,...b.elements.map(t=>t.y+t.h+style(b).spacing))
 insertAt(b.elements,e,index);e.h=layoutPort.measure(e,style(e),project).h;mark(b)
 }
 for(const op of ops){
 const {operation:k,topicId,elementId,pageId,changes:c}=op
 modelPort.check(Object.hasOwn(opFields,k),'Unknown operation '+k)
 if(k.startsWith('update'))modelPort.check(c&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).length,'Missing changes')
 switch(k){
 case 'addTopic':{
 const t=op.topic,p=take(pageId??project.pages[0].id,'boxes')
 modelPort.check(typeof t.title==='string'&&t.title.trim()&&Array.isArray(t.elements),'Invalid topic')
 const b={...modelPort.box(),id:newId(t.id),title:t.title,section:t.section||''}
 const area=safe(p);b.w=Math.min(b.w,area.w)
 Object.assign(b,layoutPort.place(b,area,layoutPort.layoutPageObstacles(p,p.boxes,project),0)||{x:area.x,y:area.y})
 insertAt(p.boxes,b,op.index);mark(b)
 for(const d of t.elements)add(b,d)
 break}
 case 'addElement':add(take(topicId,'elements'),op.element,op.index);break
 case 'updateElement':{
 const e=take(elementId,'data')
 modelPort.check(Object.keys(c).every(f=>f==='name'||Object.hasOwn(modelPort.types[e.data.type],f)),'Unsupported element field')
 e.data={...e.data,...c};modelPort.validateData(e.data);mark(parent(e));break}
 case 'updateTopic':{
 const b=take(topicId,'elements')
 modelPort.check(Object.keys(c).every(f=>['title','section'].includes(f)&&typeof c[f]==='string')&&c.title?.trim()!=='','Invalid title or section')
 Object.assign(b,c);mark(b);break}
 case 'moveTopic':case 'moveElement':case 'removeTopic':case 'removeElement':{
 const topic=k.endsWith('Topic'),o=topic?take(topicId,'elements'):take(elementId,'data'),from=parent(o)
 modelPort.check(!o.elements?.some(e=>e.locked),'Topic contains locked elements')
 if(topic)affected.add(from.id);else mark(from)
 const dest=k.startsWith('move')?(topic?take(pageId,'boxes'):take(topicId,'elements')):null
 siblings(o).splice(siblings(o).indexOf(o),1)
 if(dest){
 insertAt(topic?dest.boxes:dest.elements,o,op.index)
 if(topic&&op.section!==undefined)o.section=op.section
 mark(topic?o:dest);layoutPort.clamp(o,project)
 }
 break}
 case 'updateFormatting':case 'updateLayout':{
 const o=take(op.targetId)
 modelPort.check(!o.elements?.some(e=>e.locked)&&!o.boxes?.some(b=>b.locked||b.elements.some(e=>e.locked)),'Target contains locked content')
 if(k==='updateFormatting'){
 modelPort.check(Object.keys(c).every(f=>Object.hasOwn(modelPort.base,f)&&typeof c[f]===typeof modelPort.base[f]&&(typeof c[f]!=='number'||c[f]>=0&&(!['scale','body','formula','line','heading'].includes(f)||c[f]>0))),'Invalid formatting')
 o.style={...o.style,...c}
 }else for(const [f,v] of Object.entries(c)){
 modelPort.check(Number.isFinite(v),'Expected numeric layout value')
 if(!o.boxes&&['x','y','w','h'].includes(f)){modelPort.check(!(['x','y'].includes(f)?o.positionLock:o.sizeLock),'Locked geometry');o[f]=v}
 else{modelPort.check(!o.data&&['columns','inside','columnGap'].includes(f),'Unsupported layout field');o.layout={...o.layout,[f]:v}}
 }
 if(o.boxes){affected.add(o.id);o.boxes.forEach(mark)}else mark(o.data?parent(o):o)
 break}
 }
 }
 modelPort.checkProject(project)
 const changed=boxes().filter(b=>touched.has(b.id))
 if(mode==='Fit affected topics'){
   const session=layoutPort.createLayoutMeasurements()
   // Reflow only the edited record; unrelated page content is an obstacle.
   changed.forEach(b=>layoutPort.reflowAffectedTopic(b,session,[],project))
 }
 if(mode==='Optimize affected pages')for(const p of project.pages.filter(p=>affected.has(p.id))){
   const warnings=renderPort.withRenderedCandidate(project,()=>layoutPort.validate(project)),source=modelPort.copy(project),scope=layoutPort.autoScope('page',[p.id],project),opts={...layoutPort.autoOptions(project),target:project.pages.length},contract=layoutPort.layoutContract(source,scope,'pack',opts)
   if(scope.mutable.length){const run=layoutPort.searchLayout(scope,'pack',opts,warnings,project);while(!run.next().done){};renderPort.withRenderedCandidate(project,()=>automaticPort.validateAutomatic(scope,'pack',opts,contract,warnings,project))}
 }

 if(mode==='Auto-Cram')project=automaticPort.documentLayoutCandidate(project,'cram',{gap:0})
 if(mode==='Auto-Fill')project=automaticPort.documentLayoutCandidate(project,'fill')
 modelPort.checkProject(project)
 return project
}
function reviewRevision(file){
 const host=modelPort.$('#report')
 if(file.fileType==='editable'&&!modelPort.boxes().length&&file.documentId!==documentKey()){
 host.innerHTML='<p>Restore this exported sheet as a new project. The current document will be replaced.</p>'+appPort.btn('Restore document','Restore editable')
 appPort.actions['Restore editable']=()=>{try{const project=restoreSheet(file),{token}=modelPort.projectSession.begin('file-open');studioPort.acceptOpen(token,project);dialogsPort.modal.close()}catch(e){host.textContent=e.message}}
 return
 }
 checkRevision(file)
 const ops=file.fileType==='editable'?fullChanges(file):file.operations
 modelPort.check(Array.isArray(ops)&&ops.length,'No changes found.')
 const target=modelPort.$('[data-key=target]',dialogsPort.modal)
 target.value='Apply Revision';target.onchange()
 const counts={},ids=new Set()
 const entries=ops.map((op,i)=>{
 modelPort.check(op&&Object.hasOwn(opFields,op.operation),'Unknown operation')
 const key=op.operation.replace(/([A-Z])/g,' $1')
 counts[key]=(counts[key]||0)+1
 const id=op.elementId||op.targetId||op.topicId||op.topic?.id
 const item=modelPort.find(id),data=item?.data||item
 if(item?.data&&op.operation!=='addElement')ids.add(id)
 if(op.operation==='removeTopic'&&item?.elements)item.elements.forEach(e=>ids.add(e.id))
 const previous=op.changes?Object.fromEntries(Object.keys(op.changes).map(k=>[k,op.operation==='updateFormatting'?item?.style?.[k]:data?.[k]??item?.layout?.[k]])):null
 const name=[item?.data?modelPort.parent(item).title:'',item?.title||item?.data?.name||item?.data?.type||op.topic?.title||id,op.element?.name||op.element?.type].filter(Boolean).join(' / ')
 return '<div class=revisionRow><input type=checkbox aria-label="Change '+(i+1)+'" '+(op.operation.startsWith('remove')?'':'checked')+'><details><summary>'+modelPort.esc(key+' · '+name)+'</summary><pre>'+modelPort.esc(JSON.stringify({previous,proposed:op},null,2))+'</pre></details></div>'
 })
 host.innerHTML='<h3>Review changes</h3><p>'+Object.entries(counts).map(([k,v])=>v+' '+k).join(' · ')+' · '+(modelPort.boxes().flatMap(b=>b.elements).length-ids.size)+' existing elements unchanged</p><div class=row>'+appPort.buttons('Select All|Deselect All')+'</div><div id=revisionList>'+entries.join('')+'</div>'+appPort.field('After revision',ops.some(o=>o.operation==='updateLayout')?revisionLayouts[1]:revisionLayouts[0],'afterRevision',revisionLayouts)+'<div class=row>'+appPort.btn('Preview Changes','Show revision')+appPort.btn('Apply Selected Changes','Commit revision','primary')+'</div><p id=revisionStatus role=status></p><div id=revisionPreview></div>'
 const checks=modelPort.all('.revisionRow input',host),status=modelPort.$('#revisionStatus'),preview=modelPort.$('#revisionPreview')
 function changed(){preview.replaceChildren();status.textContent=checks.filter(n=>n.checked).length+' of '+ops.length+' selected'}
 host.onchange=changed;changed()
 for(const name of ['Select All','Deselect All'])appPort.actions[name]=()=>{checks.forEach(n=>n.checked=name==='Select All');changed()}
 const review=modelPort.projectSession.begin("revision")
 dialogsPort.modal.addEventListener('close',function cancelReview(){if(dialogsPort.modal.open&&host.isConnected)return;modelPort.projectSession.cancel(review.token);dialogsPort.modal.removeEventListener('close',cancelReview)})
 function run(commit){
 const chosen=ops.filter((_,i)=>checks[i].checked)
 try{
 modelPort.check(modelPort.projectSession.isCurrent(review.token),"The document changed. Preview the revision again.");checkRevision(file);modelPort.check(chosen.length,'Select at least one change.')
 if(commit&&chosen.some(op=>op.operation.startsWith('remove'))&&!confirm('Delete the selected items, including the contents of any removed topics?'))return
 modelPort.check(target.value==='Apply Revision','Choose Apply Revision.')
 const draft=applyOperations(chosen,dialogsPort.values().afterRevision,modelPort.copy(review.source))
 renderPort.withRenderedCandidate(draft,()=>{
 const issues=layoutPort.validate(draft)
 status.textContent=chosen.length+' selected · '+issues.length+' layout warnings · '+typographyPort.typeSummary(draft)
 if(!commit){studioPort.miniatures(preview,300,false,draft);preview.scrollIntoView({block:'start'})}
 else if(!issues.length||confirm(status.textContent+'. Apply these changes?')){modelPort.projectSession.commit(review.token,draft);dialogsPort.modal.close();dialogsPort.rawSource=''}
 })
 if(commit&&!modelPort.projectSession.isCurrent(review.token))appPort.refresh()
 }catch(e){status.textContent=e.message}
 }
 appPort.actions['Show revision']=()=>run(false)
 appPort.actions['Commit revision']=()=>run(true)
 host.scrollIntoView({block:'nearest'})
}
 return Object.freeze({
  applyOperations,
  checkRevision,
  dataFields,
  documentKey,
  reviewRevision,
  revisionKey
 })
}
