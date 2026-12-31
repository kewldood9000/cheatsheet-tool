import {boxes,find as findIn,locked as isLocked,siblings as siblingsOf} from '../../domain/document/queries.mjs'
import {normalizeProjectDraft} from '../../domain/document/validation.mjs'
import {layoutHit} from '../../domain/geometry/rectangles.mjs'
import {layoutIndex,autoOptions,autoScope,problems,anchored,pinned} from '../../domain/layout/policy.mjs'
import {layoutTypeChannels} from '../../domain/typography/points.mjs'
import {guard} from '../../domain/shared/diagnostics.mjs'
const check=guard('layout.validate-candidate')

// Application orchestration over explicit draft/source records. Only the narrow
// measurement, rendered-warning and solver ports may access browser adapters.
export function createCandidateLayout({measurements,reflow,search,solveElements,contractFor,readRenderedWarnings,inspectCandidate}){
function validateAutomatic(scope,mode,opts,contract,beforeWarnings,project,readWarnings=readRenderedWarnings){
 const find=id=>findIn(project,id),siblings=o=>siblingsOf(project,o)
 if(contract)contract.assert(project)
 const warnings=readWarnings(project)
 const known=new Set(beforeWarnings.map(w=>JSON.stringify(w)))
 const failures=mode==='fit'?[]:problems(scope,warnings)
 // A neighbor can own the collision warning even if the selected topic
 // caused it. Do not allow any new warning outside the authorized scope.
 for(const w of warnings)if(!known.has(JSON.stringify(w)))failures.push(w)
 for(const t of scope.roots)if(mode!=='fit'&&!t.boxes){
 const moved=find(t.id)
 if(siblings(moved).some(u=>u!==moved&&layoutHit(moved,u)))failures.push([t.id,'Overlap'])
 }
 check(!failures.length,'LAYOUT_CONSTRAINT','Cannot apply this layout: '+failures[0]?.[1]+'. Check available space and locked content.',{targetIds:failures.map(w=>w[0]),constraint:'layout-warnings'})
 if(mode==='cram')check([...layoutIndex(project)].every(([id,r])=>!scope.idsInScope.has(id)||layoutTypeChannels(r,project).every(ch=>ch.points>=opts.minimum-.001)),'TYPE_MINIMUM','The rendered type would fall below the selected minimum.',{constraint:'minimum-points'})
 return warnings
}
// Build on an explicit project, including revision candidates. A revision
// reflow is part of its enclosing transaction, not an independent undo entry.
function documentLayoutCandidate(project,mode,options={}){
 const warnings=inspectCandidate(project),draft=structuredClone(project)
 const opts={...autoOptions(draft),...options},scope=autoScope(draft,'document',[])
 if(mode==='cram'){opts.minimum=Math.max(opts.minimum,draft.style.minimum);if(opts.shrink===false)opts.text=opts.formula=false}
 const contract=contractFor(project,scope,mode,opts)
 const run=search(scope,mode,opts,warnings,draft)
 while(!run.next().done){}
 validateAutomatic(scope,mode,opts,contract,warnings,draft,inspectCandidate)
 return draft
}
function reflowRevision(project,mode,{touched,affected}){
 const changed=boxes(project).filter(b=>touched.has(b.id))
 if(mode==='Fit affected topics'){
   const session=measurements()
   // Reflow only the edited record; unrelated page content is an obstacle.
   changed.forEach(b=>reflow(b,session,[],project))
 }
 if(mode==='Optimize affected pages')for(const p of project.pages.filter(p=>affected.has(p.id))){
   const warnings=inspectCandidate(project),source=structuredClone(project),scope=autoScope(project,'page',[p.id]),opts={...autoOptions(project),target:project.pages.length},contract=contractFor(source,scope,'pack',opts)
   if(scope.mutable.length){const run=search(scope,'pack',opts,warnings,project);while(!run.next().done){};validateAutomatic(scope,'pack',opts,contract,warnings,project,inspectCandidate)}
 }

 if(mode==='Auto-Cram')project=documentLayoutCandidate(project,'cram',{gap:0})
 if(mode==='Auto-Fill')project=documentLayoutCandidate(project,'fill')
 normalizeProjectDraft(project)
 return project
}
// Run layout on a disposable project and validate the rendered result before
// offering one atomic commit. A narrow edit never repacks the entire sheet.
function fitScoped(t,state,before,project){
 const find=id=>findIn(project,id),locked=o=>isLocked(project,o)
 const {touched,newBoxes,explicit}=state
 const changed=[...touched].map(find).filter(Boolean)
 const affected=new Set([...t.targetIds,...touched])
 for(const b of changed)for(const e of b.elements)affected.add(e.id)
 const problemsNow=()=>{
 return inspectCandidate(project).filter(([id,m])=>m!=='Empty topic'&&(affected.has(id)||!before.has(JSON.stringify([id,m]))))
 }
 const session=measurements()
 const refit=b=>reflow(b,session,[],project)
 for(const b of changed)if(newBoxes.has(b.id)&&!explicit.has(b.id))refit(b)
 let issues=problemsNow()
 if(issues.length&&t.fit){
 if(t.element){
 const e=find(t.targetIds[0])
 if(e&&!pinned(e)&&!explicit.has(e.id)){
 const scope=autoScope(project,'element',[e.id]),run=solveElements(scope,autoOptions(project),session,issues,project)
 while(!run.next().done){}
 }
 }else{
 for(const b of changed){
 if(anchored(b)||locked(b)||explicit.has(b.id)||b.elements.some(e=>explicit.has(e.id)))continue
 if(issues.some(([id])=>id===b.id||b.elements.some(e=>e.id===id)))refit(b)
 }
 }
 issues=problemsNow()
 if(issues.length&&!explicit.size&&!t.element){
 const roots=t.wider?t.targetIds:changed.map(b=>b.id)
 if(roots.length){
 const scope=autoScope(project,t.wider?t.kind:'multiple',roots)
 const run=search(scope,'pack',{...autoOptions(project),target:project.pages.length},issues,project)
 while(!run.next().done){}
 issues=problemsNow()
 }
 }
 }
 check(!issues.length,'LAYOUT_CONSTRAINT','Cannot fit this update safely. '+issues.slice(0,3).map(([id,m])=>id+' · '+m).join(', ')+'. Request less material, allow reflow or choose a wider target.',{targetIds:issues.map(w=>w[0]),constraint:'scoped-layout-warnings'})
 normalizeProjectDraft(project)
}
 return Object.freeze({validateAutomatic,documentLayoutCandidate,reflowRevision,fitScoped})
}
