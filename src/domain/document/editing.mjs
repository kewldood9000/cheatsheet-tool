import {find,parent,locked,siblings,excess} from './queries.mjs'
import {page} from './defaults.mjs'
import {validateData} from './content.mjs'
import {guard,diagnostic} from '../shared/diagnostics.mjs'
import {appendTopicOrder,logicalGroupLocked,remapHelperRefs} from './hierarchy.mjs'
const check=guard('document.edit')

// The insertion destination follows the same explicit selection rules as the
// workspace, including insertion before overflow placeholders.
export function insertionTarget(project,activeId,object){
 const selected=find(project,activeId),topic=selected?.data?parent(project,selected):selected?.elements?selected:null
 const page=parent(project,topic)||(selected?.boxes?selected:project.pages[0])
 const list=object.boxes?project.pages:object.elements?page.boxes:topic?.elements
 check(list&&!locked(project,object.data?topic:page),'LOCKED_TARGET','Select an unlocked topic first')
 return {list,topic,page}
}
export function insertRecord(project,object,activeId){
 const destination=insertionTarget(project,activeId,object)
 const topics=object.boxes|| (object.elements?[object]:[])
 check(topics.every(b=>!logicalGroupLocked(project,b.groupId)),'LOCKED_TARGET','Logical branch is locked',{constraint:'logical-lock'})
 if(topics.length)appendTopicOrder(project,topics)
 if(object.boxes&&project.targetPages)destination.list.splice(project.targetPages++,0,object)
 else destination.list.push(object)
 return destination
}
export function copiedRecord(record,uid){
 const object=structuredClone(record)
 const ids=new Map(),records=[]
 function renew(o){const old=o.id;o.id=uid();ids.set(old,o.id);records.push(o);(o.boxes||o.elements||[]).forEach(renew)}
 if(object.elements)object.foundation=false
 renew(object)
 // Exact copies retain the same method associations (not new method IDs).
 // Remap links within the copy; links to external helpers stay external.
 for(const o of records)remapHelperRefs(o,ids)
 return object
}

export function relocateRecord(project,id,destinationId){
 const object=find(project,id),destination=find(project,destinationId)
 check(object&&destination,'MISSING_TARGET','Unknown document object')
 check(!locked(project,destination),'LOCKED_TARGET','Destination locked')
 const topic=object.elements?object:parent(project,object)
 check(!logicalGroupLocked(project,topic?.groupId),'LOCKED_TARGET','Logical branch is locked',{constraint:'logical-lock'})
 const list=destination.boxes||destination.elements
 check(Array.isArray(list)&&(object.elements?!!destination.boxes:object.data&&!!destination.elements),'INVALID_SELECTION','Invalid destination')
 const old=siblings(project,object);old.splice(old.indexOf(object),1);list.push(object)
 return {object,destination,list}
}

// Values have already been read from the input. Parse the native content field
// representation and validate it before changing the caller's detached draft.
export function editField(project,id,key,value){
 if(key==='project'){project.title=value;return {kind:'project'}}
 const object=find(project,id);check(object,'MISSING_TARGET','Unknown document object')
 check(!['groupId','parentId','logicalOrder','methodIds','helperRefs','presentation','order'].includes(key.replace(/^data\./,'')),'INVALID_OPERATION','Use the dedicated logical or academic edit command',{constraint:'logical-edit'})
 const topic=object.elements?object:object.data?parent(project,object):null
 check(!logicalGroupLocked(project,topic?.groupId),'LOCKED_TARGET','Logical branch is locked',{constraint:'logical-lock'})
 if(key.startsWith('data.')){
  const name=key.slice(5)
  if(Array.isArray(object.data[name]))value=['rows','points','widths'].includes(name)?JSON.parse(value):value?value.split('\n'):[]
  const data={...object.data,[name]:value};validateData(data);object.data=data
  return {kind:'content',object}
 }
 if(key.startsWith('style.')){
  check(typeof value!=='string'||/^[#\w ,.-]+$/.test(value),'INVALID_INPUT','Invalid style')
  object.style[key.slice(6)]=value;return {kind:'style',object}
 }
 const before=structuredClone(object);object[key]=value
 return {kind:['x','y','w','h'].includes(key)?'geometry':'property',object,before}
}

export function setImageContent(object,{src,width,height}){
 check(['image','diagram'].includes(object?.data?.type),'INVALID_SELECTION','Select an image first')
 check(Number.isFinite(width)&&Number.isFinite(height)&&width>0&&height>0,'INVALID_GEOMETRY','Invalid image dimensions')
 object.data.src=src;object.originalSize=[width,height];object.data.ratio=width/height;object.imageMode='Contain'
}

export function pageSetupProblem({width,height,margins,count}){
 return ![width,height].every(Number.isFinite)||!Number.isInteger(count)||count<1||count>100||margins.length!==4||margins.some(n=>!Number.isFinite(n)||n<0)||margins[0]+margins[2]>=height-.5||margins[1]+margins[3]>=width-.5?diagnostic('PAGE_SETUP_LIMITS','document.page-setup',{constraint:'paper-and-page-count'}):null
}
export function configurePageSetup(project,input,uid,numberDefaults){
 const problem=pageSetupProblem(input);check(!problem,'PAGE_SETUP_LIMITS',problem?.message,{constraint:'paper-and-page-count'})
 const {width,height,margins,count,enabled,corner}=input
 Object.assign(project,{width,height,margins:structuredClone(margins),even:null,duplex:false,targetPages:count,numbers:{...numberDefaults,...project.numbers,enabled,corner}})
 while(project.pages.length<count)project.pages.push(page(uid))
 while(project.pages.length>count&&!project.pages.at(-1).boxes.length&&!project.pages.at(-1).ink?.length)project.pages.pop()
 if(!excess(project))delete project.targetPages
}
