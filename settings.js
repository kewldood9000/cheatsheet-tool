'use strict'
const papers={Letter:[8.5,11],Legal:[8.5,14],A4:[210/25.4,297/25.4],A3:[297/25.4,420/25.4]}
function setup(reset=false){
 const m=reset?fresh().margins:doc.margins
 const size=Object.keys(papers).find(k=>Math.abs(papers[k][0]-Math.min(doc.width,doc.height))<.01)||'Letter'
 show('Page setup','<div class=split><section><h3>Paper and pages</h3>'+field('Paper',reset?'Letter':size,'paper',Object.keys(papers))+field('Orientation',!reset&&doc.width>doc.height?'Landscape':'Portrait','orientation',['Portrait','Landscape'])+field('Target pages',reset?1:targetCount(),'count')+
 field('Page numbers',!reset&&!!doc.numbers?.enabled,'enabled')+field('Position',reset?'Bottom right':doc.numbers?.corner||defaults.corner,'corner',['Top left','Top right','Bottom left','Bottom right'])+
 '</section><section><h3>Margins in inches</h3>'+field('Set all','','all')+m.map((n,i)=>field(['Top','Right','Bottom','Left'][i],n,'margin'+i)).join('')+'</section></div><p>Extra pages with content remain editable until emptied.</p>'+btn('Apply Changes','Apply page setup','primary')+btn('Reset Defaults','Reset paper'))
 $('[data-key=all]',modal).oninput=e=>all('[data-key^=margin]',modal).forEach(n=>n.value=e.target.value)
}
actions['Reset paper']=()=>setup(true)
actions['Page setup']=()=>setup()
actions['Apply page setup']=()=>{
 let v=values(),[w,h]=papers[v.paper]
 if(v.orientation==='Landscape')[w,h]=[h,w]
 let m=[0,1,2,3].map(i=>v['margin'+i])
 if(!Number.isInteger(v.count)||v.count<1||v.count>100||m.some(n=>n<0)||m[0]+m[2]>=h-.5||m[1]+m[3]>=w-.5)return alert('Check margins and choose 1–100 pages.')
 change(()=>{
 Object.assign(doc,{width:w,height:h,margins:m,even:null,duplex:false,targetPages:v.count,numbers:{...defaults,...doc.numbers,enabled:v.enabled,corner:v.corner}})
 while(doc.pages.length<v.count)doc.pages.push(page())
 while(doc.pages.length>v.count&&!doc.pages.at(-1).boxes.length&&!doc.pages.at(-1).ink?.length)doc.pages.pop()
 if(!excess())delete doc.targetPages
 boxes().filter(b=>!locked(b)).forEach(clamp)
 })
 modal.close()
}
const layoutDefaults={columns:0,behavior:'Flexible',inside:0,columnGap:0,density:'Standard',order:'Auto',span:true,balance:'Sequential',reduce:false}
const modes=['Readable','Balanced','Dense','Maximum Density','Manual']
const automaticColumns={Readable:1,Balanced:2,Dense:3,'Maximum Density':4,Manual:0}
function layoutOf(o){
 return {...layoutDefaults,...doc.layout,...(o?.elements?parent(o)?.layout:{}),...(o?.elements?groupFor(o)?.layout:{}),...o?.layout}
}
const builtins={'Readable Notes':[1,10,11],'Standard Reference':[2,8,9],'Engineering Cheatsheet':[3,6,7],'High Density':[4,5.5,6]}
function presetList(){
 const list=new Map()
 for(const [name,[columns,body,formula]] of Object.entries(builtins)){
 const dense=columns===4
 list.set(name,{layout:{...layoutDefaults,columns,...(dense?{columnGap:0,density:'Compact'}:{})},mode:'Balanced',style:{...base,body,formula,minimum:Math.min(body,6),heading:Math.max(body+1,8),...(dense?{spacing:2,gap:3,padding:2}:{})}})
 }
 try{for(const key of Object.keys(localStorage))if(key.startsWith('layout/'))list.set('Saved · '+key.slice(7),JSON.parse(localStorage.getItem(key)))}catch{}
 return list
}
function defaultPreset(){try{return JSON.parse(localStorage.getItem('defaultLayout'))}catch{return null}}
function setPreset(project,config){
 if(!config)return
 project.layout={...layoutDefaults,...config.layout}
 project.mode=config.mode
 project.style={...project.style,...config.style}
}
function presetField(start='Current settings'){
 return field('Layout preset',start,'layoutPreset',[start,...presetList().keys()])
}
function columnFields(l,local=false){
 const count=l.columns>6?'Custom':l.columns||'Auto'
 return field('Page columns',count,'columns',['Auto',1,2,3,4,5,6,'Custom'])+field('Custom columns',l.columns>6?l.columns:7,'customColumns')+
 field('Column behavior',l.behavior,'behavior',['Strict','Flexible'])+field('Column gap (px)',l.columnGap,'columnGap')+field('Allow topic spanning',l.span,'span')+
 field('Reading order',l.order,'order',['Auto','Vertical','Horizontal'])+field('Internal columns',l.inside||'Auto','inside',['Auto',1,2,3])+
 (local?'':field('Page balancing',l.balance,'balance',['Sequential','Even']))
}
function bindColumns(root){
 const col=$('[data-key=columns]',root)
 if(!col)return
 const toggle=()=>{ $('[data-key=customColumns]',root).parentElement.hidden=col.value!=='Custom' }
 const behavior=$('[data-key=behavior]',root),span=$('[data-key=span]',root)
 behavior.onchange=()=>{span.disabled=behavior.value==='Strict';span.parentElement.hidden=span.disabled}
 behavior.onchange()
 col.onchange=toggle;toggle()
}
function readColumns(v){
 const columns=v.columns==='Custom'?v.customColumns:Number(v.columns)||0
 check(Number.isInteger(columns)&&columns>=0&&columns<=32&&(v.columns!=='Custom'||columns>0),'Choose 1–32 columns.')
 check(v.columnGap>=0,'Column gap cannot be negative.')
 return {columns,inside:Number(v.inside)||0,behavior:v.behavior,span:v.span,columnGap:v.columnGap,order:v.order}
}
function settings(config={style:doc.style,layout:layoutOf(),mode:doc.mode},name='Custom'){
 const l=config.layout,s=config.style
 show('Layout settings',presetField('Custom')+'<div class=split><section><h3>Columns</h3>'+columnFields(l)+'</section><section><h3>Spacing and packing</h3>'+
 field('Packing',config.mode,'mode',modes)+field('Density',l.density,'density',['Comfortable','Standard','Compact','Maximum','Custom'])+
 field('Topic gap (px)',s.gap,'gap')+field('Element gap (px)',s.spacing,'spacing')+field('Padding (px)',s.padding,'padding')+
 field('Grid',grid,'grid')+field('Snap',snap,'snap')+field('Map cell (px)',sensitivity,'sensitivity',[2,4,8,16])+
 '</section></div><p id=typeInfo></p><div class=row>'+btn('Review layout','Review settings','primary')+buttons('Save Layout Preset|Set as Default|Reset Defaults')+'</div><p id=layoutStatus></p>')
 $('#typeInfo').textContent='Body '+s.body+' pt · Formulas '+s.formula+' pt · Minimum '+s.minimum+' pt. Presets include formatting. Change type sizes in Format.'
 bindColumns(modal)
 const get=k=>$('[data-key="'+k+'"]',modal)
 const preset=get('layoutPreset')
 preset.setAttribute('aria-describedby','typeInfo')
 preset.parentElement.after($('#typeInfo'))
 get('layoutPreset').value=name
 get('layoutPreset').onchange=e=>settings(presetList().get(e.target.value),e.target.value)
 get('density').onchange=e=>{
 const nums={Comfortable:[10,7,8],Standard:[6,4,5],Compact:[3,2,2],Maximum:[1,1,1]}[e.target.value]
 if(nums)['gap','spacing','padding'].forEach((k,i)=>get(k).value=nums[i])
 }
 for(let k of ['gap','spacing','padding'])get(k).oninput=()=>get('density').value='Custom'
 function read(){
 const v=values()
 check(Math.min(v.gap,v.spacing,v.padding)>=0,'Spacing cannot be negative.')
 return {layout:{...readColumns(v),balance:v.balance,density:v.density,reduce:false},style:{...s,gap:v.gap,spacing:v.spacing,padding:v.padding},mode:v.mode}
 }
 for(let [cmd,fn] of Object.entries({
 'Review settings':cfg=>{const v=values();propose(()=>{setPreset(doc,cfg);pack(boxes(),doc.pages,true,false,true)}, {grid:v.grid,snap:v.snap,sensitivity:+v.sensitivity})},
 'Save Layout Preset':cfg=>{preset('layout',cfg);settings(cfg)},
 'Set as Default':cfg=>{localStorage.setItem('defaultLayout',JSON.stringify(cfg));$('#layoutStatus').textContent='Default saved for new projects.'},
 'Reset Defaults':()=>settings({layout:{...layoutDefaults},mode:'Balanced',style:{...base}})
 }))actions[cmd]=()=>{try{fn(read())}catch(e){alert(e.message)}}
}
actions['Layout settings']=()=>settings()
function setupHints(){
 const tips={
 'Auto-Pack':'Rearrange topics and elements to reduce unused space while respecting column settings.',
 'Auto-Fit':'Tighten boundaries around content while keeping the current arrangement.',
 'Export Content':'Download an AI-editable document, content only or a full project backup.',
 'Auto-Fill':'Use remaining printable space to increase readability without adding pages.',
 'Auto-Cram':'Fit all topics into the target pages. Preview compressed spacing and any type reduction before applying.',

 Whitespace:'Highlight unused space and opportunities to reclaim it.',
 Validate:'Check clipping, overlap, small type and margin violations.',
 Preview:'See the printable sheet at a calibrated size.',
 'Fit width':'Fit the full page width in the workspace.',
 'Export PDF':'Open the print dialog to print or save a PDF.',
 'Add topic':'Create a topic with independently editable elements.',
 'Add page':'Add another printable page.',Save:'Save a portable project · Ctrl+S',Undo:'Undo the last change · Ctrl+Z',Redo:'Restore an undone change · Ctrl+Shift+Z',
 '+':'Increase canvas zoom','−':'Decrease canvas zoom','Import Content':'Preview a JSON, Markdown or text import.','Generate AI Prompt':'Create instructions for a study conversation.'
 }
 Object.assign(tips,{
 'Fit limits':'Set minimum type size, packing gap and target pages for automatic formatting.',
 'Text and formula sizes':'Adjust document text and formula sizes relative to their original values.',
 Formatting:'Set document fonts, colors and text styles.',
 'Layout settings':'Adjust columns, margins between boxes, reading order and packing.',
 'Page setup':'Choose paper, orientation, page count and printable margins.',
 'Page numbers':'Choose where page numbers appear.',
 'Fix all overflow':'Repair overflowing content on every page. Locked items stay fixed.',
 'Select document':'Return to document-wide formatting.'
 })
 const tip=document.createElement('div');tip.id='hint';tip.hidden=true;tip.role='tooltip';document.body.append(tip)
 let timeout
 function hide(){clearTimeout(timeout);tip.hidden=true}
 function describe(b){
   const t=tips[b.dataset.cmd]||(b.hasAttribute('popovertarget')?'Edit styles and layout for the current selection.':'')
   if(t&&!b.dataset.hint){b.dataset.hint=t;b.setAttribute('aria-description',t)}
   const description=b.getAttribute('aria-description')||t
   // A refreshed control can regain a native tooltip. Only one surface should describe it.
   if(description)b.removeAttribute('title')
   return description
 }
 for(const b of all('nav button,header button'))describe(b)
 function revealHint(e){
   const b=e.target.closest('nav button,header button,#treeTools button')
   if(!b||b.contains(e.relatedTarget))return
   const t=describe(b);if(!t)return
   hide();timeout=setTimeout(()=>{
     if(!b.isConnected||!b.getClientRects().length)return
     const r=b.getBoundingClientRect()
     tip.textContent=t;tip.hidden=false
     tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-6,r.left))+'px'
     tip.style.top=Math.max(6,r.bottom+tip.offsetHeight+10>innerHeight?r.top-tip.offsetHeight-7:r.bottom+7)+'px'
   },380)
 }
 for(const name of ['focusin','pointerover'])document.addEventListener(name,revealHint)
 for(const name of ['focusout','pointerdown','scroll','keydown','click'])document.addEventListener(name,hide,true)
 document.addEventListener('pointerout',e=>{if(!e.target.closest('button')?.contains(e.relatedTarget))hide()})
}
