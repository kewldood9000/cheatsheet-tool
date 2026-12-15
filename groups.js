'use strict'
const groupFor=b=>b?.groupId?doc.groups?.find(g=>g.id===b.groupId):null
const fixedGeometry=o=>o?.positionLock||o?.sizeLock||o?.manual
const groupDefaults={visible:true,weight:3,color:'#223e56',outline:false,offset:0,inset:0}
const engineeringExample={schemaVersion:'2.0',document:{title:'Operational amplifiers',subject:'Circuits',requestedPages:1,importMode:'new',width:8.5,height:11,margins:[.1,.1,.1,.1],layout:{columnGap:0}},
 groups:[{id:'amplifiers',title:'Op-Amps',reference:'A',order:1,preferredPage:1,divider:{visible:true,weight:4,color:'#24566b',outline:true},boxes:[
 {id:'overview',label:'A',title:'Op-Amps',foundation:true,page:1,x:12,y:12,w:440,h:175,style:{border:1,padding:4},elements:[
 {id:'symbols',type:'table',title:'Variables',headers:[],widths:[30,70],rows:[['$V_i$','Input voltage'],['$V_o$','Output voltage'],['$A_v$','Closed-loop gain']],example:'Gain is dimensionless.',x:0,y:0,w:182},
 {id:'method',type:'procedure',x:193,y:0,w:230,steps:['Check negative feedback and linear operation.','For an ideal amplifier set $V_+=V_-$ and both input currents to zero.','Apply KCL and check output limits.']},
 {id:'aim',type:'text',text:'Aim — determine the output voltage and verify linear operation.',x:0,y:107,w:420}]},
 {id:'inv',label:'A1',title:'Inverting',w:330,elements:[{id:'gain',type:'formula',latex:'A_v=-\\frac{R_f}{R_i}',role:'main',style:{formula:10}},{id:'out',type:'formula',latex:'V_o=A_v V_i',role:'supporting',style:{formula:7}},{id:'plot',type:'graph',curves:['-2*x'],xMin:-1,xMax:1,yMin:-2,yMax:2,ratio:4}]},
 {id:'noninv',label:'A2',title:'Non-inverting',w:225,elements:[{id:'plusGain',type:'formula',latex:'A_v=1+R_f/R_g',role:'main'},{id:'note',type:'text',text:'Use the divider from the output to ground to find the feedback voltage.'}]}
 ]}]}
function schema2(){
 const old=importSchema(),num={type:'number'},positive={type:'number',exclusiveMinimum:0},str={type:'string'},bool={type:'boolean'},integer={type:'integer',minimum:1,maximum:100}
 const record=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false})
 const id={type:'string',pattern:validId.source},arr=items=>({type:'array',items})
 const layout=record({inside:{enum:[0,1,2,3]},columns:{type:'integer',minimum:0,maximum:32},columnGap:{...num,minimum:0},behavior:{enum:['Flexible','Strict']},span:bool,balance:{enum:['Even','Sequential']},order:{enum:['Auto','Horizontal','Vertical']},density:str,reduce:bool})
 const style=record(Object.fromEntries(Object.entries(base).map(([k,v])=>[k,typeof v==='number'?(['heading','scale','formula','body','line'].includes(k)?positive:{...num,minimum:0}):{type:typeof v}])))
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
function validateV2(a){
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
function groupPrompt(){
 return 'Use schemaVersion "2.0". Use complete groups with nested boxes and elements, never a topics array for version 2.0. Legacy 1.0 topics still import. Structure: groups → boxes → elements. All IDs are unique stable strings, independent of visible reference and label. Place the foundation first, followed by related boxes in reading order. Use group.order for topic order and preferredPage as a preference. Omit geometry for flexible Auto-Pack and avoid locks unless placement must stay fixed. Manual overlap is allowed by default. Auto-Pack searches for a collision-free layout without reducing font sizes. Use at most one foundation:true per group. For Update by ID set document.importMode to "update", keep original nesting and IDs, include complete changed element data, omit untouched objects. New IDs add content. Document width, height and margins [top,right,bottom,left] in inches. Pages are 1-based. Geometry x,y,w,h in CSS px (96/in), top-left relative to paper for boxes and inner padded area for elements. Omit geometry for automatic packing. Use manual:true to preserve a layout in automatic passes, positionLock and sizeLock to protect geometry. Divider weight, inset and vertical offset in px. Style body, formula and heading in pt. style.align: left, center or right. Border, padding, cell and spacing in px. Set layout.inside to 0 for automatic or 1–3 for internal columns. Use columns=0 for automatic page columns. For example, a table and procedure can share a row. Give formulas sufficient width. Table widths are percentages. Images require embedded base64 data URIs. Preserve explicit breaks with LaTeX aligned environments. Use main or supporting role for formula prominence. Equations never auto-wrap. Use intentional aligned LaTeX for multiline equations. Table headers may be omitted, widths are percentages, title and example optional. Graph curves use explicit multiplication and x. Use the exact properties and required lists in this JSON Schema.\n'+JSON.stringify(schema2())
}
function extractGeometry(o){
 const out={}
 for(const k of ['x','y','w','h','manual','locked','positionLock','sizeLock','style'])if(o[k]!==undefined)out[k]=o[k]
 return out
}
function groupExport(){
 const groups=copy(doc.groups||[]).map(g=>({...g,boxes:[]}))
 const used=new Set([...objects().map(o=>o.id),...groups.map(g=>g.id)])
 for(const b of boxes()){
 let g=groups.find(g=>g.id===b.groupId)
 if(!g){
 let id=('g_'+b.id).slice(0,100)
 while(used.has(id))id=uid()
 used.add(id);g={id,title:b.section||b.title,boxes:[]};groups.push(g)
 }
 g.boxes.push({...extractGeometry(b),id:b.id,title:b.title,label:b.label,foundation:!!b.foundation,page:doc.pages.indexOf(parent(b))+1,resize:b.resize,layout:b.layout,
 elements:b.elements.map(e=>({...extractGeometry(e),id:e.id,...dataFields(e.data),vertical:e.vertical,...(e.data.type==='formula'?{role:e.role,boxed:e.boxed}:{})}))})
 }
 return validateV2(JSON.parse(JSON.stringify({schemaVersion:'2.0',document:{title:doc.title,subject:doc.subject,requestedPages:targetCount(),width:doc.width,height:doc.height,margins:doc.margins,importMode:'new',style:doc.style,layout:doc.layout,adjustments:adjustment()},groups})))
}
function setGeometry(o,input,existing){
 for(const k of ['x','y','w','h','manual','locked','positionLock','sizeLock','vertical','boxed','role','foundation','resize','label']){
 if(input[k]===undefined)continue
 if(existing&&(['x','y'].includes(k)&&o.positionLock||['w','h'].includes(k)&&o.sizeLock))check(input[k]===o[k],'Locked geometry '+o.id)
 o[k]=input[k]
 }
 if(input.style)Object.assign(o.style,input.style)
 if(input.layout)o.layout={...o.layout,...input.layout}
}
async function importGroups(a,mode){
 validateV2(a)
 check(['New document','Append','Update by ID'].includes(mode),'Choose New document, Append or Update by ID for groups.')
 const v=a.document||{},update=mode==='Update by ID'
 if(mode==='New document'){
 doc=fresh()
 for(const k of ['title','subject','width','height','margins','layout','adjustments'])if(v[k]!==undefined)doc[k]=copy(v[k])
 Object.assign(doc.style,v.style)
 doc.pages=Array.from({length:v.requestedPages||1},page)
 }
 doc.groups??=[]
 const freshBoxes=[],newElements=[],reserved=new Set([...objects(),...doc.groups].map(o=>o.id))
 function reserve(id){check(!reserved.has(id),'ID already in use or wrong parent: '+id);reserved.add(id)}
 const getPage=n=>{
 if(n>doc.pages.length)doc.targetPages??=doc.pages.length
 while(n>doc.pages.length)doc.pages.push(page())
 return doc.pages[n-1]
 }
 for(const {boxes:list,...spec} of [...a.groups].sort((a,b)=>(a.order||0)-(b.order||0))){
 let g=update&&doc.groups.find(t=>t.id===spec.id)
 if(!g){reserve(spec.id);g=copy(spec);doc.groups.push(g)}
 else{const divider={...g.divider,...spec.divider},layout={...g.layout,...spec.layout};Object.assign(g,spec,{divider,layout})}
 for(const input of list){
 let b=update&&find(input.id),existing=!!b
 if(b?.elements&&!b.groupId&&spec.id===('g_'+b.id).slice(0,100))b.groupId=spec.id
 if(b){
 check(b.elements&&b.groupId===g.id&&!locked(b),'Wrong group or locked box '+input.id)
 if(input.page&&parent(b)!==getPage(input.page)){
 check(!b.positionLock,'Page locked '+b.id);siblings(b).splice(siblings(b).indexOf(b),1);getPage(input.page).boxes.push(b)
 }
 }else{
 reserve(input.id)
 b={...box(),id:input.id,groupId:g.id}
 getPage(input.page||g.preferredPage||1).boxes.push(b)
 freshBoxes.push([b,input])
 }
 b.title=input.title;setGeometry(b,input,existing)
 for(const d of input.elements){
 let e=update&&find(d.id)
 if(e){
 check(e.data?.type===d.type&&parent(e)===b&&!locked(e),'Wrong parent, type or locked element '+d.id)
 Object.assign(e.data,dataFields(d));setGeometry(e,d,true)
 }else{
 reserve(d.id)
 e={...element(d.type),id:d.id,data:imported({...dataFields(d),id:d.id})}
 setGeometry(e,d,false);b.elements.push(e);newElements.push([b,e,d])
 }
 }
 }
 }
 checkProject(doc)
 draw();await ready()
 const added=new Set(freshBoxes.map(([b])=>b))
 for(const [b,input] of freshBoxes)if(!input.w)b.w=Math.min(safe(parent(b)).w,columnWidth(b,parent(b)))
 const waiting=new Set(newElements.map(([,e])=>e))
 for(const [b,e,d] of newElements.sort((a,b)=>Number(b[2].x!=null&&b[2].y!=null)-Number(a[2].x!=null&&a[2].y!=null))){
 const r=room(b),s=style(b),occupied=b.elements.filter(t=>!waiting.has(t))
 if(d.w===undefined)e.w=Math.max(1,r.w-e.x)
 if(d.h===undefined)e.h=measure(e,style(e)).h
 if(d.x===undefined||d.y===undefined){
 let loc=place(e,{x:e.x,y:e.y,w:r.w-e.x,h:1e6},occupied,s.spacing)
 if(loc){e.x=d.x??loc.x;e.y=d.y??loc.y}
 else e.y=d.y??Math.max(0,...occupied.map(t=>t.y+t.h+s.spacing))
 }
 waiting.delete(e)
 }
 for(const [b,input] of freshBoxes){
 if(!b.locked&&!fixedGeometry(b)&&input.w===undefined&&input.h===undefined&&input.elements.every(d=>d.x===undefined&&d.y===undefined&&d.w===undefined&&d.h===undefined&&!d.locked&&!fixedGeometry(d)))fit(b,'pack',false,b.w)
 if(input.h===undefined)b.h=room(b).extra+Math.max(4,...b.elements.map(e=>e.y+e.h))
 }
 for(const [b,input] of freshBoxes.sort((a,b)=>Number(b[1].x!=null&&b[1].y!=null)-Number(a[1].x!=null&&a[1].y!=null))){
 let p=parent(b)
 if(input.x===undefined||input.y===undefined){
 let loc
 for(const dest of input.page?[p]:[p,...doc.pages.filter(q=>q!==p)]){
 const a=safe(dest),x=input.x??a.x,y=input.y??a.y
 loc=place(b,{x,y,w:a.w+a.x-x,h:a.h+a.y-y},obstacles(dest,dest.boxes.filter(t=>!added.has(t))),style(b).gap)
 if(loc){if(dest!==p){p.boxes.splice(p.boxes.indexOf(b),1);dest.boxes.push(b)}break}
 }
 if(!loc&&!input.page&&b.h<=safe(p).h&&b.w<=safe(p).w){
 doc.targetPages??=doc.pages.length;const dest=page();doc.pages.push(dest);p.boxes.splice(p.boxes.indexOf(b),1);dest.boxes.push(b);p=dest
 }
 b.x=input.x??loc?.x??safe(p).x;b.y=input.y??loc?.y??safe(p).y
 }
 added.delete(b)
 }
 checkProject(doc)
}

function groupLabel(b){
 const g=groupFor(b)
 return [b.label||g?.reference,b.title].filter(Boolean).join(' · ')
}
function drawGroups(){
 for(const p of doc.pages)for(const g of doc.groups||[]){
 const members=p.boxes.filter(b=>b.groupId===g.id)
 if(!members.length)continue
 const r=bounds(members),d={...groupDefaults,...g.divider}
 function line(x,y,w,h,outline){
 const n=document.createElement('div');n.className='groupLine'
 n.style.cssText=pos({x,y,w,h})
 if(outline)n.style.border=d.weight+'px solid '+d.color
 else n.style.background=d.color
 node(p).append(n)
 }
 if(d.visible){
 // Draw only across occupied top edges, never through a neighboring group.
 for(const b of members){
 let spans=[[b.x,b.x+b.w]]
 for(const t of members.filter(t=>t!==b&&t.y<b.y&&t.y+t.h>=b.y-.5)){
 spans=spans.flatMap(([x,u])=>[[x,Math.min(u,t.x)],[Math.max(x,t.x+t.w),u]]).filter(([x,u])=>u>x)
 }
 for(const [x,u] of spans)if(u-x>d.inset*2)line(x+d.inset,b.y+d.offset,u-x-2*d.inset,d.weight,false)
 }
 }
 if(d.outline)line(r.x,r.y,r.w,r.h,true)
 }
}
function groupTools(b){
 const g=groupFor(b)
 return '<div class=groupTools>'+btn('Box settings')+(g?btn('Edit group')+btn('Select group')+btn('Repack group')+btn('Add sub-box'):btn('New topic group'))+'</div>'
}
function editGroup(create){
 const b=currentBox(),g=create?null:groupFor(b),d={...groupDefaults,...g?.divider}
 const selectedBoxes=selection.map(find).filter(o=>o?.elements&&!locked(o))
 show(create?'New topic group':'Edit topic group',field('Title',g?.title||b?.title||'New group','title')+field('Reference',g?.reference||'','reference')+field('Order',g?.order??(doc.groups||[]).length+1,'order')+field('Internal columns',g?.layout?.inside||0,'inside',[0,1,2,3])+
 '<h3>Boundaries</h3>'+field('Show divider',d.visible,'visible')+field('Outer border',d.outline,'outline')+field('Thickness (px)',d.weight,'weight')+field('Color',d.color,'color')+field('Vertical offset (px)',d.offset,'offset')+field('Inset each side (px)',d.inset,'inset')+
 (create?'<p>Selected boxes join this group. With no boxes selected, a foundation is created.</p>':'')+btn('Apply group','Apply group','primary'))
 actions['Apply group']=()=>{
 const {title,reference,order,inside,...divider}=values()
 if(!title.trim()||divider.weight<=0||divider.inset<0||!/^#[0-9a-f]{6}$/i.test(divider.color))return alert('Enter a title, a hex color and valid line dimensions.')
 change(()=>{
 const item=g||{id:uid()}
 Object.assign(item,{title,reference,order,layout:{...item.layout,inside:+inside},divider})
 if(create){
 ;(doc.groups??=[]).push(item)
 if(!selectedBoxes.length)insert({...box(),title,groupId:item.id,foundation:true})
 else selectedBoxes.forEach((t,i)=>{t.groupId=item.id;t.foundation=i===0})
 }
 })
 modal.close()
 }
}
actions['New topic group']=()=>editGroup(true)
actions['Edit group']=()=>editGroup(false)
actions['Select group']=()=>{
 const b=currentBox();selection=parent(b).boxes.filter(t=>t.groupId===b.groupId).map(t=>t.id);refresh()
}
actions['Add sub-box']=()=>change(()=>insert({...box(),groupId:currentBox().groupId,title:'New sub-box'}))
actions['Box settings']=()=>{
 const b=currentBox(),groups=doc.groups||[]
 show('Box settings',field('Visible label',b.label||'','label')+'<label>Topic group<select data-key=groupId><option value="">Ungrouped</option>'+groups.map(g=>'<option value="'+esc(g.id)+'" '+(b.groupId===g.id?'selected':'')+'>'+esc(g.title)+'</option>').join('')+'</select></label>'+field('Foundation',!!b.foundation,'foundation')+btn('Apply box','Apply box','primary'))
 actions['Apply box']=()=>{
 const v=values()
 change(()=>{
 if(v.foundation&&v.groupId)boxes().filter(t=>t.groupId===v.groupId).forEach(t=>t.foundation=false)
 Object.assign(b,v)
 });modal.close()
 }
}
function groupTree(p,branch,row){
 const list=p.boxes.filter(b=>b.groupId)
 return [...(doc.groups||[])].sort((a,b)=>a.order-b.order).map(g=>{
 const items=list.filter(b=>b.groupId===g.id)
 if(!items.length)return ''
 return branch(sectionKey(p,g.id),btn([g.reference,g.title].filter(Boolean).join(' · '),'topicGroup:'+items[0].id),
 items.map(b=>branch(b.id,row(b,groupLabel(b)),b.elements.map(e=>row(e)).join(''))).join(''))
 }).join('')
}
