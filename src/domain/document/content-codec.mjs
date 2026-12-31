import {contentTypes,validateData} from './content.mjs'
import {isValidId} from './identity.mjs'
import {validateV2} from './grouped-codec.mjs'
import {guard,failure} from '../shared/diagnostics.mjs'
const check=guard('content.decode')

export function parseContent(raw,uid){
 let a
 try{a=raw.trim().startsWith('{')?JSON.parse(raw):markdown(raw)}catch(error){if(error instanceof SyntaxError)throw failure('INVALID_SCHEMA','content.decode',error.message);throw error}
 const ids=new Set()
 if(a.schemaVersion==='2.0')return validateV2(a)
 check(a.schemaVersion==='1.0'&&Array.isArray(a.topics)&&a.topics.length,'INVALID_SCHEMA','Expected schemaVersion 1.0 and topics')
 if(a.document!==undefined){
 check(a.document&&typeof a.document==='object'&&!Array.isArray(a.document),'INVALID_SCHEMA','Invalid document')
 for(let k of ['title','subject','duplex'])if(k in a.document)check(typeof a.document[k]===(k==='duplex'?'boolean':'string'),'INVALID_SCHEMA','Invalid document '+k)
 }
 let n=a.document?.requestedPages??1
 check(Number.isInteger(n)&&n>0&&n<=100,'INVALID_INPUT','Use 1–100 printable pages')
 for(let t of a.topics){
 check(typeof t.title==='string'&&t.title.trim()&&Array.isArray(t.elements),'INVALID_SCHEMA','Missing topic title or elements')
 for(let x of [t,...t.elements]){
 x.id??=uid();check(typeof x.id==='string'&&isValidId(x.id)&&!ids.has(x.id),'INVALID_ID','Invalid or duplicate ID '+x.id);ids.add(x.id)
 if(x!==t)validateData(x)
 }}
 return a
}
function markdown(raw){
 const types=contentTypes()
 let topics=[],t,d
 for(let line of raw.split(/\r?\n/)){
 if(!line.trim())continue
 let tag=line.match(/^\[(\w+)\]$/)
 if(line.startsWith('# ')){topics.push(t={title:line.slice(2),elements:[]});d=null}
 else if(tag&&t)t.elements.push(d={type:tag[1].toLowerCase()})
 else if(d&&/^Name: /.test(line))d.name=line.slice(6)
 else if(d&&/^Equation: /.test(line))d.latex=line.slice(10)
 else if(d?.type==='procedure'&&/^\d+\. /.test(line))(d.steps??=[]).push(line.replace(/^\d+\. /,''))
 else if(d&&Object.hasOwn(types,d.type)&&'text'in types[d.type])d.text=(d.text?d.text+'\n':'')+line
 else throw failure('INVALID_SCHEMA','content.decode','Unexpected line: '+line)
 }
 return {schemaVersion:'1.0',topics}
}
