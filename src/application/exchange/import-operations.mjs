import {page} from '../../domain/document/defaults.mjs'
import {safe} from '../../domain/document/queries.mjs'
import {normalizeProjectDraft} from '../../domain/document/validation.mjs'
import {prepareLegacyImport,prepareGroupedImport,stageSupplement,reserveSupplement,assertSupplementPreserved} from '../../domain/document/import-commands.mjs'
import {supplementAreas} from '../../domain/layout/import-placement.mjs'
import {guard,failure} from '../../domain/shared/diagnostics.mjs'
import {isGrouped} from '../../domain/document/grouped-codec.mjs'
const check=guard('import.command')

// One use case, one document transaction. The UI supplies target IDs, a
// cancellation predicate and overflow consent; the actual import is detached.
export function createImportOperations({session,uid,placement,ready,measurements,readWarnings,inspectCandidate,clearFileAssociation}){
 async function grouped(a,mode,project){
  const state=prepareGroupedImport(project,a,mode,uid)
  await ready(state.project)
  placement.placeGrouped(state)
  return normalizeProjectDraft(state.project)
 }
 async function supplemental(a,mode,opts,project,approveOverflow){
  const fill=mode==='Fill Empty Space',state=stageSupplement(project,a,opts,uid)
  let staged=state.staged
  if(isGrouped(a))staged=await grouped(state.a,'Append',staged)
  else{
   await ready(staged)
   placement.pack(state.stage.boxes.slice(),[state.stage],true,true,false,staged)
  }
  const incoming=reserveSupplement(project,staged,uid,{allowPlanned:a.schemaVersion==='2.1'}),areas=supplementAreas(project,fill)
  const waiting=[],measurementSession=measurements(true),ordered=fill?[...incoming].sort((b,c)=>c.w*c.h-b.w*b.h):incoming
  for(const b of ordered)if(!placement.seatSupplement(b,areas,fill,measurementSession,project))waiting.push(b)
  if(waiting.length&&fill&&!approveOverflow({waiting:waiting.length,total:incoming.length}))throw failure('CANCELLED','import.command','Import canceled. Your sheet is unchanged.')
  const extra=new Map()
  for(const b of waiting){
   if(placement.seatSupplement(b,extra,false,measurementSession,project))continue
   const p=page(uid);project.targetPages??=project.pages.length;project.pages.push(p);extra.set(p,safe(project,p))
   check(placement.seatSupplement(b,extra,false,measurementSession,project),'LAYOUT_CONSTRAINT','"'+b.title+'" is larger than the available page. Resize the incoming box and try again.')
  }
  // Deliberately authored geometry is never reconsidered by the batch pass.
  if(incoming.length>1&&a.schemaVersion==='2.1'&&a.groups.some(g=>g.parentId!==undefined)&&a.groups.every(g=>g.boxes.every(b=>['x','y','w','h','page'].every(k=>b[k]===undefined)&&b.elements.every(e=>['x','y','w','h'].every(k=>e[k]===undefined)))))
   placement.repackSupplement(incoming.map(b=>b.id),new Map([...areas,...extra]),project)
  return {firstId:incoming[0]?.id,total:incoming.length,extra:extra.size}
 }
 async function apply(a,mode,opts={},interaction={}){
  if(mode==='Replace')mode='New document'
  check(mode!=='Apply Revision','REVIEW_REQUIRED','Preview a revision JSON first.')
  const {source,token,draft}=session.begin('import')
  let project=draft
  const commit=result=>{
   check(interaction.isActive?.()!==false,'CANCELLED','Import canceled. Your sheet is unchanged.')
   check(session.isCurrent(token),'STALE_REQUEST','Import canceled. Your document changed while preparing the import.')
   const commitResult=session.commit(token,project)
   if(mode==='New document')clearFileAssociation()
   return {...result,commit:commitResult}
  }
  try{
   if(['Append','Fill Empty Space'].includes(mode)){
    const before=new Set(readWarnings(source).map(w=>JSON.stringify(w)))
    const result=await supplemental(a,mode,opts,project,interaction.approveOverflow||(()=>false))
    normalizeProjectDraft(project);assertSupplementPreserved(source,project)
    const invalid=inspectCandidate(project).filter(w=>!before.has(JSON.stringify(w))&&!['Small heading','Below minimum font','Empty topic'].includes(w[1]))
    check(!invalid.length,'LAYOUT_CONSTRAINT','Cannot safely place incoming content: '+invalid[0]?.[1]+'. Original sheet unchanged.',{targetIds:invalid.map(w=>w[0]),constraint:'incoming-placement'})
    return commit({kind:'supplemental',...result})
   }
   if(isGrouped(a)){
    project=await grouped(a,mode,project)
    return commit({kind:'grouped'})
   }
   const state=prepareLegacyImport(project,source,a,mode,opts,{uid,room:placement.room,measure:placement.measure})
   project=state.project
   await ready(project)
   if(mode==='Selected topic')placement.fit(state.target,undefined,false,undefined,undefined,project)
   if(state.added.length)placement.pack(state.added,mode==='Selected page'?[state.p]:project.pages,true,true,false,project)
   normalizeProjectDraft(project)
   return commit({kind:'legacy'})
  }catch(error){session.cancel(token);throw error}
 }
 return Object.freeze({apply})
}
