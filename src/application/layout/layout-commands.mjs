import {boxes,find,targetCount} from '../../domain/document/queries.mjs'
import {revisionKey} from '../../domain/document/revision.mjs'
import {applyPreset} from '../../domain/document/presets.mjs'
import {normalizeProjectDraft} from '../../domain/document/validation.mjs'
import {autoOptions,autoScope,automaticLimitProblem} from '../../domain/layout/policy.mjs'
import {failure,diagnostic} from '../../domain/shared/diagnostics.mjs'
import {hierarchyIndex} from '../../domain/document/hierarchy.mjs'

// A review owns one detached candidate and one session ticket. The renderer's
// callback runs only while the candidate is displayed; the view never commits it.
export function createLayoutCommands({session,resultMemory,candidateLayout,contractFor,search,readWarnings,renderCandidate,pack}){
 function review(request,info=null,keyFor=null){
  const {source,draft,token}=request
  function cancel(){session.cancel(token)}
  function stage(display){
   try{
    if(!session.isCurrent(token))throw failure('STALE_REQUEST','layout.command','The document changed or the request was canceled. Run the operation again.')
    normalizeProjectDraft(draft)
    return renderCandidate(draft,()=>{
     const warnings=info?candidateLayout.validateAutomatic(info.scope,info.mode,info.opts,info.contract,info.beforeWarnings,draft):readWarnings(draft)
     const proposal=session.stage(token,draft)
     display({proposal,warnings,project:draft,source})
     return proposal
    })
   }catch(error){cancel();throw error}
  }
  function apply(){
   const result=session.apply(token)
   if(result.changed&&keyFor)resultMemory.remember(keyFor(session.snapshot()))
   return result
  }
  return Object.freeze({info,stage,apply,cancel})
 }

 function settings(preferences){
  const project=session.snapshot(),opts={...autoOptions(project),...preferences}
  return {...opts,minimum:Math.max(project.style.minimum,opts.minimum),target:targetCount(project)}
 }
 const limitProblem=(mode,values)=>automaticLimitProblem(session.snapshot(),mode,values)

 function beginPreview({mode,kind,ids:selection,group,target,preferences={}}){
  const request=session.begin('layout'),{source,draft,token}=request
  const opts={...autoOptions(source),...preferences,target:target??targetCount(source)}
  opts.minimum=Math.max(opts.minimum,source.style.minimum)
  if(mode==='cram'){opts.text=(opts.shrink??true)&&(opts.cramText??true);opts.formula=(opts.shrink??true)&&(opts.cramFormula??true)}
  opts.group=group
  const branch=group||(kind==='branch'?selection[0]:null)
  const ids=branch?[branch]:[...selection]
  if(branch){kind='branch';opts.group=branch}
  const keyFor=project=>JSON.stringify([mode,ids,opts,revisionKey(project)]),key=keyFor(source)
  const roots=kind==='document'?source.pages:branch?hierarchyIndex(source).topics(branch).map(r=>r.object):ids.map(id=>find(source,id)).filter(Boolean)
  const affected=roots.flatMap(o=>o.boxes||[o]),elements=affected.reduce((n,o)=>n+(o.elements?.length||1),0)
  const sourceSnapshot=JSON.stringify(source)
  let info,run,finished=false
  function cancel(){
   session.cancel(token)
   if(!finished){finished=true;run?.return()}
  }
  function step(){
   if(finished)return {kind:'finished'}
   if(!session.isCurrent(token)){cancel();return {kind:'stale',diagnostic:diagnostic('STALE_REQUEST','layout.preview')}}
   try{
    if(!run){
     const beforeWarnings=readWarnings(source),scope=autoScope(draft,kind,ids)
     if(branch)scope.pages=draft.pages
     const contract=contractFor(source,scope,mode,opts)
     info={scope,mode,opts,contract,beforeWarnings}
     run=search(scope,mode,opts,beforeWarnings,draft)
    }
    const outcome=resultMemory.matches(key)?{done:true,value:'This layout already reflects these settings.'}:run.next()
    if(!outcome.done)return {kind:'pending'}
    finished=true
    if(JSON.stringify(draft)===sourceSnapshot){cancel();return {kind:'unchanged',note:outcome.value,diagnostic:diagnostic('NO_CHANGES','layout.preview')}}
    return {kind:'ready',note:outcome.value,review:review(request,info,keyFor)}
   }catch(error){cancel();throw error}
  }
  return Object.freeze({workload:{topics:affected.length,elements},step,cancel,isCurrent:()=>session.isCurrent(token)})
 }

 function immediate(mode,kind,ids,preferences={}){
  const request=session.begin('layout'),{source,draft,token}=request
  try{
   const warnings=readWarnings(source),opts={...autoOptions(draft),...preferences},scope=autoScope(draft,kind,ids),contract=contractFor(source,scope,mode,opts)
   const run=search(scope,mode,opts,warnings,draft);let outcome;do{outcome=run.next()}while(!outcome.done)
   if(JSON.stringify(draft)===JSON.stringify(source)){session.cancel(token);return {note:outcome.value,diagnostic:diagnostic('NO_CHANGES','layout.immediate')}}
   normalizeProjectDraft(draft)
   renderCandidate(draft,()=>candidateLayout.validateAutomatic(scope,mode,opts,contract,warnings,draft))
   return {note:outcome.value,commit:session.commit(token,draft)}
  }catch(error){session.cancel(token);throw error}
 }

 function runDocument(mode,options){
  const {source,token}=session.begin('layout')
  try{return session.commit(token,candidateLayout.documentLayoutCandidate(source,mode,options))}
  catch(error){session.cancel(token);throw error}
 }

 function reviewSettings(config,view){
  const request=session.begin('layout'),{draft,token}=request
  try{
   applyPreset(draft,config)
   pack(boxes(draft),draft.pages,true,false,true,draft)
   draft.view=structuredClone(view)
   return review(request)
  }catch(error){session.cancel(token);throw error}
 }
 return Object.freeze({settings,limitProblem,beginPreview,immediate,runDocument,reviewSettings})
}
