import {boxes,find,locked} from './queries.mjs'
import {guard,failure} from '../shared/diagnostics.mjs'
const check=guard('format.edit')

export const frameDefaults=Object.freeze({side:'all',weight:1,line:'solid',color:'#111111',pad:2})

export function checkStyleValue(key,value){
 check(typeof value!=='string'||/^[#\w ,.-]+$/.test(value),'INVALID_INPUT','Invalid style')
 if(typeof value==='number')check(Number.isFinite(value)&&value>=0&&(!['scale','line','body','heading','formula'].includes(key)||value>0),'INVALID_INPUT','Check size and spacing.')
}

export function selectionForFormatting(project,ids){
 const objects=ids.map(id=>find(project,id)).filter(t=>t&&!locked(project,t))
 check(objects.length,'LOCKED_TARGET','Selection is locked.')
 return objects
}

// Discrete, authored fields only. Geometry measurement and review live in the
// application, not in the inspector's controls or in this field policy.
export function applyInspectorFields(target,pending){
 for(const [key,value] of pending){
  if(key==='clear'){target.style={};delete target.layout}
  if(key.startsWith('style.')){
   const name=key.slice(6)
   checkStyleValue(name,value);target.style[name]=value
  }
  if(['manual','positionLock','sizeLock','vertical','role','x','y','w','h','resize','overlap','aspectLocked'].includes(key))target[key]=value
  if(key==='inside')target.layout={...target.layout,inside:Number(value)||0}
  if(key==='pageLayout')target.layout={...target.layout,...value}
  if(key.startsWith('frame.'))applyFrameField(target,key.slice(6),value)
 }
}
export function imageDimensions(width,height,mode,key,keepRatio,natural){
 if(keepRatio||key==='restore'){
  if(key==='imageHeight')width=height*natural.ratio
  else height=width/natural.ratio
 }else if(['imageWidth','imageHeight'].includes(key))mode='Stretch'
 return {width,height,mode}
}
export function validateImageDimensions(w,h){
 check(Number.isFinite(w)&&Number.isFinite(h)&&w>0&&h>0&&w/h>=.1&&w/h<=30,'INVALID_GEOMETRY','Check image size and ratio.')
}
export function applyFrameField(target,key,value){
 check(target.frame,'INVALID_SELECTION','Select a bordered element first.')
 check(['side','weight','line','color','pad','fill'].includes(key),'INVALID_OPERATION','Unknown border property.')
 target.frame[key]=value
}
export function applyFrameCommand(project,id,command){
 const target=find(project,id)
 check(target?.data&&!locked(project,target),'LOCKED_TARGET','Select an unlocked element first.')
 if(command==='toggle-frame')target.frame=target.frame?null:{...frameDefaults}
 else if(command==='clear-fill'){check(target.frame,'INVALID_SELECTION','Select a bordered element first.');delete target.frame.fill}
 else if(command==='toggle-boxed'){check(target.data.type==='formula','INVALID_SELECTION','Select an equation first.');target.boxed=!target.boxed}
 else throw failure('INVALID_OPERATION','format.edit','Unknown border command.')
 return target
}
export function applyGlobalStyle(project,style,palette){
 project.style=structuredClone(style)
 if(palette==='Color-Coded Topics')boxes(project).forEach((b,i)=>b.style.header??=['#e5dbff','#d2f0ed','#ffebc7'][i%3])
}
