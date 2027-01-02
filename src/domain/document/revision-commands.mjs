import {isValidId} from './identity.mjs'
import {dataFields,validateData,imported,contentFieldNames} from './content.mjs'
import {box,element,baseStyle} from './defaults.mjs'
import {objects,find as findIn,locked as isLocked,parent as parentOf,safe as safeArea,style as resolvedStyle,siblings as siblingsOf} from './queries.mjs'
import {normalizeProjectDraft} from './validation.mjs'
import {revisionOperations as opFields} from './editable-codec.mjs'
import {place} from '../layout/policy.mjs'
import {guard} from '../shared/diagnostics.mjs'
import {retireReferences,subtreeObjectIds} from './hierarchy.mjs'
const check=guard('revision.apply')

// Apply only to a caller-owned draft. Geometry-dependent facts come from the
// supplied measurement/placement port; the command owns all mutation rules.
export function applyRevisionMutations(project,ops,{uid,room,measure,pageObstacles,clamp},{allowed}={}){
 const find=id=>findIn(project,id),locked=o=>isLocked(project,o),parent=o=>parentOf(project,o),safe=p=>safeArea(project,p),style=o=>resolvedStyle(project,o),siblings=o=>siblingsOf(project,o)
 const base=baseStyle()
 const touched=new Set(),affected=new Set(),reserved=new Set([...objects(project),...(project.groups||[])].map(o=>o.id)),warnings=[]
 const take=(id,kind)=>{
 const item=find(id)
 check(item&&(!kind||item[kind]),'MISSING_TARGET','Missing or incompatible target '+id,{targetIds:[id]})
 check(!locked(item),'LOCKED_TARGET','Locked target '+id,{targetIds:[id],constraint:'effective-lock'})
 return item
 }
 function newId(id){check(typeof id==='string'&&isValidId(id)&&!reserved.has(id),'INVALID_ID','Invalid or duplicate ID '+id,{targetIds:[id],constraint:'unique-id'});reserved.add(id);return id}
 function mark(b){touched.add(b.id);affected.add(parent(b).id)}
 function insertAt(list,o,i=list.length){check(Number.isInteger(i)&&i>=0&&i<=list.length,'INVALID_INPUT','Invalid insertion index');list.splice(i,0,o)}
 function add(b,d,index){
 const data=dataFields(d);validateData(data)
 const id=newId(d.id),e={...element(uid,d.type),id,data:imported({...data,id})}
 e.w=room(b,project).w;e.y=Math.max(0,...b.elements.map(t=>t.y+t.h+style(b).spacing))
 insertAt(b.elements,e,index);e.h=measure(e,style(e),project).h;mark(b)
 }
 for(const op of ops){
 const {operation:k,topicId,elementId,pageId,changes:c}=op
 check(Object.hasOwn(opFields,k),'INVALID_OPERATION','Unknown operation '+k)
 if(k.startsWith('update'))check(c&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).length,'INVALID_INPUT','Missing changes')
 switch(k){
 case 'addTopic':{
 const t=op.topic,p=take(pageId??project.pages[0].id,'boxes')
 check(typeof t.title==='string'&&t.title.trim()&&Array.isArray(t.elements),'INVALID_SCHEMA','Invalid topic')
 const b={...box(uid),id:newId(t.id),title:t.title,section:t.section||''}
 const area=safe(p);b.w=Math.min(b.w,area.w)
 Object.assign(b,place(b,area,pageObstacles(p,p.boxes,project),0)||{x:area.x,y:area.y})
 insertAt(p.boxes,b,op.index);mark(b)
 for(const d of t.elements)add(b,d)
 break}
 case 'addElement':add(take(topicId,'elements'),op.element,op.index);break
 case 'updateElement':{
 const e=take(elementId,'data')
 check(Object.keys(c).every(f=>f==='name'||contentFieldNames(e.data.type).includes(f)),'INVALID_INPUT','Unsupported element field')
 e.data={...e.data,...c};validateData(e.data);mark(parent(e));break}
 case 'updateTopic':{
 const b=take(topicId,'elements')
 check(Object.keys(c).every(f=>['title','section'].includes(f)&&typeof c[f]==='string')&&c.title?.trim()!=='','INVALID_INPUT','Invalid title or section')
 Object.assign(b,c);mark(b);break}
 case 'moveTopic':case 'moveElement':case 'removeTopic':case 'removeElement':{
 const topic=k.endsWith('Topic'),o=topic?take(topicId,'elements'):take(elementId,'data'),from=parent(o)
 check(!o.elements?.some(e=>e.locked),'LOCKED_TARGET','Topic contains locked elements',{targetIds:[o.id],constraint:'child-lock'})
 if(topic)affected.add(from.id);else mark(from)
 const dest=k.startsWith('move')?(topic?take(pageId,'boxes'):take(topicId,'elements')):null
 if(!dest)warnings.push(...retireReferences(project,subtreeObjectIds(o),{allowed}))
 siblings(o).splice(siblings(o).indexOf(o),1)
 if(dest){
 insertAt(topic?dest.boxes:dest.elements,o,op.index)
 if(topic&&op.section!==undefined)o.section=op.section
 mark(topic?o:dest);clamp(o,project)
 }
 break}
 case 'updateFormatting':case 'updateLayout':{
 const o=take(op.targetId)
 check(!o.elements?.some(e=>e.locked)&&!o.boxes?.some(b=>b.locked||b.elements.some(e=>e.locked)),'LOCKED_TARGET','Target contains locked content',{targetIds:[o.id],constraint:'child-lock'})
 if(k==='updateFormatting'){
 check(Object.keys(c).every(f=>Object.hasOwn(base,f)&&typeof c[f]===typeof base[f]&&(typeof c[f]!=='number'||c[f]>=0&&(!['scale','body','formula','line','heading'].includes(f)||c[f]>0))),'INVALID_INPUT','Invalid formatting')
 o.style={...o.style,...c}
 }else for(const [f,v] of Object.entries(c)){
 check(Number.isFinite(v),'INVALID_GEOMETRY','Expected numeric layout value')
 if(!o.boxes&&['x','y','w','h'].includes(f)){check(!(['x','y'].includes(f)?o.positionLock:o.sizeLock),'LOCKED_TARGET','Locked geometry',{targetIds:[o.id],constraint:'geometry-lock'});o[f]=v}
 else{check(!o.data&&['columns','inside','columnGap'].includes(f),'INVALID_OPERATION','Unsupported layout field');o.layout={...o.layout,[f]:v}}
 }
 if(o.boxes){affected.add(o.id);o.boxes.forEach(mark)}else mark(o.data?parent(o):o)
 break}
 }
 }
 normalizeProjectDraft(project)
 return {touched,affected,...(warnings.length?{warnings}:{})}
}
