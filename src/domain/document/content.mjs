import {identifierPattern} from './identity.mjs'
import {guard} from '../shared/diagnostics.mjs'
const check=guard('content.validate')

const types={
 formula:{latex:'V=IR',display:false,description:'',variables:'',conditions:''},
 text:{text:'Text'},definition:{text:'Definition'},procedure:{steps:['First step','Next step']},
 graph:{curves:['sin(x)'],points:[],stem:false,grid:true,xMin:-6,xMax:6,yMin:-2,yMax:2,xLabel:'t',yLabel:'x(t)',annotation:'',ratio:2},
 diagram:{src:'',caption:'',ratio:2,crop:false},image:{src:'',caption:'',ratio:2,crop:false},
 table:{title:'',example:'',headers:['Symbol','Unit'],rows:[['$V$','Volt']],widths:[]},
 example:{problem:'Find current',given:'10 V, 2 Ω',formulas:'$I=V/R$',calculations:'10/2',answer:'5 A'},
 warning:{text:'Common mistake'},condition:{text:'Applies when…'},variables:{definitions:['$F_s$: sampling frequency']},subheading:{text:'Section'},divider:{}}
export function contentTypes(){return structuredClone(types)}
export function contentDefaults(type){return structuredClone(types[type])}
export const contentFieldNames=type=>[...Object.keys(types[type]||{}),...(type==='graph'?['labelPoints']:[])]
export function dataFields(d){
 check(d&&Object.hasOwn(types,d.type),'INVALID_SCHEMA','Unknown element type')
 return Object.fromEntries(['type','name',...contentFieldNames(d.type)].filter(k=>Object.hasOwn(d,k)).map(k=>[k,d[k]]))
}
const requiredFields=['latex','steps','text','definitions','rows','problem','src']
export function importSchema(){
 const id={type:'string',pattern:identifierPattern}
 const record=(properties,required)=>({type:'object',properties,required})
 let oneOf=Object.entries(types).map(([type,fields])=>{
 let props={id,type:{const:type},name:{type:'string'}}
 for(let [k,v] of Object.entries(fields)){
 props[k]=Array.isArray(v)?{type:'array',items:k==='points'?{type:'array',minItems:2,maxItems:2,items:{type:'number'}}:k==='rows'?{type:'array',items:{type:'string'}}:{type:k==='widths'?'number':'string'}}:{type:typeof v}
 }
 let item=record(props,['type',...Object.keys(fields).filter(k=>requiredFields.includes(k))])
 if(type==='graph'){item.anyOf=['curves','points'].map(k=>({required:[k],properties:{[k]:{minItems:1}}}));props.labelPoints={type:'number',exclusiveMinimum:0,maximum:100}}
 return item
 })
 let topic=record({id,title:{type:'string',minLength:1},elements:{type:'array',items:{oneOf}}},['title','elements'])
 return {$schema:'https://json-schema.org/draft/2020-12/schema',...record({schemaVersion:{const:'1.0'},document:record({title:{type:'string'},subject:{type:'string'},requestedPages:{type:'integer',minimum:1,maximum:100},duplex:{type:'boolean'},importMode:{enum:['append','new','fill','update']}},[]),topics:{type:'array',minItems:1,items:topic}},['schemaVersion','topics'])}
}
export function validateData(d){
 check(d&&typeof d.type==='string'&&Object.hasOwn(types,d.type),'INVALID_SCHEMA','Unsupported type '+d?.type)
 check(d.name===undefined||typeof d.name==='string','INVALID_INPUT','Invalid element name')
 for(let [k,v] of Object.entries(types[d.type])){
 if(d[k]===undefined){check(!requiredFields.includes(k),'INVALID_SCHEMA','Missing '+k);continue}
 check(Array.isArray(v)?Array.isArray(d[k]):typeof d[k]===typeof v,'INVALID_SCHEMA','Invalid '+k)
 if(Array.isArray(v))check(d[k].every(x=>k==='points'?Array.isArray(x)&&x.length===2&&x.every(Number.isFinite):k==='rows'?Array.isArray(x)&&x.every(c=>typeof c==='string'):k==='widths'?Number.isFinite(x):typeof x==='string'),'INVALID_SCHEMA','Invalid '+k+' entries')
 }
 if(d.src)check(/^data:image\/(png|jpe?g|svg\+xml|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(d.src),'INVALID_INPUT','Use embedded image data')
 if(d.ratio!==undefined)check(d.ratio>=.1&&d.ratio<=30,'INVALID_INPUT','Invalid aspect ratio')
 if(d.type==='graph'){
  check(d.curves?.length||d.points?.length,'INVALID_INPUT','Supply curves or points')
  check(d.labelPoints===undefined||Number.isFinite(d.labelPoints)&&d.labelPoints>0&&d.labelPoints<=100,'INVALID_INPUT','Invalid graph label size',{constraint:'graph-label-points'})
 }
}
export function imported(d){
 let defaults=structuredClone(types[d.type])
 if(d.type==='example')Object.assign(defaults,{given:'',formulas:'',calculations:'',answer:''})
 if(d.type==='table')defaults.headers=[]
 if(d.type==='graph')defaults.curves=[]
 return {...defaults,name:'',...d}
}
