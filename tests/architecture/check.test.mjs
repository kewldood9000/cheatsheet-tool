import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadParser } from '../../tools/architecture/parser.mjs'
import { checkArchitecture, checkMigration, checkProject, checkRuntimeAssets, reachableModules, checkClassicDocumentOwnership } from '../../tools/architecture/check.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {diagnostic} from '../../src/domain/shared/diagnostics.mjs'

const localParser=process.env.DDD_LOCAL_PARSER==='1'
const adapter=loadParser({localParser})
const geometry='src/domain/geometry/area.mjs'
const port='src/application/ports/measure.mjs'
const command='src/application/commands/fit.mjs'
const browser='src/infrastructure/browser/measure.mjs'
const panel='src/presentation/workspace/panel.mjs'
const bootstrap='src/bootstrap.mjs'
const policy={
 publicApi:{
   [geometry]:{domain:['area'],application:['area']},
   [port]:{infrastructure:['measure'],application:['measure']},
   [command]:{presentation:['request'],bootstrap:['request']},
   [browser]:{bootstrap:['browserMeasure']},
   [panel]:{bootstrap:['render']}
 },
 externalImports:{},vendorScripts:['math/katex.js'],moduleEntry:bootstrap
}
const valid=new Map([
 [geometry,'export const area=r=>r.w*r.h;'],
 [port,'export function measure(adapter,r){return adapter(r)}'],
 [command,"import {area} from '../../domain/geometry/area.mjs'; import {measure} from '../ports/measure.mjs'; export function request(adapter,r){return measure(adapter,r)+area(r)}"],
 [browser,"import {measure} from '../../application/ports/measure.mjs'; export const browserMeasure=r=>measure(x=>document.createElement('div').getBoundingClientRect().width,r);"],
 [panel,"import {request} from '../../application/commands/fit.mjs'; export function render(adapter,r){const el=document.createElement('div');el.textContent=String(request(adapter,r));return el}"],
 [bootstrap,"import {browserMeasure} from './infrastructure/browser/measure.mjs';import {render} from './presentation/workspace/panel.mjs';export function start(r){return render(browserMeasure,r)}"]
])
const run=(sources,p={})=>checkArchitecture(new Map(sources),p,adapter)
const check=(sources,code,p={})=>{
 const result=run(sources,p)
 assert.ok(result.issues.some(i=>i.code===code),JSON.stringify(result.issues,null,2))
}
const one=(source,code,file=geometry)=>check([[file,source]],code)
test('valid layered graph, ports, injected platform implementation and UI',()=>{
 const result=run(valid,policy)
 assert.deepEqual(result.issues,[])
 assert.equal(result.edges.length,6)
})
test('valid pure local mutation and deeply frozen exports',()=>{
 const result=run([[geometry,"export const config=Object.freeze({limit:3,points:Object.freeze([1,2])});export function area(r){let n=0;const local=[];local.push(r.w*r.h);for(const x of local)n+=x;return n}"]])
 assert.deepEqual(result.issues,[])
})
test('explicit same-feature re-export resolves',()=>{
 const files=[[geometry,'export {area} from "./calc.mjs"'],['src/domain/geometry/calc.mjs','export function area(r){return r.w*r.h}']]
 assert.deepEqual(run(files).issues,[])
})
for(const [name,from,to,specifier] of [
 ['domain to application',geometry,command,'../../application/commands/fit.mjs'],
 ['application to infrastructure',command,browser,'../../infrastructure/browser/measure.mjs'],
 ['infrastructure to use case',browser,command,'../../application/commands/fit.mjs'],
 ['presentation to implementation',panel,browser,'../../infrastructure/browser/measure.mjs'],
 ['port to application use case',port,command,'../commands/fit.mjs'],
 ['domain to bootstrap',geometry,bootstrap,'../../bootstrap.mjs']
]){
 test('forbid '+name,()=>check([[from,'import {f} from "'+specifier+'";export const g=()=>f();'],[to,'export function f(){return 1}']],'LAYER_DEPENDENCY'))
}
test('cross-feature domain import needs public API',()=>check([[geometry,'import {f} from "../document/doc.mjs";export const g=()=>f();'],['src/domain/document/doc.mjs','export const f=()=>1']],'PRIVATE_DEPENDENCY'))
test('cross-feature namespace does not bypass allowed symbols',()=>{
 const files=new Map(valid);files.set(command,"import * as g from '../../domain/geometry/area.mjs';export const request=()=>g.area({w:1,h:1});")
 check(files,'PRIVATE_DEPENDENCY',policy)
})
test('private named symbol rejected even when module is public',()=>{
 const files=new Map(valid);files.set(geometry,'export const area=r=>r.w*r.h;export const hidden=()=>1');files.set(command,"import {hidden} from '../../domain/geometry/area.mjs';export const request=()=>hidden();")
 check(files,'PRIVATE_DEPENDENCY',policy)
})
test('missing named export',()=>check([[geometry,'import {missing} from "./other.mjs";export const area=()=>missing()'],['src/domain/geometry/other.mjs','export const other=()=>1']],'MISSING_EXPORT'))
test('unresolved and extensionless imports',()=>{
 one('import {x} from "./missing.mjs";export const area=()=>x()','UNRESOLVED_IMPORT')
 check([[geometry,'import {x} from "./other";export const area=()=>x()'],['src/domain/geometry/other.mjs','export const x=()=>1']],'UNRESOLVED_IMPORT')
})
test('reject cycles through three same-feature files',()=>check([
 [geometry,'import {b} from "./b.mjs";export const a=()=>b()'],
 ['src/domain/geometry/b.mjs','import {c} from "./c.mjs";export const b=()=>c()'],
 ['src/domain/geometry/c.mjs','import {a} from "./area.mjs";export const c=()=>a()']
],'DEPENDENCY_CYCLE'))
test('reject circular re-exports',()=>check([[geometry,'export {b} from "./b.mjs"'],['src/domain/geometry/b.mjs','export {b} from "./area.mjs"']],'DEPENDENCY_CYCLE'))
test('wildcard re-exports rejected',()=>check([[geometry,'export * from "./b.mjs"'],['src/domain/geometry/b.mjs','export const b=()=>3']],'WILDCARD_EXPORT'))
test('unapproved runtime package access',()=>{
 one('import fs from "node:fs";export const area=()=>fs.readFileSync("x")','EXTERNAL_IMPORT')
 one('import thing from "thing";export const m=()=>thing()','EXTERNAL_IMPORT',browser)
})
test('bare runtime packages remain prohibited even if registered',()=>{
 const result=run([[browser,'import vendor from "vendor";export const m=()=>vendor()']],{externalImports:{[browser]:['vendor']}})
 assert.ok(result.issues.some(i=>i.code==='EXTERNAL_IMPORT'))
 assert.ok(result.issues.some(i=>i.code==='BAD_EXTERNAL_REGISTRATION'))
})
test('dynamic import and CommonJS are rejected',()=>{
 one('export const area=()=>import("./other.mjs")','DYNAMIC_IMPORT')
 one('export const area=()=>require("thing")','COMMONJS')
})
for(const [name,source,code] of [
 ['DOM','export const area=()=>document.body','IMPLICIT_GLOBAL'],
 ['storage','export const area=()=>localStorage.getItem("x")','IMPLICIT_GLOBAL'],
 ['legacy document','export const area=()=>doc.pages','IMPLICIT_GLOBAL'],
 ['Node process','export const area=()=>process.env','IMPLICIT_GLOBAL'],
 ['ambient global access','export const area=()=>globalThis.session','IMPLICIT_GLOBAL'],
 ['randomness','export const area=()=>Math.random()','NONDETERMINISTIC'],
 ['mutable export','export const state={x:1}','MUTABLE_EXPORT'],
 ['nested writable literal','export const state=Object.freeze({x:{y:1}})','MUTABLE_EXPORT'],
 ['module let','let state=1;export function area(){return state}','MUTABLE_MODULE_BINDING'],
 ['module mutation','const state={x:1};export function area(){state.x++}','MODULE_STATE_WRITE'],
 ['module alias mutation','const state={x:1};export function area(){const alias=state;alias.x++}','MODULE_STATE_WRITE'],
 ['mutator on global','export function area(){Math.value=1}','GLOBAL_WRITE'],
 ['Object.assign on module state','const state={x:1};export function area(){Object.assign(state,{x:2})}','MODULE_STATE_WRITE'],
 ['map mutation','const state=new Map();export function area(){state.set("x",1)}','MODULE_STATE_WRITE'],
 ['platform metadata','export const area=()=>import.meta.url','PLATFORM_META']
])test('reject '+name,()=>one(source,code))
test('imported object cannot be mutated',()=>check([[geometry,'import {state} from "./other.mjs";export const area=()=>state.x++'],['src/domain/geometry/other.mjs','export const state=Object.freeze({x:1})']],'MODULE_STATE_WRITE'))
test('application and UI cannot use storage directly',()=>{
 one('export const request=()=>localStorage.getItem("x")','IMPLICIT_GLOBAL',command)
 one('export const render=()=>localStorage.getItem("x")','IMPLICIT_GLOBAL',panel)
})
test('stale API registration detected',()=>check([[geometry,'export const area=()=>1']],'STALE_PUBLIC_API',{publicApi:{[geometry]:{application:['missing']}}}))
test('unrecognized layer and parse errors detected',()=>{
 one('export const f=()=>1','SOURCE_LOCATION','src/random/area.mjs')
 one('export const = 1','PARSE_ERROR')
})
const migration={legacyRuntimeScripts:[{path:'a.js',removeByPhase:3},{path:'b.js',removeByPhase:5}],pendingIntegrations:[{module:geometry,legacySource:'a.js',removeByPhase:1,reason:'temporary'}]}
const entry='<script type="module" src="./src/bootstrap.mjs"></script>'
const html='<script src="math/katex.js"></script><script src="a.js"></script><script src="b.js"></script>'+entry
const runtime=(overrides={})=>checkMigration({html,rootScripts:['a.js','b.js'],policy,migration,...overrides})
const runtimeIssue=(code,overrides)=>assert.ok(runtime(overrides).issues.some(i=>i.code===code))
test('registered legacy scripts accepted only as interim',()=>{
 assert.deepEqual(runtime().issues,[])
 runtimeIssue('MIGRATION_INCOMPLETE',{requireComplete:true})
 runtimeIssue('INTEGRATION_EXPIRED',{completedPhase:1})
 runtimeIssue('LEGACY_EXPIRED',{completedPhase:3})
})
test('legacy chain cannot grow or change order untracked',()=>{
 runtimeIssue('LEGACY_LOAD_ORDER',{html:'<script src="b.js"></script><script src="a.js"></script>'})
 runtimeIssue('UNTRACKED_RUNTIME_SCRIPT',{html:html+'<script src="unknown.js"></script>'})
 runtimeIssue('UNTRACKED_CLASSIC_SOURCE',{rootScripts:['a.js','b.js','extra.js']})
 runtimeIssue('DUPLICATE_RUNTIME_SCRIPT',{html:html+entry})
 runtimeIssue('NATIVE_ENTRY_TYPE',{html:html.replace('type="module"','')})
 runtimeIssue('NATIVE_ENTRY_TYPE',{html:html.replace('src="a.js"','type="module" src="a.js"')})
 runtimeIssue('NATIVE_ENTRY_ORDER',{html:entry+html.replace(entry,'')})
 runtimeIssue('INLINE_SCRIPT',{html:html+'<script>console.log(1)</script>'})
 runtimeIssue('MISSING_RUNTIME_SOURCE',{rootScripts:['a.js']})
 runtimeIssue('MISSING_RUNTIME_SCRIPT',{html:html.replace(entry,'')})
 runtimeIssue('NATIVE_ENTRY',{policy:{...policy,moduleEntry:'src/domain/geometry/area.mjs'}})
})
test('expired/invalid registration has an explicit diagnostic',()=>{
 runtimeIssue('LEGACY_EXPIRY',{migration:{...migration,legacyRuntimeScripts:[{path:'a.js'}]}})
 runtimeIssue('PENDING_INTEGRATION',{migration:{...migration,pendingIntegrations:[{module:geometry,legacySource:'missing.js'}]}})
})
test('completed runtime must load the native entry with no legacy paths',()=>{
 const complete={legacyRuntimeScripts:[],pendingIntegrations:[],bridges:[]}
 const result=runtime({html:'<script src="math/katex.js"></script>'+entry,rootScripts:[],migration:complete,requireComplete:true,completedPhase:6})
 assert.deepEqual(result.issues,[])
 runtimeIssue('MISSING_RUNTIME_SCRIPT',{html:'<script src="math/katex.js"></script>',rootScripts:[],migration:complete,requireComplete:true})
})
test('legacy bridges require named endpoints, callers and expiry',()=>{
 const bridge={id:'fixture',module:bootstrap,event:'fixture:geometry',legacySource:'a.js',callers:['a.js','b.js'],removeByPhase:3,reason:'one-shot injection'}
 assert.deepEqual(runtime({migration:{...migration,bridges:[bridge]}}).issues,[])
 runtimeIssue('BRIDGE_EXPIRED',{migration:{...migration,bridges:[bridge]},completedPhase:3})
 runtimeIssue('BAD_BRIDGE',{migration:{...migration,bridges:[{...bridge,callers:['unknown.js']}]}})
 runtimeIssue('BAD_BRIDGE',{migration:{...migration,bridges:[bridge,bridge]}})
})
test('reachability follows explicit graph from composition root',()=>{
 const edges=[{from:bootstrap,to:command},{from:command,to:geometry},{from:browser,to:port}]
 assert.deepEqual([...reachableModules(bootstrap,edges)].sort(),[bootstrap,command,geometry].sort())
})
test('runtime manifest rejects missing, mis-cased, duplicate and non-release assets',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ddd-assets-'))
 try{
   fs.writeFileSync(path.join(root,'index.html'),'')
   fs.writeFileSync(path.join(root,'style.css'),'')
   fs.mkdirSync(path.join(root,'math'))
   fs.writeFileSync(path.join(root,'math','katex.js'),'')
   const paths=['index.html','style.css','math/katex.js'],markup='<link href="style.css">'
   assert.deepEqual(checkRuntimeAssets(root,paths,markup,policy).issues,[])
   const issues=checkRuntimeAssets(root,[...paths,'style.css','Style.css','tests/private.md'],markup,policy).issues
   for(const code of ['DUPLICATE_RUNTIME_ASSET','MISSING_RUNTIME_SOURCE','INVALID_RUNTIME_ASSET'])assert.ok(issues.some(i=>i.code===code))
   assert.ok(checkRuntimeAssets(root,paths,'<img src="https://example.com/x.svg">',policy).issues.some(i=>i.code==='INVALID_ASSET_URL'))
   assert.ok(checkRuntimeAssets(root,paths,'<img src="missing.svg">',policy).issues.some(i=>i.code==='MISSING_RUNTIME_ASSET'))
   fs.writeFileSync(path.join(root,'style.css'),'a{background:url(missing.svg)}')
   assert.ok(checkRuntimeAssets(root,paths,markup,policy).issues.some(i=>i.code==='MISSING_RUNTIME_ASSET'))
 }finally{
   for(const file of ['index.html','style.css','math/katex.js'])fs.rmSync(path.join(root,file),{force:true})
   fs.rmdirSync(path.join(root,'math'));fs.rmdirSync(root)
 }
})
test('actual project passes current architecture/migration checks without hiding unfinished work',()=>{
 const root=fileURLToPath(new URL('../../',import.meta.url))
 const current=checkProject(root,{localParser})
 assert.deepEqual(current.issues,[])
 assert.ok(current.migratedModules>0)
 const final=checkProject(root,{localParser,requireComplete:true})
 if(current.legacyScripts||current.pendingIntegrations||current.bridges)assert.ok(final.issues.some(i=>i.code==='MIGRATION_INCOMPLETE'))
 if(localParser)assert.ok(final.issues.some(i=>i.code==='PROVISIONAL_PARSER'))
})
test('classic presentation cannot reintroduce a global document or directly mutate a published view',()=>{
 for(const source of ['let doc={}','doc.title="new"','window.doc={}','const s=currentProject();s.pages.push({})','currentProject().title="new"','Object.assign(currentProject(),{title:"new"})'])assert.ok(checkClassicDocumentOwnership('classic.js',source,adapter).length,source)
 assert.deepEqual(checkClassicDocumentOwnership('classic.js','function edit(draft){draft.title="new"}; const title=currentProject().title',adapter),[])
})

// The retiring model adapter must not depend back on classic UI features.
test('document bridge receiver stays outside the classic presentation cycle',()=>{
 const root=fileURLToPath(new URL('../../',import.meta.url))
 const files=JSON.parse(fs.readFileSync(path.join(root,'tools/architecture/migration.json'),'utf8')).legacyRuntimeScripts.map(x=>x.path)
 if(!files.includes('model.js'))return
 const asts=new Map(files.map(file=>[file,adapter.parse(fs.readFileSync(path.join(root,file),'utf8'),file)]))
 const owners=new Map()
 for(const [file,ast] of asts)adapter.traverse(ast,{Program(p){for(const name of Object.keys(p.scope.bindings))owners.set(name,file)}})
 const dependencies=new Set()
 adapter.traverse(asts.get('model.js'),{ReferencedIdentifier(p){
  const owner=owners.get(p.node.name)
  if(owner&&owner!=='model.js'&&!p.scope.getBinding(p.node.name))dependencies.add(owner)
 }})
 assert.deepEqual([...dependencies],[])
})

test('Phase 4 retires both classic initialization bridges and the first-party script chain',()=>{
 const root=fileURLToPath(new URL('../../',import.meta.url))
 const state=checkProject(root,{localParser,completedPhase:4})
 assert.equal(state.legacyScripts,0)
 assert.equal(state.bridges,0)
 assert.equal(state.pendingIntegrations,0)
 assert.deepEqual(state.issues.map(i=>i.code),localParser?['PROVISIONAL_PARSER']:[])
 const files=['src/bootstrap.mjs',...fs.readdirSync(path.join(root,'src/presentation/workspace')).filter(n=>n.endsWith('.mjs')).map(n=>'src/presentation/workspace/'+n)]
 for(const file of files)assert.doesNotMatch(fs.readFileSync(path.join(root,file),'utf8'),/cheatsheet:(?:document|layout)-ready/)
})

// Prevent rule checks from regressing to message-only errors. Unexpected
// programmer faults in the diagnostic vocabulary itself are not domain rules.
function diagnosticViolations(source,file){
 const violations=[]
 const literalCode=(node,where)=>{
  if(node?.type!=='StringLiteral'){violations.push(where+' requires an explicit diagnostic code');return}
  try{diagnostic(node.value,'architecture.test')}catch{violations.push(where+' has an unknown diagnostic code')}
 }
 adapter.traverse(adapter.parse(source,file),{
  CallExpression(p){
   const {callee,arguments:args}=p.node
   if(callee.type!=='Identifier')return
   if(callee.name==='check')literalCode(args[1],'check')
   if(callee.name==='failure')literalCode(args[0],'failure')
  },
  ThrowStatement(p){
   const arg=p.node.argument
   if(['CallExpression','NewExpression'].includes(arg?.type)&&arg.callee?.name==='Error')violations.push('message-only throw')
  }
 })
 return violations
}
test('domain and application rule checks use recognized stable diagnostic codes',()=>{
 const root=fileURLToPath(new URL('../../',import.meta.url))
 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(path.join(dir,entry.name)):[path.join(dir,entry.name)])
 const files=['src/domain','src/application'].flatMap(dir=>walk(path.join(root,dir))).filter(file=>file.endsWith('.mjs')&&!file.endsWith(path.join('shared','diagnostics.mjs')))
 const violations=files.flatMap(file=>diagnosticViolations(fs.readFileSync(file,'utf8'),file).map(reason=>path.relative(root,file)+': '+reason))
 assert.deepEqual(violations,[])
 assert.deepEqual(diagnosticViolations("function command(ok){check(ok,'LOCKED_TARGET','Existing message')}",'good.mjs'),[])
 for(const source of ["function command(ok){check(ok,'Existing message')}","function command(ok){check(ok,code,'Existing message')}","function command(){throw Error('Legacy error')}","function command(){throw failure('INVENTED_CODE','command','Legacy error')}"]){
  assert.ok(diagnosticViolations(source,'bad.mjs').length,source)
 }
})
