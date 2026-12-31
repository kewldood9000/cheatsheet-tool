import {find,safe} from './queries.mjs'

import {guard,failure} from '../shared/diagnostics.mjs'
const check=guard('drawing.edit')

export const numberingDefaults=Object.freeze({enabled:true,corner:'Bottom right',format:'1/4',size:6,font:'Regular',color:'#222222',offset:3,start:1,skip:false,alternate:false,omit:true,reserved:false})
export const inkDefaults=Object.freeze({kind:'Line',weight:3,line:'Solid',color:'#111111',fill:false,behind:false,locked:false,label:'Section'})

export function validateInkOptions(options){check(Number.isFinite(options.weight)&&options.weight>=.5&&options.weight<=80,'INVALID_INPUT','Choose 0.5-80 px')}
export function validateNumbering(options){
 check(Number.isFinite(options.size)&&options.size>=1&&Number.isFinite(options.offset)&&options.offset>=0&&Number.isInteger(options.start),'INVALID_INPUT','Check size, offset and starting number.')
}
export function configureNumbering(project,options){
 validateNumbering(options)
 project.numbers=structuredClone(options)
}
function drawings(project,pageId){
 const page=find(project,pageId);check(page?.boxes,'MISSING_TARGET','Page no longer exists.')
 return page
}
export function editDrawing(project,pageId,id,action,options,uid){
 const p=drawings(project,pageId),list=p.ink||[],index=list.findIndex(t=>t.id===id)
 check(index>=0,'MISSING_TARGET','Drawing no longer exists.')
 const target=list[index]
 if(action==='edit'){validateInkOptions(options);Object.assign(target,structuredClone(options))}
 else if(action==='delete')list.splice(index,1)
 else if(action==='duplicate')list.push({...structuredClone(target),id:uid(),points:target.points.map(([x,y])=>[x+6,y+6])})
 else throw failure('INVALID_OPERATION','drawing.edit','Unknown drawing action.')
}
function bounded(project,p,[x,y]){
 const s=safe(project,p)
 return [Math.max(s.x,Math.min(s.x+s.w,x)),Math.max(s.y,Math.min(s.y+s.h,y))]
}
export function beginDrawing(project,pageId,point,{id,options},uid){
 const p=drawings(project,pageId),first=bounded(project,p,point)
 let a
 if(options){validateInkOptions(options);a={...structuredClone(options),id:uid(),points:[first,first]};(p.ink??=[]).push(a)}
 else{a=p.ink?.find(t=>t.id===id);check(a,'MISSING_TARGET','Drawing no longer exists.');check(!a.locked,'LOCKED_TARGET','Drawing is locked.')}
 const before=a.points,edge=before.findIndex(([x,y],i)=>(!i||i===before.length-1)&&Math.hypot(first[0]-x,first[1]-y)<7)
 return {project,page:p,drawing:a,first,before,edge,existing:!options}
}
export function updateDrawing(state,point,{snap=false,alt=false,shift=false}={}){
 const {project,page:p,drawing:a,first,before,edge,existing}=state,q=bounded(project,p,point)
 if(snap&&!alt)for(const b of p.boxes)for(const [i,k,w] of [[0,'x','w'],[1,'y','h']])for(const v of [b[k],b[k]+b[w]])if(Math.abs(v-q[i])<4)q[i]=v
 if(existing)a.points=before.map(([x,y],i)=>edge<0||a.kind==='Label'?[x+q[0]-first[0],y+q[1]-first[1]]:i===edge?q:[x,y])
 else if(a.kind==='Pen')a.points.push(q)
 else{
  if(shift){const axis=Math.abs(q[0]-first[0])>Math.abs(q[1]-first[1])?1:0;q[axis]=first[axis]}
  if(a.kind==='Horizontal')q[1]=first[1]
  if(a.kind==='Vertical')q[0]=first[0]
  a.points=[first,q]
 }
 return a
}
