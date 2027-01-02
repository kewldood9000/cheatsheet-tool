import {imported} from './content.mjs'
import {styleOptions} from './defaults.mjs'
import {objects,find as findIn,locked as isLocked,parent as parentOf,siblings as siblingsOf} from './queries.mjs'
import {normalizeProjectDraft} from './validation.mjs'
import {scopedFields,permittedAI,exactFields,nativeData,validateNew} from './scoped-policy.mjs'
import {applyRevisionMutations} from './revision-commands.mjs'
import {anchored,pinned} from '../layout/policy.mjs'
import {guard} from '../shared/diagnostics.mjs'
import {mergeAcademicMetadata,retireReferences,hierarchyIndex,appendTopicOrder,logicalFields,validateHierarchy} from './hierarchy.mjs'
import {applyHierarchyCommand} from './hierarchy-commands.mjs'
const check=guard('scoped.apply')
const presentationFields=Object.freeze(['widths','display','ratio','crop','grid','stem','labelPoints'])

// The issued ticket, rather than response-provided claims, authorizes each
// operation against the candidate's explicit current structure.
export function applyScopedMutations(project,file,t,geometry){
 const find=id=>findIn(project,id),locked=o=>isLocked(project,o),parent=o=>parentOf(project,o),siblings=o=>siblingsOf(project,o)
 exactFields(file,['fileType','schemaVersion','documentId','baseRevision','targetIds','requestId','operations','notes?'],'response')
 if(file.notes!==undefined)check(typeof file.notes==='string','INVALID_SCHEMA','Notes must be plain text.')
 check(Array.isArray(file.operations)&&file.operations.length,'INVALID_SCHEMA','Provide at least one operation.')
 const allowed=new Set(),touched=new Set(),newBoxes=new Set(),explicit=new Set(),removed=new Set()
 function include(o){
 check(o,'MISSING_TARGET','Target is missing. Reopen the generator.')
 allowed.add(o.id)
 for(const child of o.boxes||o.elements||[])include(child)
 }
 const logical=hierarchyIndex(project)
 if(t.kind==='document'){project.pages.forEach(include);for(const g of project.groups||[])allowed.add(g.id)}
 else if(t.kind==='branch'){
  check(t.targetIds.length===1&&logical.records.get(t.targetIds[0])?.kind==='group','MISSING_TARGET','Branch target is missing.')
  for(const r of logical.descendants(t.targetIds[0]))allowed.add(r.object.id)
 }else t.targetIds.forEach(id=>include(find(id)))
 const originalIds=new Set([...objects(project),...project.groups||[]].map(x=>x.id))
 function take(id){
 check(allowed.has(id),'UNAUTHORIZED_SCOPE','Outside the authorized selection: '+id,{targetIds:[id],constraint:'issued-scope'})
 const o=find(id);check(o&&!locked(o),'LOCKED_TARGET','Missing or locked object '+id,{targetIds:[id],constraint:'effective-lock'})
 return o
 }
 function movable(b){
 check(!anchored(b)&&!locked(b),'LOCKED_TARGET','Unlock the affected box and its contents before restructuring.',{targetIds:[b.id],constraint:'anchored-content'})
 }
 function mark(o){
 if(o.boxes)o.boxes.forEach(mark)
 else touched.add(o.data?parent(o).id:o.id)
 }
 const addedIds=new Set()
 const pendingLinks=[]
 const academic=!!t.academic||t.task==='populate'
 const allowedOps=permittedAI(t)
 if(['new','merge','move'].includes(t.task))check(file.operations.filter(op=>op?.operation===({new:'addTopic',merge:'mergeTopic',move:'moveTopic'})[t.task]).length===1,'UNAUTHORIZED_SCOPE','Return exactly one authorized structural change.')
 if(t.method==='Replace contents')check(file.operations.filter(op=>op?.operation==='replaceContents').length===1,'UNAUTHORIZED_SCOPE','Supply exactly one replacement list.')
 for(const op of file.operations){
 const k=op?.operation
 check(allowedOps.includes(k),'UNAUTHORIZED_SCOPE','Operation outside this task: '+k)
 exactFields(op,['operation',...scopedFields[k]],k)
 if(k==='setAcademicLinks'){
  check(allowed.has(op.targetId),'UNAUTHORIZED_SCOPE','Outside the authorized selection.',{constraint:'issued-scope'})
  const {operation,targetId,...values}=op
  applyHierarchyCommand(project,{type:'set-academic-links',id:targetId,values})
  const changed=find(targetId);if(changed)mark(changed)
  continue
 }
 if(k==='addBranchTopic'){
  const group=logical.records.get(op.groupId),page=find(op.pageId),topic=op.topic
  check(group?.kind==='group'&&allowed.has(op.groupId)&&!logical.effectiveLock(op.groupId),'UNAUTHORIZED_SCOPE','Use an unlocked branch inside the selected hierarchy.')
  check(page?.boxes&&!locked(page)&&page.id===t.destination,'UNAUTHORIZED_SCOPE','Use the authorized destination page.')
  exactFields(topic,['id','title','elements','methodIds?','helperRefs?'],'branch topic')
  check(Array.isArray(topic.elements)&&topic.elements.length,'INVALID_SCHEMA','Supply editable content.')
  topic.elements.forEach(e=>validateNew(e,true))
  applyRevisionMutations(project,[{operation:'addTopic',pageId:page.id,topic}],geometry)
  const b=find(topic.id);b.groupId=group.object.id;appendTopicOrder(project,[b])
  pendingLinks.push([b,logicalFields(topic,'topic')])
  for(const e of topic.elements)pendingLinks.push([find(e.id),logicalFields(e,'element')])
  newBoxes.add(b.id);include(b);mark(b);continue
 }
 if(k==='mergeTopic'){
 const src=take(op.topicId),dest=find(op.destinationId)
 check(src.elements&&dest?.elements&&dest!==src&&(t.task==='merge'?t.destination===dest.id:allowed.has(dest.id)),'UNAUTHORIZED_SCOPE','Choose the authorized destination box.')
 movable(src);movable(dest)
 mergeAcademicMetadata(src,dest)
 retireReferences(project,[src.id],{allowed:new Set([...allowed,dest.id])})
 dest.elements.push(...src.elements)
 siblings(src).splice(siblings(src).indexOf(src),1)
 removed.add(src.id);mark(dest)
 continue
 }
 if(k==='addTopic'){
 const p=find(op.pageId),topic=op.topic
 check(p?.boxes&&!locked(p)&&p.id===t.destination,'UNAUTHORIZED_SCOPE','Use the authorized destination page.')
 exactFields(topic,['id','title','elements'],'topic')
 check(topic.elements?.length&&typeof topic.id==='string'&&!originalIds.has(topic.id),'INVALID_ID','Supply a new topic ID and editable elements.')
 topic.elements.forEach(d=>validateNew(d,academic))
 applyRevisionMutations(project,[op],geometry)
 const b=find(topic.id)
 if(t.parentId){
 const owner=take(t.parentId)
 check(owner.elements&&parent(owner)===p,'MISSING_TARGET','Invalid parent topic.')
 if(!owner.groupId){
 const g={id:geometry.uid(),title:owner.title,order:(project.groups||[]).length+1}
 ;(project.groups??=[]).push(g);owner.groupId=g.id;owner.foundation=true
 }
 b.groupId=owner.groupId
 }
 newBoxes.add(b.id);include(b);mark(b)
 if(academic)for(const d of topic.elements)pendingLinks.push([find(d.id),logicalFields(d,'element')])
 for(const obj of [b,...b.elements])addedIds.add(obj.id)
 continue
 }
 const o=take(op.elementId??op.targetId??op.topicId)
 if(t.task==='new')check(addedIds.has(o.id),'UNAUTHORIZED_SCOPE','Only the newly added box may be styled.')
 if(op.elementId!==undefined)check(o.data,'INVALID_SELECTION','Expected an element ID.')
 if(op.topicId!==undefined&&k!=='moveElement')check(o.elements,'INVALID_SELECTION','Expected a topic ID.')
 if(k==='replaceContents'){
 check(o.elements&&Array.isArray(op.elements)&&op.elements.length,'INVALID_SCHEMA','Supply replacement elements for a box.')
 movable(o);op.elements.forEach(d=>validateNew(d,academic))
 const old=new Map(o.elements.map(e=>[e.id,e]))
 const nextIds=new Set(op.elements.map(d=>d.id))
 retireReferences(project,[...old.keys()].filter(id=>!nextIds.has(id)),{allowed})
 o.elements=[]
 for(const d of op.elements){
 const existing=old.get(d.id)
 if(existing){
 check(existing.data.type===d.type,'INVALID_SCHEMA','Use a new ID for a different element type.')
 const replacement=imported(d)
 if(!t.format)for(const k of presentationFields){
  if(Object.hasOwn(existing.data,k))replacement[k]=existing.data[k]
  else if(k==='labelPoints')delete replacement[k]
 }
 nativeData(replacement)
 existing.data=replacement;o.elements.push(existing);old.delete(d.id)
 }else{
 check(!originalIds.has(d.id),'INVALID_ID','Reused element ID.')
 applyRevisionMutations(project,[{operation:'addElement',topicId:o.id,element:d}],geometry)
 if(academic)pendingLinks.push([find(d.id),logicalFields(d,'element')])
 }
 allowed.add(d.id)
 }
 for(const id of old.keys())removed.add(id)
 mark(o);continue
 }
 if(k==='tableWidths'){
 check(o.data?.type==='table','INVALID_SELECTION','Widths require a table.')
 o.data.widths=op.widths;nativeData(o.data);mark(o);continue
 }
 if(k==='addElement'){
 validateNew(op.element,academic)
 check(!originalIds.has(op.element.id),'INVALID_ID','Reused element ID.')
 allowed.add(op.element.id)
 }
 if(k==='moveElement'){const dest=take(op.topicId);check(dest.elements&&!pinned(o),'LOCKED_TARGET','Invalid or locked element move.');mark(parent(o));mark(dest)}
 if(k==='moveTopic'){
 const p=find(op.pageId)
 check(p?.boxes&&!locked(p)&&(t.task==='move'?t.destination===p.id:allowed.has(p.id)),'UNAUTHORIZED_SCOPE','Use an authorized page.')
 movable(o);newBoxes.add(o.id)
 }
 if(k.startsWith('remove')){
 if(o.elements)movable(o)
 else {check(!pinned(o),'PROTECTED_CONTENT','Cannot remove a protected element.',{targetIds:[o.id],constraint:'pinned-content'});mark(parent(o))}
 removed.add(o.id)
 }else mark(o)
 if(k==='updateFormatting'){
 check(!Object.hasOwn(op.changes,'minimum'),'PROTECTED_CONTENT','Use document settings to change the minimum font size.')
 if(op.changes.align!==undefined)check(styleOptions.align.includes(op.changes.align),'INVALID_INPUT','Invalid alignment.')
 if(op.changes.borderStyle!==undefined)check(styleOptions.borderStyle.includes(op.changes.borderStyle),'INVALID_INPUT','Invalid border style.')
 }
 if(k==='updateLayout'){
 check(!o.manual,'PROTECTED_CONTENT','Manual geometry is protected.',{targetIds:[o.id],constraint:'manual-position'})
 if(o.data)check(Object.keys(op.changes).every(k=>['x','y','w','h'].includes(k)),'INVALID_OPERATION','Element layout requires geometry only.')
 if(Object.keys(op.changes).some(f=>['x','y','w','h'].includes(f)))explicit.add(o.id)
 }
 if(k==='updateElement'&&!t.format){
 check(!Object.keys(op.changes).some(k=>presentationFields.includes(k)),'UNAUTHORIZED_SCOPE','Enable formatting to change presentation.')
 }
 applyRevisionMutations(project,[op],geometry,{allowed})
 if(k==='addElement'&&academic)pendingLinks.push([find(op.element.id),logicalFields(op.element,'element')])
 if(k==='updateElement')nativeData(o.data)
 }
 for(const [o,fields] of pendingLinks){
  check(o&&!(fields.helperRefs||[]).some(r=>r.unresolved),'INVALID_SCHEMA','New helper references must resolve.')
  Object.assign(o,fields)
 }
 validateHierarchy(project)
 normalizeProjectDraft(project)
 return {touched,newBoxes,explicit,removed}
}

