import {layoutDefaults} from './queries.mjs'

// A preset changes only a caller-owned project candidate.
export function applyPreset(project,config){
 if(!config)return
 project.layout={...layoutDefaults,...config.layout}
 project.mode=config.mode
 project.style={...project.style,...config.style}
}
