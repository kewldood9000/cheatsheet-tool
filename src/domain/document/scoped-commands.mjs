import {check} from './identity.mjs'
import {imported} from './content.mjs'
import {styleOptions} from './defaults.mjs'
import {objects,find as findIn,locked as isLocked,parent as parentOf,siblings as siblingsOf} from './queries.mjs'
import {normalizeProjectDraft} from './validation.mjs'
import {scopedFields,permittedAI,exactFields,nativeData,validateNew} from './scoped-policy.mjs'
import {applyRevisionMutations} from './revision-commands.mjs'
import {anchored,pinned} from '../layout/policy.mjs'

// The issued ticket, rather than response-provided claims, authorizes each
// operation against the candidate's explicit current structure.
export function applyScopedMutations(project,file,t,geometry){
 const find=id=>findIn(project,id),locked=o=>isLocked(project,o),parent=o=>parentOf(project,o),siblings=o=>siblingsOf(project,o)
 exactFields(file,['fileType','schemaVersion','documentId','baseRevision','targetIds','requestId','operations','notes?'],'response')
 if(file.notes!==undefined)check(typeof file.notes==='string','Notes must be plain text.')
 check(Array.isArray(file.operations)&&file.operations.length,'Provide at least one operation.')
 const allowed=new Set(),touched=new Set(),newBoxes=new Set(),explicit=new Set(),removed=new Set()
 function include(o){
 check(o,'Target is missing. Reopen the generator.')
 allowed.add(o.id)
 for(const child of o.boxes||o.elements||[])include(child)
 }
 if(t.kind==='document')project.pages.forEach(include)
 else t.targetIds.forEach(id=>include(find(id)))
 const originalIds=new Set([...objects(project),...project.groups||[]].map(x=>x.id))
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
 applyRevisionMutations(project,[op],geometry)
 const b=find(topic.id)
 if(t.parentId){
 const owner=take(t.parentId)
 check(owner.elements&&parent(owner)===p,'Invalid parent topic.')
 if(!owner.groupId){
 const g={id:geometry.uid(),title:owner.title,order:(project.groups||[]).length+1}
 ;(project.groups??=[]).push(g);owner.groupId=g.id;owner.foundation=true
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
 applyRevisionMutations(project,[{operation:'addElement',topicId:o.id,element:d}],geometry)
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
 if(op.changes.align!==undefined)check(styleOptions.align.includes(op.changes.align),'Invalid alignment.')
 if(op.changes.borderStyle!==undefined)check(styleOptions.borderStyle.includes(op.changes.borderStyle),'Invalid border style.')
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
 applyRevisionMutations(project,[op],geometry)
 if(k==='updateElement')nativeData(o.data)
 }
 normalizeProjectDraft(project)
 return {touched,newBoxes,explicit,removed}
}

