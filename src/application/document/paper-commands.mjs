import {configureNumbering,editDrawing,beginDrawing,updateDrawing,validateInkOptions,validateNumbering} from '../../domain/document/drawing.mjs'
import {failure} from '../../domain/shared/diagnostics.mjs'

export function createPaperCommands({session,uid}){
 let active=null
 function change(operation){
  const {token,draft}=session.begin()
  try{operation(draft);return {commit:session.commit(token,draft)}}catch(error){session.cancel(token);throw error}
 }
 function cancel(){if(!active)return false;const result=session.cancel(active.token);active=null;return result}
 function begin(pageId,point,input){
  cancel()
  const {token,draft}=session.begin('drawing')
  try{const state=beginDrawing(draft,pageId,point,input,uid);active={token,state};return state.drawing}
  catch(error){session.cancel(token);throw error}
 }
 function current(){return !!active&&session.isCurrent(active.token)}
 function update(point,options){
  if(!current()){cancel();throw failure('STALE_REQUEST','drawing.command','Document changed. Start the drawing again.')}
  return updateDrawing(active.state,point,options)
 }
 function finish(){
  if(!active)return null
  const {token,state}=active;active=null
  try{return session.commit(token,state.project)}catch(error){session.cancel(token);throw error}
 }
 return Object.freeze({numbering:options=>change(project=>configureNumbering(project,options)),edit:(pageId,id,action,options)=>change(project=>editDrawing(project,pageId,id,action,options,uid)),validateInkOptions,validateNumbering,begin,current,update,finish,cancel})
}
