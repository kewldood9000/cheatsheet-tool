import {describeFailure} from '../../domain/shared/diagnostics.mjs'
import {hierarchyIndex,hasLogicalFields} from '../../domain/document/hierarchy.mjs'
// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createModel({documentView,session,recoveryFailed,diagnosticPort}){
const $=(q,n=document)=>n.querySelector(q), all=(q,n=document)=>[...n.querySelectorAll(q)]
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
function notice(v){$('#status').textContent=v;$('#status').title=v;$('#status').classList.toggle('bad',/failed|unavailable|could not/i.test(v))}
const copy=(...args)=>structuredClone(...args), sum=a=>a.reduce((x,y)=>x+y,0)
// Workspace presentation state; the composed session owns the committed document.
let selection=[],zoom=.85,heat=false,sensitivity=4,grid=false,snap=true
const view=documentView
const {types,base,layoutDefaults,validId,page,fresh,box,element,boxes,objects,parent,style,safe,targetCount,excess,groupFor,layoutOf,siblings,importSchema,validateData,imported,checkLayout,checkProject,projectQueries,defaultPreset,uid,parse,schema2,validateV2}=view
const logicalIndex=(project=currentProject())=>hierarchyIndex(project)
 const logicalMode=(project=currentProject())=>hasLogicalFields(project)||!!project.groups?.some(g=>selection.includes(g.id)||!project.pages.some(p=>p.boxes.some(b=>b.groupId===g.id)))
const isBranch=(o,project=currentProject())=>!!o&&!!project.groups?.some(g=>g.id===o.id)
const find=id=>view.find(id)||currentProject().groups?.find(g=>g.id===id)
const locked=(o,project=currentProject())=>isBranch(o,project)?logicalIndex(project).effectiveLock(o.id):view.locked(o,project)
const branchTopics=(id,project=currentProject())=>logicalIndex(project).topics(id).map(r=>r.object)
const pathLabel=id=>logicalIndex().path(id).map(r=>r.object.label||r.object.title||r.object.data?.name||r.object.data?.type).join(' > ')
function reportOutcome(result){if(result?.diagnostic)diagnosticPort.report(result.diagnostic)}
function reportFailure(error,operation){const record=describeFailure(error,operation);diagnosticPort.report(record);return record}
function reportPersistence(result){reportOutcome(result);if(result?.changed&&Object.hasOwn(result,'saved'))notice(result.saved?'Autosaved locally':'Autosave failed · Save a copy')}
const projectSession=Object.freeze(Object.fromEntries(['snapshot','history','execute','step'].map(key=>[key,(...args)=>{
 const result=session[key](...args)
 if(['execute','step'].includes(key))reportPersistence(result)
 return result
}])))
function selectionScope(){
 const {kind,targets,page}=view.resolveSelection(selection),o=targets[0],multi=targets.length>1
 const label=kind==='document'?'Document':kind==='missing'?'Unavailable':multi?targets.length+' selected':kind==='branch'?'Branch: '+pathLabel(o.id):kind==='page'?'Page '+(currentProject().pages.indexOf(o)+1):(o.data?.type||kind)+' · '+(o.title||o.data?.name||parent(o).title)
 return {kind,label,targets,page}
}
if(recoveryFailed)notice('Recovery unavailable')
const currentProject=()=>projectSession.snapshot()
const selected=(project=currentProject())=>projectQueries(project).find(selection[0])||project.groups?.find(g=>g.id===selection[0])
const currentBox=(project=currentProject())=>{const o=selected(project);return o?.data?projectQueries(project).parent(o):o?.elements?o:null}
const currentPage=(project=currentProject())=>projectQueries(project).parent(currentBox(project))||(selected(project)?.boxes?selected(project):isBranch(selected(project),project)?project.pages.find(p=>p.id===logicalIndex(project).topics(selection[0])[0]?.pageId)||project.pages[0]:project.pages[0])
function check(ok,msg){if(!ok)throw Error(msg)}
const example={schemaVersion:'1.0',document:{title:'Circuit analysis',requestedPages:1},topics:[{id:'laws',title:'Circuit laws',elements:[{id:'ohm',type:'formula',name:"Ohm’s Law",latex:'V=IR'},{id:'kcl',type:'formula',name:'Kirchhoff’s Current Law',latex:'\\sum I_{in}=\\sum I_{out}'},{id:'kvl',type:'formula',name:'Loop voltage law',latex:'\\sum V=0'}]}]}
const pageSummary=(project=currentProject())=>{const {excess,targetCount}=projectQueries(project);return excess()?targetCount()+' target + '+excess()+' placeholder'+(excess()===1?'':'s'):project.pages.length+' pages'}
const pageLabel=(p,project=currentProject())=>{const {targetCount}=projectQueries(project);return (project.pages.indexOf(p)>=targetCount()?'Placeholder '+(project.pages.indexOf(p)-targetCount()+1)+' · ':'')+p.title}
 return Object.freeze({
  $,
  all,
  base,
  box,
  boxes,
  check,
  checkProject,
  copy,
  currentBox,
  currentPage,
  currentProject,
  defaultPreset,
  element,
  esc,
  example,
  excess,
  find,
  fresh,
  get grid(){return grid},set grid(value){grid=value},
  groupFor,
  get heat(){return heat},set heat(value){heat=value},
  importSchema,
  imported,
  logicalIndex,logicalMode,isBranch,branchTopics,pathLabel,
  layoutDefaults,
  layoutOf,
  locked,
  notice,
  objects,
  page,
  pageLabel,
  pageSummary,
  parent,
  parse,
  projectQueries,
  projectSession,
  reportPersistence,
  reportFailure,
  reportOutcome,
  safe,
  schema2,
  selected,
  get selection(){return selection},set selection(value){selection=value},
  selectionScope,
  get sensitivity(){return sensitivity},set sensitivity(value){sensitivity=value},
  siblings,
  get snap(){return snap},set snap(value){snap=value},
  style,
  sum,
  targetCount,
  types,
  uid,
  validId,
  validateData,
  validateV2,
  get zoom(){return zoom},set zoom(value){zoom=value}
 })
}
