import {editMatrix} from '../../domain/document/matrix.mjs'
import {applyFrameField,applyFrameCommand} from '../../domain/document/formatting.mjs'
import {boxes,find,parent,style,locked,safe} from '../../domain/document/queries.mjs'
import {box} from '../../domain/document/defaults.mjs'
import {insertRecord,copiedRecord,relocateRecord,editField,setImageContent,pageSetupProblem,configurePageSetup} from '../../domain/document/editing.mjs'
import {failure,diagnostic,describeFailure} from '../../domain/shared/diagnostics.mjs'
import {hierarchyIndex} from '../../domain/document/hierarchy.mjs'

// Discrete manual edits and transient live-field tickets use the single
// application session. Measurement and decode are explicit browser ports.
export function createEditCommands({session,uid,geometry,decodeImage}){
 let live=null
 function transaction(operation){
  const {draft,token}=session.begin()
  try{const result=operation(draft);return {result,commit:session.commit(token,draft)}}
  catch(error){session.cancel(token);throw error}
 }
 function resize(object,before,project){
  if(object.elements&&(object.w!==before.w||object.h!==before.h))geometry.constrainTopic(object,before,object.w,object.h,project)
  else geometry.clamp(object,project)
 }
 function insert(project,object,activeId){
  const {list,topic}=insertRecord(project,object,activeId)
  if(!object.boxes){
   const area=geometry.area(object,project);object.w=Math.min(object.w,area.w)
   if(object.data){object.w=area.w;object.h=geometry.measure(object,style(project,object),project).h}
   const spot=geometry.place(object,area,list.slice(0,-1),4)
   if(spot)Object.assign(object,spot)
   else{object.x=area.x;object.y=area.y;geometry.clamp(object,project);if(object.data)geometry.fitTopic(topic,project)}
  }
  return object.id
 }
 function add(object,activeId){return transaction(project=>[insert(project,structuredClone(object),activeId)])}
 function addBranchTopic(branchId,pageId,title){
  return transaction(project=>{
   const index=hierarchyIndex(project),r=index.records.get(branchId)
   if(r?.kind!=='group'||index.effectiveLock(branchId))throw failure('LOCKED_TARGET','document.edit-command','Choose an unlocked branch.')
   return [insert(project,{...box(uid),title,groupId:branchId},pageId)]
  })
 }
 function transformBranch(id,change){return transaction(project=>geometry.transformBranch(project,id,change))}
 function paste(records,activeId){
  return transaction(project=>{
   const ids=[]
   for(const record of records){activeId=insert(project,copiedRecord(record,uid),activeId);ids.push(activeId)}
   return ids
  })
 }
 function move(id,destinationId){
  return transaction(project=>{
   const {object,destination,list}=relocateRecord(project,id,destinationId)
   geometry.clamp(object,project)
   if(destination.boxes){const spot=geometry.place(object,safe(project,destination),list.slice(0,-1),style(project,destination).gap);if(spot)Object.assign(object,spot)}
  })
 }
 function createGroupFoundation(config,activeId){
  return transaction(project=>{
   const item={id:uid(),title:config.title,reference:config.reference,order:config.order,layout:{inside:config.inside},divider:structuredClone(config.divider)}
   ;(project.groups??=[]).push(item)
   return [insert(project,{...box(uid),title:item.title,groupId:item.id,foundation:true},activeId)]
  })
 }
 function addSubBox(activeId){
  return transaction(project=>{
   const selected=find(project,activeId),topic=selected?.data?parent(project,selected):selected?.elements?selected:null
   if(!topic?.groupId)throw failure('INVALID_SELECTION','document.edit-command','Select a topic in a group first.')
   return [insert(project,{...box(uid),groupId:topic.groupId,title:'New sub-box'},activeId)]
  })
 }
 function pageSetup(input,numberDefaults){
  return transaction(project=>{
   configurePageSetup(project,input,uid,numberDefaults)
   boxes(project).filter(b=>!locked(project,b)).forEach(b=>geometry.clamp(b,project))
  })
 }
 function cancelLive(){if(!live)return false;session.cancel(live.token);live=null;return true}
 function beginLive(id){
  if(live&&live.id!==id)throw failure('EDIT_IN_PROGRESS','document.edit-command','Finish the previous field edit first.')
  if(!live)live={...session.begin('live-edit'),id}
  if(!session.isCurrent(live.token)){cancelLive();throw failure('STALE_REQUEST','document.edit-command','The document changed. Start the edit again.')}
  return live.draft
 }
 function isLive(project){return !!live&&live.draft===project&&session.isCurrent(live.token)}
 function updateLiveField(id,key,value,measureOnly=false){
  const project=beginLive(id),result=editField(project,id,key,value),object=result.object
  if(result.kind==='content'){
   if(measureOnly){if(!object.sizeLock)object.h=geometry.measure(object,style(project,object),project).h}
   else geometry.remeasure(object,project)
  }else if(result.kind==='geometry')resize(object,result.before,project)
  return {project,object,kind:result.kind}
 }
 function matrixTarget(project,id,command){
  const object=find(project,id)
  if(!object?.data||locked(project,object))throw failure('LOCKED_TARGET','document.edit-command','Select an unlocked element first.')
  object.data=editMatrix(object.data,command)
  if(command.type==='width'){if(!object.sizeLock)object.h=geometry.measure(object,style(project,object),project).h}
  else geometry.remeasure(object,project)
  return object
 }
 function updateMatrix(id,command){return transaction(project=>{matrixTarget(project,id,command)})}
 function updateLiveMatrix(id,command){
  const project=beginLive(id),object=matrixTarget(project,id,command)
  return {project,object}
 }
 function updateLiveFrame(id,key,value){
  const project=beginLive(id),object=find(project,id)
  if(!object?.data||locked(project,object))throw failure('LOCKED_TARGET','document.edit-command','Select an unlocked element first.')
  applyFrameField(object,key,value);geometry.remeasure(object,project)
  return {project,object}
 }
 function frame(id,command){
  return transaction(project=>{const object=applyFrameCommand(project,id,command);if(!object.sizeLock)object.h=geometry.measure(object,style(project,object),project).h})
 }
 function finishLive(){
  if(!live)return null
  const {token,draft}=live;live=null
  try{return session.commit(token,draft)}catch(error){session.cancel(token);throw error}
 }
 async function replaceImage(id,file){
  const {token,draft}=session.begin('image-upload'),target=find(draft,id)
  if(!target||locked(draft,target)){session.cancel(token);return {kind:'ignored',diagnostic:diagnostic(target?'LOCKED_TARGET':'MISSING_TARGET','image.replace',{targetIds:[id]})}}
  let image
  try{image=await decodeImage(file)}catch{session.cancel(token);return {kind:'failed',message:'Cannot decode image',diagnostic:diagnostic('IMAGE_FAILURE','image.decode',{targetIds:[id]})}}
  if(!session.isCurrent(token)){session.cancel(token);return {kind:'stale',message:'Document changed. Choose the image again.',diagnostic:diagnostic('STALE_REQUEST','image.replace',{targetIds:[id]})}}
  try{
   setImageContent(target,image);target.h=geometry.measure(target,style(draft,target),draft).h
   return {kind:'committed',commit:session.commit(token,draft)}
  }catch(error){session.cancel(token);return {kind:'failed',message:error.message,diagnostic:describeFailure(error,'image.replace')}}
 }
 return Object.freeze({add,addBranchTopic,transformBranch,paste,move,resize,createGroupFoundation,addSubBox,pageSetup,pageSetupProblem,beginLive,isLive,updateLiveField,updateMatrix,updateLiveMatrix,updateLiveFrame,frame,finishLive,cancelLive,replaceImage,
  get hasLive(){return live!==null},get liveId(){return live?.id}})
}
