// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createModel({documentView,session,recoveryFailed}){
const $=(q,n=document)=>n.querySelector(q), all=(q,n=document)=>[...n.querySelectorAll(q)]
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
function notice(v){$('#status').textContent=v;$('#status').title=v;$('#status').classList.toggle('bad',/failed|unavailable|could not/i.test(v))}
const copy=(...args)=>structuredClone(...args), sum=a=>a.reduce((x,y)=>x+y,0)
// Workspace presentation state; the composed session owns the committed document.
let selection=[],zoom=.85,heat=false,sensitivity=4,grid=false,snap=true
const view=documentView
const {types,base,layoutDefaults,validId,page,fresh,box,element,boxes,objects,find,parent,style,locked,safe,targetCount,excess,groupFor,layoutOf,siblings,importSchema,validateData,imported,checkLayout,checkProject,projectQueries,setPreset,defaultPreset,uid,parse,schema2,validateV2}=view
function reportPersistence(result){if(result?.changed&&Object.hasOwn(result,'saved'))notice(result.saved?'Autosaved locally':'Autosave failed · Save a copy')}
const projectSession=Object.freeze(Object.fromEntries(['snapshot','history','begin','isCurrent','cancel','commit','stage','apply','execute','step'].map(key=>[key,(...args)=>{
 const result=session[key](...args)
 if(['commit','apply','execute','step'].includes(key))reportPersistence(result)
 return result
}])))
function selectionScope(){
 const {kind,targets,page}=view.resolveSelection(selection),o=targets[0],multi=targets.length>1
 const label=kind==='document'?'Document':kind==='missing'?'Unavailable':multi?targets.length+' selected':kind==='page'?'Page '+(currentProject().pages.indexOf(o)+1):(o.data?.type||kind)+' · '+(o.title||o.data?.name||parent(o).title)
 return {kind,label,targets,page}
}
if(recoveryFailed)notice('Recovery unavailable')
const currentProject=()=>projectSession.snapshot()
const selected=(project=currentProject())=>projectQueries(project).find(selection[0])
const currentBox=(project=currentProject())=>{const o=selected(project);return o?.data?projectQueries(project).parent(o):o?.elements?o:null}
const currentPage=(project=currentProject())=>projectQueries(project).parent(currentBox(project))||(selected(project)?.boxes?selected(project):project.pages[0])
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
  safe,
  schema2,
  selected,
  get selection(){return selection},set selection(value){selection=value},
  selectionScope,
  get sensitivity(){return sensitivity},set sensitivity(value){sensitivity=value},
  setPreset,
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
