'use strict';
const $=(q,n=document)=>n.querySelector(q), all=(q,n=document)=>[...n.querySelectorAll(q)]
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const uid=()=> 'u'+crypto.randomUUID(), copy=structuredClone, sum=a=>a.reduce((x,y)=>x+y,0)
const types={
 formula:{latex:'V=IR',display:false,description:'',variables:'',conditions:''},
 text:{text:'Text'},definition:{text:'Definition'},procedure:{steps:['First step','Next step']},
 graph:{curves:['sin(x)'],points:[],stem:false,grid:true,xMin:-6,xMax:6,yMin:-2,yMax:2,xLabel:'t',yLabel:'x(t)',annotation:'',ratio:2},
 diagram:{src:'',caption:'',ratio:2,crop:false},image:{src:'',caption:'',ratio:2,crop:false},
 table:{title:'',example:'',headers:['Symbol','Unit'],rows:[['$V$','Volt']],widths:[]},
 example:{problem:'Find current',given:'10 V, 2 Ω',formulas:'$I=V/R$',calculations:'10/2',answer:'5 A'},
 warning:{text:'Common mistake'},condition:{text:'Applies when…'},variables:{definitions:['$F_s$: sampling frequency']},subheading:{text:'Section'},divider:{}}
const base={font:'Arial',body:6,minimum:6,formula:6,heading:8,line:1.22,paragraph:1,padding:5,gap:6,spacing:4,border:1,borderStyle:'solid',edge:'#64748b',header:'#dce8f3',background:'#ffffff',ink:'#15283c',graphColor:'#007a72',cell:2,names:true,align:'left',scale:1}
const page=()=>({id:uid(),title:'Page',style:{},boxes:[]})
const fresh=()=>({documentId:uid(),version:1,title:'Untitled cheatsheet',subject:'',width:8.5,height:11,margins:[.1,.1,.1,.1],even:null,duplex:false,style:{...base},pages:[page()],mode:'Balanced'})
const rect=(w,h)=>({id:uid(),x:0,y:0,w,h,style:{},overlap:true,locked:false})
const box=()=>({...rect(340,152),title:'New topic',elements:[],resize:'Preserve'})
const element=type=>({...rect(150,30),data:{type,name:'',...copy(types[type])}})
let doc=fresh(),selection=[],zoom=.85,heat=false,sensitivity=4,grid=false,snap=true
const boxes=()=>doc.pages.flatMap(p=>p.boxes), objects=()=>doc.pages.flatMap(p=>[p,...p.boxes.flatMap(b=>[b,...b.elements])])
const find=id=>objects().find(o=>o.id===id), selected=()=>find(selection[0]), parent=o=>o?.data?boxes().find(b=>b.elements.includes(o)):o?.elements?doc.pages.find(p=>p.boxes.includes(o)):null
const currentBox=()=>selected()?.data?parent(selected()):selected()?.elements?selected():null
const currentPage=()=>parent(currentBox())|| (selected()?.boxes?selected():doc.pages[0])
const style=o=>Object.assign({},o?style(parent(o)):doc.style,o?.style)
const locked=o=>o&&(o.locked||locked(parent(o)))
const safe=p=>{let [t,r,b,l]=(doc.pages.indexOf(p)%2&&doc.even||doc.margins).map(x=>96*x);return {x:l,y:t,w:doc.width*96-l-r,h:doc.height*96-t-b}}
const validId=/^[a-zA-Z][\w-]{0,99}$/
function check(ok,msg){if(!ok)throw Error(msg)}
const requiredFields=['latex','steps','text','definitions','rows','problem','src']
function importSchema(){
 const id={type:'string',pattern:validId.source}
 const record=(properties,required)=>({type:'object',properties,required})
 let oneOf=Object.entries(types).map(([type,fields])=>{
 let props={id,type:{const:type},name:{type:'string'}}
 for(let [k,v] of Object.entries(fields)){
 props[k]=Array.isArray(v)?{type:'array',items:k==='points'?{type:'array',minItems:2,maxItems:2,items:{type:'number'}}:k==='rows'?{type:'array',items:{type:'string'}}:{type:k==='widths'?'number':'string'}}:{type:typeof v}
 }
 let item=record(props,['type',...Object.keys(fields).filter(k=>requiredFields.includes(k))])
 if(type==='graph')item.anyOf=['curves','points'].map(k=>({required:[k],properties:{[k]:{minItems:1}}}))
 return item
 })
 let topic=record({id,title:{type:'string',minLength:1},elements:{type:'array',items:{oneOf}}},['title','elements'])
 return {$schema:'https://json-schema.org/draft/2020-12/schema',...record({schemaVersion:{const:'1.0'},document:record({title:{type:'string'},subject:{type:'string'},requestedPages:{type:'integer',minimum:1,maximum:100},duplex:{type:'boolean'},importMode:{enum:['append','new','fill','update']}},[]),topics:{type:'array',minItems:1,items:topic}},['schemaVersion','topics'])}
}
function validateData(d){
 check(d&&typeof d.type==='string'&&Object.hasOwn(types,d.type),'Unsupported type '+d?.type)
 check(d.name===undefined||typeof d.name==='string','Invalid element name')
 for(let [k,v] of Object.entries(types[d.type])){
 if(d[k]===undefined){check(!requiredFields.includes(k),'Missing '+k);continue}
 check(Array.isArray(v)?Array.isArray(d[k]):typeof d[k]===typeof v,'Invalid '+k)
 if(Array.isArray(v))check(d[k].every(x=>k==='points'?Array.isArray(x)&&x.length===2&&x.every(Number.isFinite):k==='rows'?Array.isArray(x)&&x.every(c=>typeof c==='string'):k==='widths'?Number.isFinite(x):typeof x==='string'),'Invalid '+k+' entries')
 }
 if(d.src)check(/^data:image\/(png|jpe?g|svg\+xml|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(d.src),'Use embedded image data')
 if(d.ratio!==undefined)check(d.ratio>=.1&&d.ratio<=30,'Invalid aspect ratio')
 if(d.type==='graph')check(d.curves?.length||d.points?.length,'Supply curves or points')
}
const example={schemaVersion:'1.0',document:{title:'Circuit analysis',requestedPages:1},topics:[{id:'laws',title:'Circuit laws',elements:[{id:'ohm',type:'formula',name:"Ohm’s Law",latex:'V=IR'},{id:'kcl',type:'formula',name:'Kirchhoff’s Current Law',latex:'\\sum I_{in}=\\sum I_{out}'},{id:'kvl',type:'formula',name:'Loop voltage law',latex:'\\sum V=0'}]}]}
function imported(d){
 let defaults=copy(types[d.type])
 if(d.type==='example')Object.assign(defaults,{given:'',formulas:'',calculations:'',answer:''})
 if(d.type==='table')defaults.headers=[]
 if(d.type==='graph')defaults.curves=[]
 return {...defaults,name:'',...d}
}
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
const targetCount=()=>doc.targetPages??doc.pages.length
const excess=()=>doc.pages.length-targetCount()
const pageSummary=()=>excess()?targetCount()+' target + '+excess()+' placeholder'+(excess()===1?'':'s'):doc.pages.length+' pages'
const pageLabel=p=>(doc.pages.indexOf(p)>=targetCount()?'Placeholder '+(doc.pages.indexOf(p)-targetCount()+1)+' · ':'')+p.title
function checkLayout(v){
 if(!v)return
 if(v.columns!==undefined)check(Number.isInteger(v.columns)&&v.columns>=0&&v.columns<=32,'Invalid page columns')
 if(v.inside!==undefined)check([0,1,2,3].includes(v.inside),'Invalid internal columns')
 if(v.columnGap!==undefined)check(Number.isFinite(v.columnGap)&&v.columnGap>=0,'Invalid column gap')
}
function checkProject(a){
 if(a.adjustments)check(['text','formula'].every(k=>Number.isFinite(a.adjustments[k])),'Invalid type adjustment')
 if(a.documentId!==undefined)check(validId.test(a.documentId),'Invalid document ID')
 checkLayout(a.layout)
 const groupIds=new Set()
 for(const g of a.groups||[]){
 check(typeof g.title==='string'&&validId.test(g.id)&&!groupIds.has(g.id),'Invalid group '+g.id)
 groupIds.add(g.id);checkLayout(g.layout)
 if(g.divider)check(/^#[0-9a-f]{6}$/i.test(g.divider.color||'#223e56')&&['offset','weight','inset'].every(k=>g.divider[k]===undefined||Number.isFinite(g.divider[k])),'Invalid divider')
 check(a.pages.flatMap(p=>p.boxes).filter(b=>b.groupId===g.id&&b.foundation).length<=1,'Multiple foundations for '+g.title)
 }
 if(a.view)check([2,4,8,16].includes(a.view.sensitivity)&&typeof a.view.grid==='boolean'&&typeof a.view.snap==='boolean','Invalid grid preferences')
 if(a.targetPages!==undefined)check(Number.isInteger(a.targetPages)&&a.targetPages>=1&&a.targetPages<=a.pages.length,'Invalid page target')
 check(a.version===1&&a.pages?.length&&[a.width,a.height].every(n=>Number.isFinite(n)&&n>=2&&n<=50),'Invalid project version or size')
 for(let m of [a.margins,a.even||a.margins])check(m.length===4&&m.every(n=>Number.isFinite(n)&&n>=0)&&m[0]+m[2]<a.height-.5&&m[1]+m[3]<a.width-.5,'Margins leave insufficient space')
 if(a.numbers)check(['Top left','Top right','Bottom left','Bottom right'].includes(a.numbers.corner)&&['1','1/4','Page 1','Page 1 of 4'].includes(a.numbers.format)&&Number.isInteger(a.numbers.start)&&Number.isFinite(a.numbers.size)&&Number.isFinite(a.numbers.offset),'Invalid page numbering')
 for(let [key,v] of Object.entries(a.style))check(Object.hasOwn(base,key)&&typeof v===typeof base[key]&&(typeof v!=='string'||/^[#\w ,.-]+$/.test(v)),'Invalid document style')
 let ids=new Set(groupIds)
 for(let p of a.pages)for(let drawing of p.ink||[]){
 check(validId.test(drawing.id)&&/^#[\da-f]{6}$/i.test(drawing.color)&&Number.isFinite(drawing.weight)&&drawing.points?.length&&drawing.points.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(Number.isFinite)),'Invalid drawing')
 }
 for(let p of a.pages)for(let o of [p,...p.boxes.flatMap(b=>[b,...b.elements])]){
 checkLayout(o.layout)
 if(o!==p)o.overlap??=true
 if(o.groupId)check(groupIds.has(o.groupId),'Unknown group '+o.groupId)
 check(typeof o.id==='string'&&validId.test(o.id)&&!ids.has(o.id),'Invalid project ID');ids.add(o.id)
 if(o!==p)check([o.x,o.y,o.w,o.h].every(Number.isFinite)&&o.w>0&&o.h>0,'Invalid geometry')
 check(Array.isArray(o.boxes)+Array.isArray(o.elements)+!!o.data===1,'Invalid project hierarchy')
 if(o.section!==undefined)check(typeof o.section==='string','Invalid section')
 if(o.data){validateData(o.data);for(const [k,v] of Object.entries(imported(o.data)))if(!(k in o.data))o.data[k]=v}
 else check(typeof o.title==='string','Missing title')
 for(let [k,v] of Object.entries(o.style))check(Object.hasOwn(base,k)&&typeof v===typeof base[k]&&(typeof v!=='string'||/^[#\w ,.-]+$/.test(v)),'Invalid style '+k)
 }
 return a
}
