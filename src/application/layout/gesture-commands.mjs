import {find,parent,locked,safe,siblings} from '../../domain/document/queries.mjs'
import {relocateRecord} from '../../domain/document/editing.mjs'
import {failure} from '../../domain/shared/diagnostics.mjs'

// The ticket stays in the application. Presentation receives the detached
// preview and passes pointer facts in document coordinates, never a commit.
export function createGestureCommands({session,geometry,manual}){
 const tickets=new WeakMap()
 function begin(ids,{handle=false,edge,natural,column=false}={}){
  const {token,draft}=session.begin('gesture')
  const items=ids.map(id=>find(draft,id)).filter(i=>i&&!i.boxes&&!locked(draft,i)&&(handle||!i.positionLock)).map(i=>[i,structuredClone(i)])
  if(!items.length){session.cancel(token);return null}
  const state={draft,items,handle,edge,natural,column}
  tickets.set(state,token);return state
 }
 const current=state=>session.isCurrent(tickets.get(state))
 function cancel(state){const token=tickets.get(state);tickets.delete(state);return session.cancel(token)}
 function requireCurrent(state){if(!current(state)){cancel(state);throw failure('STALE_REQUEST','layout.gesture','Document changed. Start the gesture again.')}}
 function column(state,px,index,delta,zoom){
  requireCurrent(state);const [target]=state.items[0]
  target.data.widths=manual.columnWidths(px,index,delta,zoom);state.moved=true
  return target.data.widths
 }
 function moveTopic(state,pageId,location,options){
  requireCurrent(state);const project=state.draft,[,old]=state.items[0],page=find(project,pageId)
  const limit=page?.boxes&&!locked(project,page)?safe(project,page):null
  state.target=limit&&old.w<=limit.w+.01&&old.h<=limit.h+.01?page:null
  state.location={...old,...location};state.moved=true
  return manual.planMove(state,options)
 }
 function resizeTopic(state,dx,dy){requireCurrent(state);state.moved=true;return manual.resizeWithPush(state,dx,dy)}
 function moveItems(state,dx,dy,options){requireCurrent(state);state.moved=true;return manual.moveItems(state,dx,dy,options)}
 function finish(state,{transfer,topic=false}={}){
  if(!state.moved){cancel(state);return null}
  try{
   requireCurrent(state)
   const project=state.draft,[o]=state.items[0];let reveal=null
   if(topic){
    if(!state.target||state.validMove?.page!==state.target)throw failure('LAYOUT_CONSTRAINT','layout.gesture','Drop inside a page with room for the topic.')
    if(parent(project,o)!==state.target){relocateRecord(project,o.id,state.target.id);reveal=o}
    o.x=state.validMove.dest.x;o.y=state.validMove.dest.y;manual.applyPush(state.validMove.plan)
   }
   if(state.validSize)manual.applyPush(state.validSize.plan)
   if(state.groupMove)manual.applyPush(state.groupMove.plan)
   if(state.column)manual.remeasure(o,project)
   else if(!topic&&!state.handle&&state.items.length===1&&transfer){
    const dest=find(project,transfer.id)
    if(dest&&!locked(project,dest)){
     if(!o.data&&transfer.sectionId){const other=find(project,transfer.sectionId);if(other&&other.section!==o.section)o.section=other.section||''}
     if(parent(project,o)!==dest){relocateRecord(project,o.id,dest.id);Object.assign(o,{x:transfer.x,y:transfer.y});geometry.clamp(o,project);reveal=o}
    }
   }
   if(!state.column&&state.items.some(([item])=>!item.overlap&&siblings(project,item).some(t=>t!==item&&!t.overlap&&geometry.hit(item,t)&&!state.items.some(([v])=>v===t))))throw failure('LAYOUT_CONSTRAINT','layout.gesture','Overlap prevented. Enable Allow overlap to place here.')
   const commit=session.commit(tickets.get(state),project);tickets.delete(state)
   return {commit,reveal}
  }catch(error){cancel(state);throw error}
 }
 function nudge(ids,key,delta){
  const {token,draft}=session.begin()
  try{
   const items=ids.map(id=>find(draft,id)).filter(o=>o&&!o.boxes&&!locked(draft,o)&&!o.positionLock),initial=items.map(({x,y})=>({x,y}))
   for(const o of items){o[key]+=delta;geometry.clamp(o,draft)}
   if(items[0]?.elements){
    const plan=manual.pushPlan(parent(draft,items[0]),items,draft)
    if(plan)manual.applyPush(plan);else items.forEach((o,i)=>Object.assign(o,initial[i]))
   }
   return {commit:session.commit(token,draft)}
  }catch(error){session.cancel(token);throw error}
 }
 return Object.freeze({begin,current,cancel,column,moveTopic,resizeTopic,moveItems,finish,nudge})
}
