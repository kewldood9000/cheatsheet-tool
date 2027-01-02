import {importSchema,validateData,dataFields} from './content.mjs'
import {identifierPattern} from './identity.mjs'
import {baseStyle} from './defaults.mjs'
import {boxes,objects,parent,targetCount} from './queries.mjs'
import {adjustment} from '../typography/points.mjs'
import {guard} from '../shared/diagnostics.mjs'
import {academicMethodIdPattern,hasLogicalFields,logicalFields,validateHierarchy} from './hierarchy.mjs'
const check=guard('grouped.decode')
export const isGrouped=a=>['2.0','2.1'].includes(a?.schemaVersion)

export function schema2(version='2.0'){
 check(['2.0','2.1'].includes(version),'INVALID_SCHEMA','Unsupported grouped schema')
 const old=importSchema(),num={type:'number'},positive={type:'number',exclusiveMinimum:0},str={type:'string'},bool={type:'boolean'},integer={type:'integer',minimum:1,maximum:100}
 const record=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false})
 const id={type:'string',pattern:identifierPattern},arr=items=>({type:'array',items})
 const layout=record({inside:{enum:[0,1,2,3]},columns:{type:'integer',minimum:0,maximum:32},columnGap:{...num,minimum:0},behavior:{enum:['Flexible','Strict']},span:bool,balance:{enum:['Even','Sequential']},order:{enum:['Auto','Horizontal','Vertical']},density:str,reduce:bool})
 const style=record(Object.fromEntries(Object.entries(baseStyle()).map(([k,v])=>[k,typeof v==='number'?(['heading','scale','formula','body','line'].includes(k)?positive:{...num,minimum:0}):{type:typeof v}])))
 const geometry={id,x:num,y:num,w:positive,h:positive,manual:bool,positionLock:bool,sizeLock:bool,locked:bool,style:{$ref:'#/$defs/style'}}
 const elements=old.properties.topics.items.properties.elements.items.oneOf
 for(const item of elements){
 Object.assign(item.properties,geometry,{vertical:{enum:['top','middle','bottom']}})
 if(item.properties.type.const==='formula')Object.assign(item.properties,{role:{enum:['main','supporting']},boxed:bool})
 if(item.properties.type.const==='graph'&&version==='2.0')delete item.properties.labelPoints
 item.required.push('id');item.additionalProperties=false
 }
 const boxSpec=record({...geometry,title:str,label:str,page:integer,foundation:bool,layout,resize:{enum:['Preserve','Scale','Reflow','Repack']},elements:arr({oneOf:elements})},['id','title','elements'])
 const divider=record({visible:bool,weight:positive,color:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'},outline:bool,offset:num,inset:{...num,minimum:0}})
 const group=record({id,title:str,reference:str,order:num,preferredPage:integer,layout,divider,boxes:arr(boxSpec)},['id','title','boxes'])
 if(version==='2.1'){
  const academic={methodIds:{...arr({type:'string',pattern:academicMethodIdPattern}),uniqueItems:true},helperRefs:arr(record({targetId:id,label:str,unresolved:{const:true}},['targetId']))}
  Object.assign(group.properties,academic,{parentId:id,locked:bool,label:str,presentation:record({headingVisible:bool,borderVisible:bool,compact:bool})})
  Object.assign(boxSpec.properties,academic,{logicalOrder:num})
  for(const e of elements)Object.assign(e.properties,academic)
 }
 const document=record({title:str,subject:str,requestedPages:integer,importMode:{enum:['new','append','fill','update']},width:{...num,minimum:2,maximum:50},height:{...num,minimum:2,maximum:50},margins:{...arr({...num,minimum:0}),minItems:4,maxItems:4},layout,style,adjustments:record({text:num,formula:num},['text','formula'])})
 return { $schema:old.$schema,$defs:{style},...record({schemaVersion:{const:version},document,groups:{...arr(group),minItems:1}},['schemaVersion','groups'])}
}
export function validateV2(a){
 check(isGrouped(a),'INVALID_SCHEMA','Unsupported grouped schema')
 const ids=new Set(),schema=schema2(a.schemaVersion)
 function visit(v,s,path){
 const fail=msg=>check(false,'INVALID_SCHEMA',path+' '+msg)
 if(s.$ref)return visit(v,schema.$defs.style,path)
 if(s.oneOf){const match=s.oneOf.find(t=>t.properties.type.const===v?.type);if(!match)fail('unsupported type');return visit(v,match,path)}
 if(s.enum&&!s.enum.includes(v))fail('expected '+s.enum.join(' / '))
 if('const' in s&&s.const!==v)fail('invalid value')
 if(s.type==='array'){
 if(!Array.isArray(v)||v.length<s.minItems||v.length>s.maxItems)fail('invalid array')
 v.forEach((x,i)=>visit(x,s.items,path+'['+i+']'))
 }else if(s.type==='object'){
 if(!v||typeof v!=='object'||Array.isArray(v))fail('expected object')
 for(const k of s.required||[])if(!Object.hasOwn(v,k))fail('missing '+k)
 for(const [k,x] of Object.entries(v)){
 if(!Object.hasOwn(s.properties,k))fail('unsupported field '+k)
 visit(x,s.properties[k],path+'.'+k)
 }
 if(v.id){if(ids.has(v.id))fail('duplicate ID '+v.id);ids.add(v.id)}
 if(v.type)validateData(v)
 }else if(s.type){
 if(s.type==='integer'?!Number.isInteger(v):typeof v!==s.type)fail('expected '+s.type)
 if(s.pattern&&!new RegExp(s.pattern).test(v)||v<s.minimum||v>s.maximum||v<=s.exclusiveMinimum||typeof v==='number'&&!Number.isFinite(v))fail('invalid value')
 }
 }
 visit(a,schema,'document')
 if(a.schemaVersion==='2.1'){
  // The same domain graph rules apply before placement. This projection has
  // no actual page geometry and cannot become a committed document.
  const groups=a.groups.map(({boxes,...g})=>g),topics=a.groups.flatMap(g=>g.boxes.map(b=>({...b,groupId:g.id})))
  validateHierarchy({groups,pages:[{id:null,boxes:topics}]})
 }
 return a
}

// Native project to grouped exchange DTO. Synthetic group IDs do not modify
// the project; the injected ID source handles collisions exactly as before.
function extractGeometry(o){
 const out={}
 for(const k of ['x','y','w','h','manual','locked','positionLock','sizeLock','style'])if(o[k]!==undefined)out[k]=o[k]
 return out
}
export function exportGrouped(project,uid,{coordinateFree=false}={}){
 const version=hasLogicalFields(project)||boxes(project).some(b=>b.elements.some(e=>e.data.type==='graph'&&e.data.labelPoints!==undefined))?'2.1':'2.0'
 const groups=structuredClone(project.groups||[]).map(g=>({...g,boxes:[]}))
 const used=new Set([...objects(project).map(o=>o.id),...groups.map(g=>g.id)])
 for(const b of boxes(project)){
  let g=groups.find(g=>g.id===b.groupId)
  if(!g){
   let id=('g_'+b.id).slice(0,100)
   let attempt=0
   while(used.has(id))id=uid?uid():('g_'+b.id).slice(0,90)+'_'+(++attempt)
   used.add(id);g={id,title:b.section||b.title,boxes:[]};groups.push(g)
  }
  g.boxes.push({...(!coordinateFree?extractGeometry(b):{}),id:b.id,title:b.title,label:b.label,foundation:!!b.foundation,...(!coordinateFree?{page:project.pages.indexOf(parent(project,b))+1}:{}),resize:b.resize,layout:b.layout,...logicalFields(b,'topic'),
   elements:b.elements.map(e=>({...(!coordinateFree?extractGeometry(e):{}),id:e.id,...dataFields(e.data),vertical:e.vertical,...(e.data.type==='formula'?{role:e.role,boxed:e.boxed}:{}),...logicalFields(e,'element')}))})
 }
 return validateV2(JSON.parse(JSON.stringify({schemaVersion:version,document:{title:project.title,subject:project.subject,requestedPages:targetCount(project),width:project.width,height:project.height,margins:project.margins,importMode:'new',style:project.style,layout:project.layout,adjustments:adjustment(project)},groups})))
}
