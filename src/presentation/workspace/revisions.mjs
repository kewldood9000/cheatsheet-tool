import {dataFields} from '../../domain/document/content.mjs'
import {documentKey as keyOf,revisionKey as revisionOf,checkRevision as guardRevision} from '../../domain/document/revision.mjs'
import {exportSheet as encodeSheet,restoreSheet,fullChanges as editableChanges,revisionOperations as opFields} from '../../domain/document/editable-codec.mjs'

// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createRevisions({appPort,dialogsPort,groupsPort,layoutPort,modelPort,renderPort,studioPort,typographyPort,exchangeOperations}){
const revisionLayouts=['Fit affected topics','Preserve existing layout','Optimize affected pages','Auto-Cram','Auto-Fill']
function documentKey(){return keyOf(modelPort.currentProject())}
function revisionKey(){return revisionOf(modelPort.currentProject())}
function checkRevision(file){return guardRevision(modelPort.currentProject(),file)}
function exportSheet(full=true,embed=false){
 return encodeSheet(modelPort.currentProject(),{full,embed,...(full?{metrics:studioPort.layoutMetrics(appPort.alerts),warnings:appPort.alerts}:{})})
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
function reviewRevision(file){
 const host=modelPort.$('#report')
 if(file.fileType==='editable'&&!modelPort.boxes().length&&file.documentId!==documentKey()){
 host.innerHTML='<p>Restore this exported sheet as a new project. The current document will be replaced.</p>'+appPort.btn('Restore document','Restore editable')
 appPort.actions['Restore editable']=()=>{try{const project=restoreSheet(file),{token}=modelPort.projectSession.begin('file-open');studioPort.acceptOpen(token,project);dialogsPort.modal.close()}catch(e){host.textContent=e.message}}
 return
 }
 checkRevision(file)
 const ops=file.fileType==='editable'?editableChanges(modelPort.currentProject(),file):file.operations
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
 const draft=exchangeOperations.applyRevision(chosen,dialogsPort.values().afterRevision,modelPort.copy(review.source))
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
  checkRevision,
  dataFields,
  documentKey,
  reviewRevision,
  revisionKey
 })
}
