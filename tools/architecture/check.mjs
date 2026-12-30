import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { loadParser } from './parser.mjs'

const layers=new Set(['domain','application','infrastructure','presentation','bootstrap'])
const pureGlobals=new Set(('Array ArrayBuffer BigInt BigInt64Array BigUint64Array Boolean DataView Error EvalError Float32Array Float64Array Int8Array Int16Array Int32Array JSON Map Math Number Object Promise RangeError ReferenceError Reflect RegExp Set String Symbol SyntaxError TypeError Uint8Array Uint8ClampedArray Uint16Array Uint32Array URIError WeakMap WeakSet Infinity NaN undefined structuredClone parseInt parseFloat isFinite isNaN encodeURI encodeURIComponent decodeURI decodeURIComponent').split(' '))
const uiGlobals=new Set(('document Node NodeFilter Element HTMLElement HTMLInputElement Event CustomEvent MouseEvent KeyboardEvent PointerEvent DOMRect ResizeObserver MutationObserver IntersectionObserver getComputedStyle innerWidth innerHeight devicePixelRatio matchMedia addEventListener removeEventListener requestAnimationFrame cancelAnimationFrame setTimeout clearTimeout console alert confirm prompt Option getSelection AbortController').split(' '))
const platformGlobals=new Set([...uiGlobals,...('localStorage sessionStorage Blob URL File FileReader FileList Image TextEncoder TextDecoder DOMParser XMLSerializer AbortController performance Date crypto fetch navigator location showOpenFilePicker showSaveFilePicker print setInterval clearInterval window katex').split(' ')])
const mutators=new Set(['push','pop','shift','unshift','splice','sort','reverse','fill','copyWithin','set','add','delete','clear'])
const objectMutators=new Set(['assign','defineProperty','defineProperties','setPrototypeOf','freeze','seal','preventExtensions'])
const reflectMutators=new Set(['set','defineProperty','deleteProperty','setPrototypeOf','preventExtensions'])

function moduleInfo(file){
 if(/^src\/bootstrap\.(mjs|js)$/.test(file))return {layer:'bootstrap',feature:'bootstrap'}
 const m=/^src\/(domain|application|infrastructure|presentation)\/([^/]+)\/.+\.(mjs|js)$/.exec(file)
 return m?{layer:m[1],feature:m[2]}:null
}

function allowedEdge(from,to){
 if(to.layer==='bootstrap')return false
 switch(from.layer){
   case 'domain':return to.layer==='domain'
   case 'application':
     return to.layer==='domain'||to.layer==='application'&&(from.feature!=='ports'||to.feature==='ports')
   case 'infrastructure':return to.layer==='infrastructure'||to.layer==='domain'||to.layer==='application'&&to.feature==='ports'
   case 'presentation':return to.layer==='presentation'||to.layer==='domain'||to.layer==='application'&&to.feature!=='ports'
   case 'bootstrap':return true
   default:return false
 }
}

function memberName(node){
 if(!node)return null
 return node.computed?(node.property?.type==='StringLiteral'?node.property.value:null):node.property?.name??null
}
const member=node=>node?.type==='MemberExpression'||node?.type==='OptionalMemberExpression'
function rootIdentifier(node){
 while(member(node))node=node.object
 return node?.type==='Identifier'?node.name:null
}
const identifierName=node=>node?.name??node?.value??null
function patternNames(node){
 if(!node)return []
 switch(node.type){
   case 'Identifier':return [node.name]
   case 'RestElement':return patternNames(node.argument)
   case 'AssignmentPattern':return patternNames(node.left)
   case 'ArrayPattern':return node.elements.flatMap(patternNames)
   case 'ObjectPattern':return node.properties.flatMap(p=>patternNames(p.type==='RestElement'?p.argument:p.value))
   default:return []
 }
}
function immutableValue(node,scope){
 if(!node)return false
 if(['StringLiteral','NumericLiteral','BooleanLiteral','NullLiteral','BigIntLiteral','ArrowFunctionExpression','FunctionExpression','FunctionDeclaration','ClassExpression','ClassDeclaration'].includes(node.type))return true
 if(node.type==='Identifier'&&['undefined','Infinity','NaN'].includes(node.name)&&!scope.getBinding(node.name))return true
 if(node.type==='UnaryExpression'&&['+','-','!','~','void'].includes(node.operator))return immutableValue(node.argument,scope)
 if(node.type==='TemplateLiteral')return node.expressions.every(n=>immutableValue(n,scope))
 if(node.type==='CallExpression'&&member(node.callee)&&node.callee.object?.name==='Object'&&memberName(node.callee)==='freeze'&&!scope.getBinding('Object')&&node.arguments.length===1){
   const arg=node.arguments[0]
   if(arg.type==='ArrayExpression')return arg.elements.every(n=>immutableValue(n,scope))
   if(arg.type==='ObjectExpression')return arg.properties.every(n=>n.type==='ObjectProperty'&&!n.computed&&immutableValue(n.value,scope))
 }
 return false
}
function immutableBinding(binding,seen=new Set()){
 if(!binding||seen.has(binding))return false
 seen.add(binding)
 if(binding.kind==='module'||binding.path.isFunctionDeclaration()||binding.path.isClassDeclaration())return true
 if(binding.kind!=='const'||!binding.path.isVariableDeclarator())return false
 const node=binding.path.node.init
 if(node?.type==='Identifier'&&binding.path.scope.getBinding(node.name))return immutableBinding(binding.path.scope.getBinding(node.name),seen)
 return immutableValue(node,binding.path.scope)
}

// Follow straightforward identifier/member aliases. This is intentionally not
// a complete JavaScript points-to analysis; transaction tests and code review
// must establish ownership for values returned from functions or passed in.
function writeOrigin(scope,node,seen=new Set()){
 const name=rootIdentifier(node)
 if(!name)return null
 const binding=scope.getBinding(name)
 if(!binding)return {name,global:true,member:member(node)}
 if(binding.kind==='module')return {name,imported:true}
 if(binding.scope.path.isProgram())return {name,module:true}
 if(binding.path.isVariableDeclarator()&&binding.path.node.id.type==='Identifier'&&!seen.has(binding)){
   const init=binding.path.node.init
   if(rootIdentifier(init)){
     seen.add(binding)
     return writeOrigin(binding.path.scope,init,seen)
   }
 }
 return null
}

function importNames(specifiers,exporting=false){
 return specifiers.map(s=>{
   if(s.type==='ImportNamespaceSpecifier'||s.type==='ExportNamespaceSpecifier')return '*'
   if(s.type==='ImportDefaultSpecifier')return 'default'
   return identifierName(exporting?s.local:s.imported)
 })
}

export function checkArchitecture(sources,policy,adapter){
 const issues=[],modules=new Map(),edges=[]
 const add=(code,file,node,message)=>issues.push({code,file,line:node?.loc?.start?.line??0,message})
 if(!sources.size)add('NO_SOURCE','src',null,'No first-party modules found.')
 for(const [file,source] of sources){
   const info=moduleInfo(file)
   if(!info){add('SOURCE_LOCATION',file,null,'Source must belong to a named layer and feature, or bootstrap.');continue}
   const record={...info,exports:new Set(),imports:[]}
   modules.set(file,record)
   let ast
   try{ast=adapter.parse(source,file)}catch(error){add('PARSE_ERROR',file,{loc:{start:{line:error.loc?.line}}},error.message);continue}
   const permitGlobal=name=>pureGlobals.has(name)||
     (info.layer==='presentation'||info.layer==='bootstrap')&&uiGlobals.has(name)||
     info.layer==='infrastructure'&&platformGlobals.has(name)
   const restricted=info.layer==='domain'||info.layer==='application'
   function checkWrite(p,node){
     if(!node)return
     if(node.type==='ObjectPattern'){for(const prop of node.properties)checkWrite(p,prop.type==='RestElement'?prop.argument:prop.value);return}
     if(node.type==='ArrayPattern'){for(const item of node.elements)checkWrite(p,item);return}
     if(node.type==='RestElement'){checkWrite(p,node.argument);return}
     if(node.type==='AssignmentPattern'){checkWrite(p,node.left);return}
     const origin=writeOrigin(p.scope,node)
     if(!origin)return
     if(origin.imported||origin.module){
       add('MODULE_STATE_WRITE',file,p.node,'Do not mutate imported or module-scope binding: '+origin.name)
     }else if(origin.global&&(!origin.member||pureGlobals.has(origin.name)||!permitGlobal(origin.name))){
       add('GLOBAL_WRITE',file,p.node,'Do not mutate global binding: '+origin.name)
     }
   }
   function recordExport(p,name,local){
     if(name)record.exports.add(name)
     if(local&&!immutableBinding(p.scope.getBinding(local)))add('MUTABLE_EXPORT',file,p.node,'Export operations or deeply immutable literals, not writable state: '+local)
   }
   function recordEdge(p,source,names){
     record.imports.push({specifier:source.value,names,node:p.node})
   }
   function inspectCall(p){
     const {callee,arguments:args}=p.node
     if(callee.type==='Import')add('DYNAMIC_IMPORT',file,p.node,'Dynamic imports cannot bypass the explicit graph.')
     if(callee.type==='Identifier'&&callee.name==='require'&&!p.scope.getBinding('require'))add('COMMONJS',file,p.node,'Use explicit ES module imports.')
     if(!member(callee))return
     const method=memberName(callee),obj=callee.object
     if(mutators.has(method))checkWrite(p,obj)
     if(obj.type==='Identifier'&&!p.scope.getBinding(obj.name)&&args[0]&&
       (obj.name==='Object'&&objectMutators.has(method)||obj.name==='Reflect'&&reflectMutators.has(method)))checkWrite(p,args[0])
   }
   adapter.traverse(ast,{
     enter(p){if(p.node.type==='ImportExpression')add('DYNAMIC_IMPORT',file,p.node,'Use static, explicit imports.')},
     Program(p){
       for(const [name,binding] of Object.entries(p.scope.bindings)){
         if(['let','var'].includes(binding.kind))add('MUTABLE_MODULE_BINDING',file,binding.identifier,'Keep mutable state in an owned instance, not module scope: '+name)
       }
     },
     ImportDeclaration(p){recordEdge(p,p.node.source,importNames(p.node.specifiers))},
     ExportNamedDeclaration(p){
       const n=p.node
       if(n.source){
         recordEdge(p,n.source,importNames(n.specifiers,true))
         for(const s of n.specifiers)recordExport(p,identifierName(s.exported),null)
       }else{
         for(const s of n.specifiers)recordExport(p,identifierName(s.exported),identifierName(s.local))
         if(n.declaration?.type==='VariableDeclaration'){
           for(const d of n.declaration.declarations)for(const name of patternNames(d.id))recordExport(p,name,name)
         }else if(n.declaration?.id)recordExport(p,n.declaration.id.name,n.declaration.id.name)
       }
     },
     ExportDefaultDeclaration(p){
       record.exports.add('default')
       const value=p.node.declaration
       if(value.type==='Identifier'){
         if(!immutableBinding(p.scope.getBinding(value.name))&&!immutableValue(value,p.scope))add('MUTABLE_EXPORT',file,p.node,'Default export exposes writable or unknown state.')
       }else if(!immutableValue(value,p.scope))add('MUTABLE_EXPORT',file,p.node,'Default export must be an operation or deeply immutable literal.')
     },
     ExportAllDeclaration(p){
       recordEdge(p,p.node.source,['*'])
       add('WILDCARD_EXPORT',file,p.node,'Use explicit named re-exports to keep the public interface visible.')
     },
     ReferencedIdentifier(p){
       const name=p.node.name
       if(!p.scope.getBinding(name)&&!permitGlobal(name))add('IMPLICIT_GLOBAL',file,p.node,'Unapproved implicit/global API: '+name)
     },
     MemberExpression(p){
       if(restricted&&p.node.object?.name==='Math'&&!p.scope.getBinding('Math')&&(memberName(p.node)==='random'||p.node.computed&&memberName(p.node)===null)){
         add('NONDETERMINISTIC',file,p.node,'Inject randomness or scheduling through an explicit operation/port.')
       }
     },
     OptionalMemberExpression(p){
       if(restricted&&p.node.object?.name==='Math'&&!p.scope.getBinding('Math')&&(memberName(p.node)==='random'||p.node.computed&&memberName(p.node)===null))add('NONDETERMINISTIC',file,p.node,'Inject randomness through an explicit operation/port.')
     },
     AssignmentExpression(p){checkWrite(p,p.node.left)},
     UpdateExpression(p){checkWrite(p,p.node.argument)},
     UnaryExpression(p){if(p.node.operator==='delete')checkWrite(p,p.node.argument)},
     ForOfStatement(p){if(p.node.left.type!=='VariableDeclaration')checkWrite(p,p.node.left)},
     ForInStatement(p){if(p.node.left.type!=='VariableDeclaration')checkWrite(p,p.node.left)},
     CallExpression:inspectCall,
     OptionalCallExpression:inspectCall,
     MetaProperty(p){if(restricted)add('PLATFORM_META',file,p.node,'Domain/application cannot use runtime module metadata.')}
   })
 }

 for(const [file,from] of modules)for(const request of from.imports){
   const {specifier,names,node}=request
   if(!specifier.startsWith('./')&&!specifier.startsWith('../')){
     add('EXTERNAL_IMPORT',file,node,'Native hosted modules require explicit relative imports, not runtime packages or URLs: '+specifier)
     continue
   }
   const target=path.posix.normalize(path.posix.join(path.posix.dirname(file),specifier))
   const to=modules.get(target)
   if(!target.startsWith('src/')||!to){add('UNRESOLVED_IMPORT',file,node,'Unresolved or outside-src module (use explicit extension): '+specifier);continue}
   edges.push({from:file,to:target,names})
   if(!allowedEdge(from,to)){add('LAYER_DEPENDENCY',file,node,from.layer+'/'+from.feature+' cannot import '+to.layer+'/'+to.feature+': '+specifier);continue}
   const sameFeature=from.layer===to.layer&&from.feature===to.feature
   if(!sameFeature){
     const allowed=policy.publicApi?.[target]?.[from.layer]
     if(!allowed||!names.length||names.some(n=>!n||n==='*'||!allowed.includes(n)))add('PRIVATE_DEPENDENCY',file,node,'Cross-feature imports require explicitly registered named public operations: '+target+' ['+names.join(', ')+']')
   }
   for(const name of names)if(name&&name!=='*'&&!to.exports.has(name))add('MISSING_EXPORT',file,node,target+' does not export '+name)
 }
 for(const [file,audiences] of Object.entries(policy.publicApi||{})){
   const m=modules.get(file)
   if(!m){add('STALE_PUBLIC_API',file,null,'Public API registration has no source module.');continue}
   for(const [audience,names] of Object.entries(audiences)){
     if(!layers.has(audience)||!Array.isArray(names))add('BAD_API_REGISTRATION',file,null,'Invalid public API audience: '+audience)
     else for(const name of names)if(!m.exports.has(name))add('STALE_PUBLIC_API',file,null,'Registered export is missing: '+name)
   }
 }
 for(const file of Object.keys(policy.externalImports||{}))add('BAD_EXTERNAL_REGISTRATION',file,null,'Native hosted runtime does not allow external package registrations.')

 const adjacency=new Map([...modules.keys()].map(file=>[file,[]]))
 for(const edge of edges)adjacency.get(edge.from).push(edge.to)
 const visiting=new Set(),finished=new Set(),stack=[]
 function visit(file){
   if(finished.has(file))return
   if(visiting.has(file)){
     add('DEPENDENCY_CYCLE',file,null,[...stack.slice(stack.indexOf(file)),file].join(' -> '))
     return
   }
   visiting.add(file);stack.push(file)
   for(const to of new Set(adjacency.get(file)))visit(to)
   stack.pop();visiting.delete(file);finished.add(file)
 }
 for(const file of modules.keys())visit(file)
 return {modules:modules.size,edges,issues}
}

// The legacy chain is explicitly bounded. The migrated-module check must not
// report the 29 existing classic scripts as DDD compliant.
export function checkMigration({html,rootScripts,policy,migration,completedPhase=0,requireComplete=false}){
 const issues=[]
 const add=(code,message)=>issues.push({code,file:'index.html',line:0,message})
 const legacy=migration.legacyRuntimeScripts||[],pending=migration.pendingIntegrations||[],bridges=migration.bridges||[]
 const expected=legacy.map(e=>e.path),vendors=policy.vendorScripts||[],entry=policy.moduleEntry
 const permitted=new Set([...expected,...vendors,entry])
 if(!entry||moduleInfo(entry)?.layer!=='bootstrap')add('NATIVE_ENTRY','Register exactly one native composition-root module.')
 const actual=[]
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
   const src=/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(m[1])
   if(!src||m[2].trim()){add('INLINE_SCRIPT','Unexpected inline script: use the registered native entry.');continue}
   const name=(src[1]||src[2]||src[3]).replace(/^\.\//,'')
   const isModule=/\btype\s*=\s*["']?module\b/i.test(m[1])
   if(isModule!==(name===entry))add('NATIVE_ENTRY_TYPE','Only the registered composition root may load as a module, and it must use type=module: '+name)
   if(/\basync\b/i.test(m[1])||!isModule&&/\bdefer\b/i.test(m[1]))add('RUNTIME_SCRIPT_ORDER','Unexpected asynchronous classic/module script: '+name)
   if(!permitted.has(name))add('UNTRACKED_RUNTIME_SCRIPT','Unregistered runtime script: '+name)
   if(actual.includes(name))add('DUPLICATE_RUNTIME_SCRIPT','Duplicate runtime script: '+name)
   actual.push(name)
 }
 if(expected.length!==new Set(expected).size)add('DUPLICATE_LEGACY_REGISTRATION','Legacy registration contains duplicate scripts.')
 for(const e of legacy){
   if(!Number.isInteger(e.removeByPhase)||e.removeByPhase<1||e.removeByPhase>6)add('LEGACY_EXPIRY','Legacy script requires an explicit removal phase: '+e.path)
   else if(e.removeByPhase<=completedPhase)add('LEGACY_EXPIRED','Legacy script was due for removal by completed phase '+e.removeByPhase+': '+e.path)
   if(!actual.includes(e.path))add('STALE_LEGACY_REGISTRATION','Remove retired legacy registration: '+e.path)
   if(!rootScripts.includes(e.path))add('MISSING_RUNTIME_SOURCE','Registered legacy script is missing: '+e.path)
 }
 for(const name of [...vendors,entry].filter(Boolean))if(!actual.includes(name))add('MISSING_RUNTIME_SCRIPT','Registered runtime script is not loaded: '+name)
 if(entry&&actual.at(-1)!==entry)add('NATIVE_ENTRY_ORDER','The registered native entry must follow the bounded legacy chain.')
 if(actual.filter(x=>expected.includes(x)).join('|')!==expected.join('|'))add('LEGACY_LOAD_ORDER','Unreviewed change to the registered legacy script order.')
 for(const name of rootScripts)if(!expected.includes(name))add('UNTRACKED_CLASSIC_SOURCE','Root application script must be registered legacy or migrated: '+name)
 for(const e of pending){
   if(!Number.isInteger(e.removeByPhase)||e.removeByPhase<1||e.removeByPhase>6||!e.reason||!expected.includes(e.legacySource))add('PENDING_INTEGRATION','Invalid or stale bounded integration exception: '+e.module)
   else if(e.removeByPhase<=completedPhase)add('INTEGRATION_EXPIRED','Integration was due by completed phase '+e.removeByPhase+': '+e.module)
 }
 const bridgeIds=new Set(),bridgeEvents=new Set()
 for(const e of bridges){
   if(!e.id||bridgeIds.has(e.id)||!e.event||bridgeEvents.has(e.event)||e.module!==entry||
     !expected.includes(e.legacySource)||!Array.isArray(e.callers)||!e.callers.length||e.callers.some(name=>!expected.includes(name))||
     !e.callers.includes(e.legacySource)||!e.reason||!Number.isInteger(e.removeByPhase)||e.removeByPhase<1||e.removeByPhase>6)add('BAD_BRIDGE','Invalid or unbounded legacy bridge: '+e.id)
   else if(e.removeByPhase<=completedPhase)add('BRIDGE_EXPIRED','Legacy bridge was due by completed phase '+e.removeByPhase+': '+e.id)
   bridgeIds.add(e.id);bridgeEvents.add(e.event)
 }
 if(requireComplete&&(legacy.length||pending.length||bridges.length||!entry))add('MIGRATION_INCOMPLETE','Final conformance requires one native entry and no legacy scripts, bridges or pending integrations.')
 return {legacyScripts:legacy.length,pendingIntegrations:pending.length,bridges:bridges.length,issues}
}

function readSources(root){
 const out=new Map()
 function walk(dir){
   if(!fs.existsSync(dir))return
   for(const entry of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
     const full=path.join(dir,entry.name)
     if(entry.isSymbolicLink())throw Error('First-party module tree must not contain symlinks: '+full)
     if(entry.isDirectory())walk(full)
     else if(/\.(js|mjs|cjs|ts|jsx|tsx)$/i.test(entry.name)){
       out.set(path.relative(root,full).replaceAll(path.sep,'/'),fs.readFileSync(full,'utf8'))
     }
   }
 }
 walk(path.join(root,'src'))
 return out
}

export function reachableModules(entry,edges){
 const reached=new Set(),next=[entry]
 while(next.length){
   const file=next.pop()
   if(reached.has(file))continue
   reached.add(file)
   for(const edge of edges)if(edge.from===file)next.push(edge.to)
 }
 return reached
}

// Exact-case, relative static assets only. The manifest deliberately excludes
// development tools, test sources, Markdown and arbitrary filesystem paths.
export function checkRuntimeAssets(root,assets,html,policy){
 const issues=[],set=new Set()
 const add=(code,file,message)=>issues.push({code,file,line:0,message})
 function existsExact(file){
   let parent=root
   for(const part of file.split('/')){
     const entry=fs.existsSync(parent)&&fs.readdirSync(parent,{withFileTypes:true}).find(e=>e.name===part)
     if(!entry||entry.isSymbolicLink())return false
     parent=path.join(parent,part)
   }
   return fs.statSync(parent).isFile()
 }
 for(const file of assets){
   if(typeof file!=='string'||!(/^(?:index\.html|[^/]+\.(?:css|svg|schema\.json)|math\/[\w.-]+\.(?:js|css|woff2|txt)|examples\/[\w.-]+\.(?:json))$/.test(file))||file.includes('..')){
     add('INVALID_RUNTIME_ASSET',String(file),'Asset must be a permitted static release path.');continue
   }
   if(set.has(file))add('DUPLICATE_RUNTIME_ASSET',file,'Duplicate manifest path.')
   set.add(file)
   if(!existsExact(file))add('MISSING_RUNTIME_SOURCE',file,'Asset missing, wrong case or symlinked.')
 }
 for(const required of ['index.html',...(policy.vendorScripts||[])])if(!set.has(required))add('MISSING_RUNTIME_ASSET',required,'Required asset absent from manifest.')
 function checkReference(raw,from){
   if(raw.startsWith('data:')||raw.startsWith('#'))return
   if(!raw||/^(?:[a-z]+:|\/)/i.test(raw)||/[?#\\]/.test(raw)){add('INVALID_ASSET_URL',from,'Asset URL must be relative to its served file: '+raw);return}
   const target=path.posix.normalize(path.posix.join(path.posix.dirname(from),raw))
   if(!set.has(target))add('MISSING_RUNTIME_ASSET',from,'Referenced asset absent from manifest: '+target)
 }
 for(const match of html.matchAll(/<(?:link|img)\b[^>]*?\b(?:href|src)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi))
   checkReference(match[1]||match[2]||match[3],'index.html')
 for(const file of set)if(file.endsWith('.css')&&existsExact(file))
   for(const match of fs.readFileSync(path.join(root,file),'utf8').matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/gi))
     checkReference(match[1]||match[2]||match[3],file)
 return {assets:set.size,issues}
}

export function checkProject(root,{localParser=false,completedPhase=0,requireComplete=false}={}){
 const adapter=loadParser({localParser}),read=file=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8'))
 const policy=read('tools/architecture/policy.json'),migration=read('tools/architecture/migration.json')
 const sources=readSources(root),architecture=checkArchitecture(sources,policy,adapter)
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8')
 const runtime=checkMigration({html,
   rootScripts:fs.readdirSync(root,{withFileTypes:true}).filter(e=>e.isFile()&&/\.(js|mjs)$/i.test(e.name)).map(e=>e.name),
   policy,migration,completedPhase,requireComplete})
 const issues=[...architecture.issues,...runtime.issues]
 // Phase 4 retire the legacy committed binding even while the remaining
 // classic presentation adapters are registered until Phase 5.
 for(const {path:file} of migration.legacyRuntimeScripts||[]){
   const full=path.join(root,file)
   if(fs.existsSync(full))issues.push(...checkClassicDocumentOwnership(file,fs.readFileSync(full,'utf8'),adapter))
 }
 for(const pending of migration.pendingIntegrations||[])if(!sources.has(pending.module))issues.push({code:'MISSING_PENDING_SOURCE',file:pending.module,line:0,message:'Registered pending module does not exist.'})
 const entry=policy.moduleEntry,reached=reachableModules(entry,architecture.edges)
 if(!sources.has(entry))issues.push({code:'MISSING_NATIVE_ENTRY',file:String(entry),line:0,message:'Registered native module entry is absent.'})
 for(const file of sources.keys())if(!reached.has(file)&&!(migration.pendingIntegrations||[]).some(e=>e.module===file))issues.push({code:'UNREACHABLE_MODULE',file,line:0,message:'Unreachable first-party module; integrate it or register a bounded pending integration.'})
 for(const bridge of migration.bridges||[]){
   const classic=path.join(root,bridge.legacySource)
   if(!sources.get(bridge.module)?.includes(bridge.event)||!fs.existsSync(classic)||!fs.readFileSync(classic,'utf8').includes(bridge.event))issues.push({code:'STALE_BRIDGE',file:bridge.module,line:0,message:'Registered bridge event missing from one endpoint: '+bridge.id})
 }
 const assets=checkRuntimeAssets(root,read('tools/architecture/runtime-assets.json'),html,policy)
 issues.push(...assets.issues)
 if((requireComplete||completedPhase>0)&&adapter.provisional)issues.push({code:'PROVISIONAL_PARSER',file:'tools/architecture/parser.mjs',line:0,message:'Phase acceptance requires the pinned project parser.'})
 return {parser:adapter.name,provisional:adapter.provisional,migratedModules:architecture.modules,dependencyEdges:architecture.edges.length,
   moduleEntry:entry,staticAssets:assets.assets,legacyScripts:runtime.legacyScripts,pendingIntegrations:runtime.pendingIntegrations,bridges:runtime.bridges,issues}
}

// A narrow syntax guard for the retiring classic presentation chain. It is
// not a general alias analysis: immutable application snapshots and browser
// transaction tests enforce the actual boundary, including indirect writes.
export function checkClassicDocumentOwnership(file,source,adapter){
 const issues=[],add=(code,p,message)=>issues.push({code,file,line:p.node.loc?.start.line??0,message})
 let tree
 try{tree=adapter.parse(source,file)}catch(error){return [{code:'CLASSIC_PARSE_ERROR',file,line:0,message:error.message}]}
 function committed(node,scope,seen=new Set()){
   if(!node)return false
   if(member(node))return committed(node.object,scope,seen)
   if(node.type==='CallExpression'){
     if(node.callee.type!=='Identifier'||node.callee.name!=='currentProject')return false
     const b=scope.getBinding('currentProject');return !b||b.scope.path.isProgram()
   }
   if(node.type==='Identifier'){
     const b=scope.getBinding(node.name)
     if(b?.path.isVariableDeclarator()&&!seen.has(b)){seen.add(b);return committed(b.path.node.init,b.path.scope,seen)}
   }
   return false
 }
 function write(p,node){if(committed(node,p.scope))add('COMMITTED_SNAPSHOT_WRITE',p,'Committed document snapshots are read-only; use a private transaction draft.')}
 adapter.traverse(tree,{
   Identifier(p){
     if(p.node.name==='doc'&&(p.isReferencedIdentifier()||p.isBindingIdentifier())&&(!p.scope.getBinding('doc')||p.scope.getBinding('doc').scope.path.isProgram()))add('LEGACY_DOCUMENT_BINDING',p,'The legacy global doc binding has been retired.')
   },
   MemberExpression(p){if(memberName(p.node)==='doc'&&['window','globalThis','self'].includes(p.node.object?.name)&&!p.scope.getBinding(p.node.object.name))add('LEGACY_DOCUMENT_BINDING',p,'Do not access a writable global document alias.')},
   AssignmentExpression(p){write(p,p.node.left)},UpdateExpression(p){write(p,p.node.argument)},
   UnaryExpression(p){if(p.node.operator==='delete')write(p,p.node.argument)},
   CallExpression(p){const callee=p.node.callee;if(member(callee)&&mutators.has(memberName(callee)))write(p,callee.object);else if(member(callee)&&callee.object?.name==='Object'&&objectMutators.has(memberName(callee)))write(p,p.node.arguments[0])}
 })
 return issues
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 try{
   const args=process.argv.slice(2)
   if(args.some(a=>!['--local-parser','--require-complete'].includes(a)&&!/^--completed-phase=[1-6]$/.test(a)))throw Error('Usage: node tools/architecture/check.mjs [--local-parser] [--completed-phase=1..6] [--require-complete]')
   const phases=args.filter(a=>a.startsWith('--completed-phase='))
   if(phases.length>1)throw Error('Specify one completed phase.')
   const root=fileURLToPath(new URL('../../',import.meta.url))
   const completedPhase=phases.length?Number(phases[0].at(-1)):0
   const result=checkProject(root,{localParser:args.includes('--local-parser'),completedPhase,requireComplete:args.includes('--require-complete')||completedPhase===6})
   console.log(JSON.stringify(result,null,2))
   if(result.issues.length)process.exitCode=1
 }catch(error){console.error(error.message);process.exitCode=1}
}
