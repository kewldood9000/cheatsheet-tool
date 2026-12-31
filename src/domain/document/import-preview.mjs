import {check} from './identity.mjs'
import {boxes,targetCount} from './queries.mjs'

const hasInk=project=>project.pages.some(p=>p.ink?.length)
export const defaultImportMode=project=>boxes(project).length||hasInk(project)||targetCount(project)>1?'Append':'New document'

// Determine the exchange envelope and initial mode, without touching the
// selected input control. Validation/authorization of each envelope follows
// through its existing codec or scoped/revision service.
export function routeImportPreview(project,raw,expected,mode,chosen){
 const incoming=raw.trim().startsWith('{')?JSON.parse(raw):null
 if(expected==='full')check(incoming?.schemaVersion==='2.0','Expected a complete grouped 2.0 sheet. Use Import for other file types.')
 else if(expected)check(incoming?.fileType==='scoped'&&incoming.requestId===expected,'This response does not match the active AI request. Return the requested scoped JSON.')
 if(incoming?.fileType==='scoped'||incoming?.requestId||incoming?.targetIds)return {kind:'scoped',incoming,mode}
 if(!chosen){
  const hint=incoming?.document?.importMode
  if(hint==='new'&&incoming?.schemaVersion==='2.0'&&!boxes(project).length&&!hasInk(project))mode='New document'
  if(hint==='append')mode='Append'
  if(hint==='fill')mode='Fill Empty Space'
  if(hint==='update')mode='Update by ID'
 }
 const kind=incoming?.schemaVersion==='2.0'?'grouped':['editable','revision'].includes(incoming?.fileType)?'revision':'legacy'
 return {kind,incoming,mode}
}

// Report repeats, never remove or merge study material implicitly.
export function possibleImportRepeats(project,a){
 const seen=new Set(),matches=[]
 function visit(d,report){
  const value=d.latex||d.text||d.steps?.join(' ')
  if(!value)return
  const key=value.trim().replace(/\s+/g,' ')
  if(report&&seen.has(key))matches.push(value)
  seen.add(key)
 }
 boxes(project).forEach(b=>b.elements.forEach(e=>visit(e.data,false)))
 a.topics.forEach(t=>t.elements.forEach(d=>visit(d,true)))
 return matches
}
