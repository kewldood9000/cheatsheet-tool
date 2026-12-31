import {layoutDefaults} from './queries.mjs'
import {baseStyle} from './defaults.mjs'

export function builtInLayoutPresets(){
 const builtins={'Readable Notes':[1,10,11],'Standard Reference':[2,8,9],'Engineering Cheatsheet':[3,6,7],'High Density':[4,5.5,6]}
 const list=new Map()
 for(const [name,[columns,body,formula]] of Object.entries(builtins)){
  const dense=columns===4
  list.set(name,{layout:{...layoutDefaults,columns,...(dense?{columnGap:0,density:'Compact'}:{})},mode:'Balanced',style:{...baseStyle(),body,formula,minimum:Math.min(body,6),heading:Math.max(body+1,8),...(dense?{spacing:2,gap:3,padding:2}:{})}})
 }
 return list
}

// A preset changes only a caller-owned project candidate.
export function applyPreset(project,config){
 if(!config)return
 project.layout={...layoutDefaults,...config.layout}
 project.mode=config.mode
 project.style={...project.style,...config.style}
}
