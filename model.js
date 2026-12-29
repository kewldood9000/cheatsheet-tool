'use strict';
const $=(q,n=document)=>n.querySelector(q), all=(q,n=document)=>[...n.querySelectorAll(q)]
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const uid=()=> 'u'+crypto.randomUUID(), copy=structuredClone, sum=a=>a.reduce((x,y)=>x+y,0)
// Transitional classic bindings. Native policy is initialized once by bootstrap.
let doc,selection=[],zoom=.85,heat=false,sensitivity=4,grid=false,snap=true
const [types,base,layoutDefaults,validId,page,fresh,box,element,boxes,objects,find,parent,style,locked,safe,targetCount,excess,groupFor,layoutOf,siblings,selectionScope,importSchema,validateData,imported,checkLayout,checkProject]=(()=>{
 let api
 const types={},base={},layoutDefaults={}
 const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value)}return value}
 document.addEventListener('cheatsheet:document-ready',event=>{
  api=event.detail
  freeze(Object.assign(types,api.contentTypes()))
  freeze(Object.assign(base,api.baseStyle()))
  freeze(Object.assign(layoutDefaults,api.layoutDefaults))
  doc=api.fresh(uid)
 },{once:true})
 const validId=Object.freeze({test:value=>api.isValidId(value),get source(){return api.identifierPattern}})
 return [types,base,layoutDefaults,validId,
  ()=>api.page(uid),()=>api.fresh(uid),()=>api.box(uid),type=>api.element(uid,type),
  ()=>api.boxes(doc),()=>api.objects(doc),id=>api.find(doc,id),o=>api.parent(doc,o),
  (o,project=doc)=>api.style(project,o),(o,project=doc)=>api.locked(project,o),p=>api.safe(doc,p),()=>api.targetCount(doc),()=>api.excess(doc),
  b=>api.groupFor(doc,b),o=>api.layoutOf(doc,o),o=>api.siblings(doc,o),
  ()=>{
   const {kind,targets,page}=api.resolveSelection(doc,selection),o=targets[0],multi=targets.length>1
 const label=kind==='document'?'Document':kind==='missing'?'Unavailable':multi?targets.length+' selected':kind==='page'?'Page '+(doc.pages.indexOf(o)+1):(o.data?.type||kind)+' · '+(o.title||o.data?.name||parent(o).title)
   return {kind,label,targets,page}
  },
  ()=>api.importSchema(),d=>api.validateData(d),d=>api.imported(d),v=>api.checkLayout(v),a=>api.normalizeProjectDraft(a)]
})()
const selected=()=>find(selection[0])
const currentBox=()=>selected()?.data?parent(selected()):selected()?.elements?selected():null
const currentPage=()=>parent(currentBox())|| (selected()?.boxes?selected():doc.pages[0])
function check(ok,msg){if(!ok)throw Error(msg)}
const example={schemaVersion:'1.0',document:{title:'Circuit analysis',requestedPages:1},topics:[{id:'laws',title:'Circuit laws',elements:[{id:'ohm',type:'formula',name:"Ohm’s Law",latex:'V=IR'},{id:'kcl',type:'formula',name:'Kirchhoff’s Current Law',latex:'\\sum I_{in}=\\sum I_{out}'},{id:'kvl',type:'formula',name:'Loop voltage law',latex:'\\sum V=0'}]}]}
function parse(raw){
 let a=raw.trim().startsWith('{')?JSON.parse(raw):markdown(raw),ids=new Set()
 if(a.schemaVersion==='2.0')return validateV2(a)
 check(a.schemaVersion==='1.0'&&Array.isArray(a.topics)&&a.topics.length,'Expected schemaVersion 1.0 and topics')
 if(a.document!==undefined){
 check(a.document&&typeof a.document==='object'&&!Array.isArray(a.document),'Invalid document')
 for(let k of ['title','subject','duplex'])if(k in a.document)check(typeof a.document[k]===(k==='duplex'?'boolean':'string'),'Invalid document '+k)
 }
 let n=a.document?.requestedPages??1
 check(Number.isInteger(n)&&n>0&&n<=100,'Use 1–100 printable pages')
 for(let t of a.topics){
 check(typeof t.title==='string'&&t.title.trim()&&Array.isArray(t.elements),'Missing topic title or elements')
 for(let x of [t,...t.elements]){
 x.id??=uid();check(typeof x.id==='string'&&validId.test(x.id)&&!ids.has(x.id),'Invalid or duplicate ID '+x.id);ids.add(x.id)
 if(x!==t)validateData(x)
 }}
 return a
}
function markdown(raw){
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
 else throw Error('Unexpected line: '+line)
 }
 return {schemaVersion:'1.0',topics}
}
const pageSummary=()=>excess()?targetCount()+' target + '+excess()+' placeholder'+(excess()===1?'':'s'):doc.pages.length+' pages'
const pageLabel=p=>(doc.pages.indexOf(p)>=targetCount()?'Placeholder '+(doc.pages.indexOf(p)-targetCount()+1)+' · ':'')+p.title
