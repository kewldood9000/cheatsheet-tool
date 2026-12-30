import {importSchema,validateData} from './content.mjs'
import {identifierPattern,check} from './identity.mjs'
import {baseStyle} from './defaults.mjs'

export function schema2(){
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
 item.required.push('id');item.additionalProperties=false
 }
 const boxSpec=record({...geometry,title:str,label:str,page:integer,foundation:bool,layout,resize:{enum:['Preserve','Scale','Reflow','Repack']},elements:arr({oneOf:elements})},['id','title','elements'])
 const divider=record({visible:bool,weight:positive,color:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'},outline:bool,offset:num,inset:{...num,minimum:0}})
 const group=record({id,title:str,reference:str,order:num,preferredPage:integer,layout,divider,boxes:arr(boxSpec)},['id','title','boxes'])
 const document=record({title:str,subject:str,requestedPages:integer,importMode:{enum:['new','append','fill','update']},width:{...num,minimum:2,maximum:50},height:{...num,minimum:2,maximum:50},margins:{...arr({...num,minimum:0}),minItems:4,maxItems:4},layout,style,adjustments:record({text:num,formula:num},['text','formula'])})
 return { $schema:old.$schema,$defs:{style},...record({schemaVersion:{const:'2.0'},document,groups:{...arr(group),minItems:1}},['schemaVersion','groups'])}
}
export function validateV2(a){
 const ids=new Set(),schema=schema2()
 function visit(v,s,path){
 const fail=msg=>check(false,path+' '+msg)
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
 return a
}
