'use strict'
const objectives=['Generate New Cheatsheet','Append Content','Revise Existing Cheatsheet','Audit Existing Cheatsheet']
const revisionLayouts=['Fit affected topics','Preserve existing layout','Optimize affected pages','Auto-Optimize document','Auto-Cram','Auto-Fill']
const opFields={
 addTopic:'pageId, topic {id,title,elements}',updateTopic:'topicId, changes {title or section}',removeTopic:'topicId',
 addElement:'topicId, element {id,type,...}',updateElement:'elementId, changes {only changed data fields}',removeElement:'elementId',
 moveElement:'elementId, topicId, optional index',moveTopic:'topicId, pageId, optional section and index',
 updateFormatting:'targetId, changes {style fields}',updateLayout:'targetId, changes {x,y,w,h or columns,inside,columnGap}'
}
function objectivePrompt(v,intro,notes){
 const audit=v.Objective===objectives[3]
 const context=v['Study source']===genericMode?'Use only my request and the supplied export.':intro.split('This file will be appended')[0]
 return context+' Review the attached AI Editable Document using the relevant study materials. Independently verify equations and flag uncertainty. Respect locks and the page budget.\nPreferences '+JSON.stringify(v)+'\nAdditional Notes\n'+notes+'\n'+
 (audit?'Return a coverage and accuracy audit only. Identify missing concepts and equations, mistakes, duplicates and space tradeoffs by topic and element ID. Do not produce edits.':
 'Return a downloadable UTF-8 file named Changes.revision.json containing only requested changes. If the export is missing, request it. Copy documentId and baseRevision exactly from the export. Use existing IDs for targets and new unique IDs for additions. Use zero-based indices. Omitted items stay unchanged. Never remove, move or reformat anything unless explicitly requested. Keep existing types. Verify the JSON and escape LaTeX backslashes. Use the following envelope, replacing the example values.\n'+JSON.stringify({schemaVersion:'1.0',fileType:'revision',documentId:'COPY_ID',baseRevision:'COPY_REVISION',operations:[{operation:'updateElement',elementId:'existingId',changes:{description:'Corrected explanation'}}]})+'\nAllowed operation names and fields '+JSON.stringify(opFields)+'\nFor element shapes only, use this registry. Do not return a full topic import.\n'+JSON.stringify(types))
}
function stable(value){
 return JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
}
function documentKey(){return doc.documentId||doc.pages[0].id}
function revisionKey(){
 const normalized=copy(doc)
 for(const page of normalized.pages)for(const box of page.boxes)for(const e of box.elements)delete e.data.id
 const s=stable(normalized)
 let a=2166136261,b=5381
 for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b,33)^s.charCodeAt(i)}
 return 'r'+(a>>>0).toString(16)+'-'+(b>>>0).toString(16)
}
function dataFields(d){
 check(d&&Object.hasOwn(types,d.type),'Unknown element type')
 return Object.fromEntries(['type','name',...Object.keys(types[d.type])].filter(k=>Object.hasOwn(d,k)).map(k=>[k,d[k]]))
}
function exportSheet(full=true,embed=false){
 const {pages,...settings}=doc
 const capacity=sum(pages.map(p=>safe(p).w*safe(p).h)),occupied=sum(boxes().map(b=>b.w*b.h))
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
 const basic={schemaVersion:'1.0',document:{title:doc.title,subject:doc.subject,requestedPages:targetCount()},topics}
 if(!full)return basic
 return {...basic,fileType:'editable',appVersion:'3.0',documentId:documentKey(),baseRevision:revisionKey(),settings,
 pages:pages.map(({boxes,...rest})=>rest),layoutSummary:{averagePageUtilization:fraction,estimatedFreeSpace:1-fraction,adjustments:adjustment(),targetPages:targetCount(),currentPages:pages.length,...layoutMetrics(alerts),warnings:alerts},
 revisionOperations:opFields}
}
actions['Export Content']=()=>{
 show('Export Content',field('Export format','AI Editable Document','kind',['AI Editable Document','Content Only','Full Project Backup','Grouped layout (2.0)'])+field('Embed image data',false,'embed')+'<p id=exportHelp></p>'+btn('Download JSON','Download export','primary'))
 const mode=$('[data-key=kind]',modal)
 mode.onchange=()=>{
 $('[data-key=embed]',modal).parentElement.hidden=mode.selectedIndex!==0
 $('#exportHelp').textContent=[
 'Includes content, IDs, layout, drawings and revision information. Keep this project open or save a backup before asking for changes. Image references require the original project unless embedded.',
 'Academic content and embedded images for a new import. Layout and revision information are omitted.',
 'Exact editable project with images, drawings and layout. Restore with File → Open.',
 'Portable grouped content, exact geometry, embedded images and typography. Use a native backup for drawings and full project recovery.'
 ][mode.selectedIndex]
 };mode.onchange()
}
actions['Download export']=()=>{
 const v=values(),full=v.kind==='AI Editable Document'
 if(v.kind==='Grouped layout (2.0)'){try{download(doc.title+'.groups.json',groupExport())}catch(e){return alert(e.message)}}
 else if(v.kind==='Full Project Backup')download(doc.title+'.project.json',doc)
 else download(doc.title+(full?'.editable.json':'.cheatsheet.json'),exportSheet(full,v.embed))
 modal.close()
}
function restoreSheet(file){
 check(file.schemaVersion==='1.0'&&file.settings&&Array.isArray(file.pages),'Invalid editable document')
 const project={...file.settings,pages:file.pages.map(p=>({...p,boxes:[]}))}
 for(const t of file.topics){
 const p=project.pages.find(p=>p.id===t.pageId)
 check(p,'Unknown page '+t.pageId)
 p.boxes.push({...t.placement,id:t.id,title:t.title,elements:t.elements.map(e=>{
 check(!e.assetId||e.src,'This file references external image data. Reopen the original project to apply edits.')
 const data=imported(dataFields(e))
 return {...e.placement,id:e.id,data:{...data,id:e.id}}
 })})
 }
 return checkProject(project)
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
 function rememberId(id){check(validId.test(id)&&!seen.has(id),'Invalid or duplicate ID '+id);seen.add(id)}
 for(const t of file.topics){
 rememberId(t.id)
 const b=find(t.id)
 if(!b)ops.push({operation:'addTopic',pageId:t.pageId,topic:{id:t.id,title:t.title,elements:[]}})
 else{
 check(b.elements,'ID is not a topic '+t.id)
 placement(b,t.placement)
 if(t.placement?.section!==undefined&&t.placement.section!==b.section)ops.push({operation:'updateTopic',topicId:t.id,changes:{section:t.placement.section}})
 if(t.title!==undefined&&t.title!==b.title)ops.push({operation:'updateTopic',topicId:t.id,changes:{title:t.title}})
 if(t.pageId&&parent(b).id!==t.pageId)ops.push({operation:'moveTopic',topicId:t.id,pageId:t.pageId})
 }
 for(const d of t.elements){
 rememberId(d.id)
 const e=find(d.id),data=dataFields(d)
 if(!e){ops.push({operation:'addElement',topicId:t.id,element:{id:d.id,...data}});continue}
 check(e.data?.type===d.type,'Element type mismatch '+d.id)
 placement(e,d.placement)
 if(parent(e).id!==t.id)ops.push({operation:'moveElement',elementId:d.id,topicId:t.id})
 const changes=Object.fromEntries(Object.entries(data).filter(([k,v])=>stable(e.data[k])!==stable(v)))
 if(Object.keys(changes).length)ops.push({operation:'updateElement',elementId:d.id,changes})
 }
 }
 return ops
}
function checkRevision(file){
 check(file.schemaVersion==='1.0','Unsupported revision schema')
 check(file.documentId===documentKey(),'Different document. Open the original project before applying revisions.')
 check(file.baseRevision===revisionKey(),'This revision is out of date. Export the current document and regenerate the changes.')
}
function applyOperations(ops,mode){
 const touched=new Set(),affected=new Set(),reserved=new Set(objects().map(o=>o.id))
 const take=(id,kind)=>{
 const item=find(id)
 check(item&&(!kind||item[kind]),'Missing or incompatible target '+id)
 check(!locked(item),'Locked target '+id)
 return item
 }
 function newId(id){check(typeof id==='string'&&validId.test(id)&&!reserved.has(id),'Invalid or duplicate ID '+id);reserved.add(id);return id}
 function mark(b){touched.add(b.id);affected.add(parent(b).id)}
 function insertAt(list,o,i=list.length){check(Number.isInteger(i)&&i>=0&&i<=list.length,'Invalid insertion index');list.splice(i,0,o)}
 function add(b,d,index){
 const data=dataFields(d);validateData(data)
 const id=newId(d.id),e={...element(d.type),id,data:imported({...data,id})}
 e.w=room(b).w;e.y=Math.max(0,...b.elements.map(t=>t.y+t.h+style(b).spacing))
 insertAt(b.elements,e,index);e.h=measure(e,style(e)).h;mark(b)
 }
 for(const op of ops){
 const {operation:k,topicId,elementId,pageId,changes:c}=op
 check(Object.hasOwn(opFields,k),'Unknown operation '+k)
 if(k.startsWith('update'))check(c&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).length,'Missing changes')
 switch(k){
 case 'addTopic':{
 const t=op.topic,p=take(pageId??doc.pages[0].id,'boxes')
 check(typeof t.title==='string'&&t.title.trim()&&Array.isArray(t.elements),'Invalid topic')
 const b={...box(),id:newId(t.id),title:t.title,section:t.section||''}
 const area=safe(p);b.w=Math.min(b.w,area.w)
 Object.assign(b,place(b,area,obstacles(p,p.boxes),0)||{x:area.x,y:area.y})
 insertAt(p.boxes,b,op.index);mark(b)
 for(const d of t.elements)add(b,d)
 break}
 case 'addElement':add(take(topicId,'elements'),op.element,op.index);break
 case 'updateElement':{
 const e=take(elementId,'data')
 check(Object.keys(c).every(f=>f==='name'||Object.hasOwn(types[e.data.type],f)),'Unsupported element field')
 e.data={...e.data,...c};validateData(e.data);mark(parent(e));break}
 case 'updateTopic':{
 const b=take(topicId,'elements')
 check(Object.keys(c).every(f=>['title','section'].includes(f)&&typeof c[f]==='string')&&c.title?.trim()!=='','Invalid title or section')
 Object.assign(b,c);mark(b);break}
 case 'moveTopic':case 'moveElement':case 'removeTopic':case 'removeElement':{
 const topic=k.endsWith('Topic'),o=topic?take(topicId,'elements'):take(elementId,'data'),from=parent(o)
 check(!o.elements?.some(e=>e.locked),'Topic contains locked elements')
 if(topic)affected.add(from.id);else mark(from)
 const dest=k.startsWith('move')?(topic?take(pageId,'boxes'):take(topicId,'elements')):null
 siblings(o).splice(siblings(o).indexOf(o),1)
 if(dest){
 insertAt(topic?dest.boxes:dest.elements,o,op.index)
 if(topic&&op.section!==undefined)o.section=op.section
 mark(topic?o:dest);clamp(o)
 }
 break}
 case 'updateFormatting':case 'updateLayout':{
 const o=take(op.targetId)
 check(!o.elements?.some(e=>e.locked)&&!o.boxes?.some(b=>b.locked||b.elements.some(e=>e.locked)),'Target contains locked content')
 if(k==='updateFormatting'){
 check(Object.keys(c).every(f=>Object.hasOwn(base,f)&&typeof c[f]===typeof base[f]&&(typeof c[f]!=='number'||c[f]>=0&&(!['scale','body','formula','line','heading'].includes(f)||c[f]>0))),'Invalid formatting')
 o.style={...o.style,...c}
 }else for(const [f,v] of Object.entries(c)){
 check(Number.isFinite(v),'Expected numeric layout value')
 if(!o.boxes&&['x','y','w','h'].includes(f)){check(!(['x','y'].includes(f)?o.positionLock:o.sizeLock),'Locked geometry');o[f]=v}
 else{check(!o.data&&['columns','inside','columnGap'].includes(f),'Unsupported layout field');o.layout={...o.layout,[f]:v}}
 }
 if(o.boxes){affected.add(o.id);o.boxes.forEach(mark)}else mark(o.data?parent(o):o)
 break}
 }
 }
 checkProject(doc)
 const changed=boxes().filter(b=>touched.has(b.id))
 if(mode==='Fit affected topics')changed.forEach(b=>fit(b))
 if(mode==='Optimize affected pages')for(const p of doc.pages.filter(p=>affected.has(p.id)))pack(p.boxes,[p])
 if(mode==='Auto-Optimize document')optimize()
 if(mode==='Auto-Cram'){draw();cram()}
 if(mode==='Auto-Fill'){draw();autoFill()}
 checkProject(doc)
}
function reviewRevision(file){
 const host=$('#report')
 if(file.fileType==='editable'&&!boxes().length&&file.documentId!==documentKey()){
 host.innerHTML='<p>Restore this exported sheet as a new project. The current document will be replaced.</p>'+btn('Restore document','Restore editable')
 actions['Restore editable']=()=>{try{const project=restoreSheet(file);change(()=>{doc=project;fileHandle=null;selection=[]});modal.close()}catch(e){host.textContent=e.message}}
 return
 }
 checkRevision(file)
 const ops=file.fileType==='editable'?fullChanges(file):file.operations
 check(Array.isArray(ops)&&ops.length,'No changes found.')
 const target=$('[data-key=target]',modal)
 target.value='Apply Revision';target.onchange()
 const counts={},ids=new Set()
 const entries=ops.map((op,i)=>{
 check(op&&Object.hasOwn(opFields,op.operation),'Unknown operation')
 const key=op.operation.replace(/([A-Z])/g,' $1')
 counts[key]=(counts[key]||0)+1
 const id=op.elementId||op.targetId||op.topicId||op.topic?.id
 const item=find(id),data=item?.data||item
 if(item?.data&&op.operation!=='addElement')ids.add(id)
 if(op.operation==='removeTopic'&&item?.elements)item.elements.forEach(e=>ids.add(e.id))
 const previous=op.changes?Object.fromEntries(Object.keys(op.changes).map(k=>[k,op.operation==='updateFormatting'?item?.style?.[k]:data?.[k]??item?.layout?.[k]])):null
 const name=[item?.data?parent(item).title:'',item?.title||item?.data?.name||item?.data?.type||op.topic?.title||id,op.element?.name||op.element?.type].filter(Boolean).join(' / ')
 return '<div class=revisionRow><input type=checkbox aria-label="Change '+(i+1)+'" '+(op.operation.startsWith('remove')?'':'checked')+'><details><summary>'+esc(key+' · '+name)+'</summary><pre>'+esc(JSON.stringify({previous,proposed:op},null,2))+'</pre></details></div>'
 })
 host.innerHTML='<h3>Review changes</h3><p>'+Object.entries(counts).map(([k,v])=>v+' '+k).join(' · ')+' · '+(boxes().flatMap(b=>b.elements).length-ids.size)+' existing elements unchanged</p><div class=row>'+buttons('Select All|Deselect All')+'</div><div id=revisionList>'+entries.join('')+'</div>'+field('After revision',ops.some(o=>o.operation==='updateLayout')?revisionLayouts[1]:revisionLayouts[0],'afterRevision',revisionLayouts)+'<div class=row>'+btn('Preview Changes','Show revision')+btn('Apply Selected Changes','Commit revision','primary')+btn('Cancel','Close')+'</div><p id=revisionStatus role=status></p><div id=revisionPreview></div>'
 const checks=all('.revisionRow input',host),status=$('#revisionStatus'),preview=$('#revisionPreview')
 function changed(){preview.replaceChildren();status.textContent=checks.filter(n=>n.checked).length+' of '+ops.length+' selected'}
 host.onchange=changed;changed()
 for(const name of ['Select All','Deselect All'])actions[name]=()=>{checks.forEach(n=>n.checked=name==='Select All');changed()}
 function run(commit){
 const old=doc,chosen=ops.filter((_,i)=>checks[i].checked)
 let next
 try{
 checkRevision(file);check(chosen.length,'Select at least one change.')
 if(commit&&chosen.some(op=>op.operation.startsWith('remove'))&&!confirm('Delete the selected items, including the contents of any removed topics?'))return
 check(target.value==='Apply Revision','Choose Apply Revision.')
 doc=copy(old);applyOperations(chosen,values().afterRevision);draw()
 const issues=validate()
 status.textContent=chosen.length+' selected · '+issues.length+' layout warnings · '+typeSummary()
 if(!commit){miniatures(preview,300);preview.scrollIntoView({block:'nearest'})}
 else if(!issues.length||confirm(status.textContent+'. Apply these changes?'))next=doc
 }catch(e){status.textContent=e.message}
 finally{doc=old;draw();audit()}
 if(next){modal.close();rawSource='';change(()=>doc=next)}
 }
 actions['Show revision']=()=>run(false)
 actions['Commit revision']=()=>run(true)
 host.scrollIntoView({block:'nearest'})
}
