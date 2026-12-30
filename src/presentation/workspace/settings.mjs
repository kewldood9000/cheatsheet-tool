// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createSettings({appPort,dialogsPort,layoutPort,modelPort,paperPort,studioPort,preferencesPort}){
const papers={Letter:[8.5,11],Legal:[8.5,14],A4:[210/25.4,297/25.4],A3:[297/25.4,420/25.4]}
function setup(reset=false){
 const m=reset?modelPort.fresh().margins:modelPort.currentProject().margins
 const size=Object.keys(papers).find(k=>Math.abs(papers[k][0]-Math.min(modelPort.currentProject().width,modelPort.currentProject().height))<.01)||'Letter'
 dialogsPort.show('Page setup','<div class=split><section><h3>Paper and pages</h3>'+appPort.field('Paper',reset?'Letter':size,'paper',Object.keys(papers))+appPort.field('Orientation',!reset&&modelPort.currentProject().width>modelPort.currentProject().height?'Landscape':'Portrait','orientation',['Portrait','Landscape'])+appPort.field('Target pages',reset?1:modelPort.targetCount(),'count')+
 appPort.field('Page numbers',!reset&&!!modelPort.currentProject().numbers?.enabled,'enabled')+appPort.field('Position',reset?'Bottom right':modelPort.currentProject().numbers?.corner||paperPort.defaults.corner,'corner',['Top left','Top right','Bottom left','Bottom right'])+
 '</section><section><h3>Margins in inches</h3>'+appPort.field('Set all','','all')+m.map((n,i)=>appPort.field(['Top','Right','Bottom','Left'][i],n,'margin'+i)).join('')+'</section></div><p>Extra pages with content remain editable until emptied.</p>'+appPort.btn('Apply Changes','Apply page setup','primary')+appPort.btn('Reset Defaults','Reset paper'))
 modelPort.$('[data-key=all]',dialogsPort.modal).oninput=e=>modelPort.all('[data-key^=margin]',dialogsPort.modal).forEach(n=>n.value=e.target.value)
}
appPort.actions['Reset paper']=()=>setup(true)
appPort.actions['Page setup']=()=>setup()
appPort.actions['Apply page setup']=()=>{
 let v=dialogsPort.values(),[w,h]=papers[v.paper]
 if(v.orientation==='Landscape')[w,h]=[h,w]
 let m=[0,1,2,3].map(i=>v['margin'+i])
 if(!Number.isInteger(v.count)||v.count<1||v.count>100||m.some(n=>n<0)||m[0]+m[2]>=h-.5||m[1]+m[3]>=w-.5)return alert('Check margins and choose 1–100 pages.')
 appPort.change(project=>{
 const {boxes,locked,excess}=modelPort.projectQueries(project)
 Object.assign(project,{width:w,height:h,margins:m,even:null,duplex:false,targetPages:v.count,numbers:{...paperPort.defaults,...project.numbers,enabled:v.enabled,corner:v.corner}})
 while(project.pages.length<v.count)project.pages.push(modelPort.page())
 while(project.pages.length>v.count&&!project.pages.at(-1).boxes.length&&!project.pages.at(-1).ink?.length)project.pages.pop()
 if(!excess())delete project.targetPages
 boxes().filter(b=>!locked(b)).forEach(b=>layoutPort.clamp(b,project))
 })
 dialogsPort.modal.close()
}
const modes=['Readable','Balanced','Dense','Maximum Density','Manual']
const builtins={'Readable Notes':[1,10,11],'Standard Reference':[2,8,9],'Engineering Cheatsheet':[3,6,7],'High Density':[4,5.5,6]}
function presetList(){
 const list=new Map()
 for(const [name,[columns,body,formula]] of Object.entries(builtins)){
 const dense=columns===4
 list.set(name,{layout:{...modelPort.layoutDefaults,columns,...(dense?{columnGap:0,density:'Compact'}:{})},mode:'Balanced',style:{...modelPort.base,body,formula,minimum:Math.min(body,6),heading:Math.max(body+1,8),...(dense?{spacing:2,gap:3,padding:2}:{})}})
 }
 try{for(const key of preferencesPort.keys())if(key.startsWith('layout/'))list.set('Saved · '+key.slice(7),JSON.parse(preferencesPort.getItem(key)))}catch{}
 return list
}
function presetField(start='Current settings'){
 return appPort.field('Layout preset',start,'layoutPreset',[start,...presetList().keys()])
}
function columnFields(l,local=false){
 const count=l.columns>6?'Custom':l.columns||'Auto'
 return appPort.field('Page columns',count,'columns',['Auto',1,2,3,4,5,6,'Custom'])+appPort.field('Custom columns',l.columns>6?l.columns:7,'customColumns')+
 appPort.field('Column behavior',l.behavior,'behavior',['Strict','Flexible'])+appPort.field('Column gap (px)',l.columnGap,'columnGap')+appPort.field('Allow topic spanning',l.span,'span')+
 appPort.field('Reading order',l.order,'order',['Auto','Vertical','Horizontal'])+appPort.field('Internal columns',l.inside||'Auto','inside',['Auto',1,2,3])+
 (local?'':appPort.field('Page balancing',l.balance,'balance',['Sequential','Even']))
}
function bindColumns(root){
 const col=modelPort.$('[data-key=columns]',root)
 if(!col)return
 const toggle=()=>{ modelPort.$('[data-key=customColumns]',root).parentElement.hidden=col.value!=='Custom' }
 const behavior=modelPort.$('[data-key=behavior]',root),span=modelPort.$('[data-key=span]',root)
 behavior.onchange=()=>{span.disabled=behavior.value==='Strict';span.parentElement.hidden=span.disabled}
 behavior.onchange()
 col.onchange=toggle;toggle()
}
function readColumns(v){
 const columns=v.columns==='Custom'?v.customColumns:Number(v.columns)||0
 modelPort.check(Number.isInteger(columns)&&columns>=0&&columns<=32&&(v.columns!=='Custom'||columns>0),'Choose 1–32 columns.')
 modelPort.check(v.columnGap>=0,'Column gap cannot be negative.')
 return {columns,inside:Number(v.inside)||0,behavior:v.behavior,span:v.span,columnGap:v.columnGap,order:v.order}
}
function settings(config={style:modelPort.currentProject().style,layout:modelPort.layoutOf(),mode:modelPort.currentProject().mode},name='Custom'){
 const l=config.layout,s=config.style
 dialogsPort.show('Layout settings',presetField('Custom')+'<div class=split><section><h3>Columns</h3>'+columnFields(l)+'</section><section><h3>Spacing and packing</h3>'+
 appPort.field('Packing',config.mode,'mode',modes)+appPort.field('Density',l.density,'density',['Comfortable','Standard','Compact','Maximum','Custom'])+
 appPort.field('Topic gap (px)',s.gap,'gap')+appPort.field('Element gap (px)',s.spacing,'spacing')+appPort.field('Padding (px)',s.padding,'padding')+
 appPort.field('Grid',modelPort.grid,'grid')+appPort.field('Snap',modelPort.snap,'snap')+appPort.field('Map cell (px)',modelPort.sensitivity,'sensitivity',[2,4,8,16])+
 '</section></div><p id=typeInfo></p><div class=row>'+appPort.btn('Review layout','Review settings','primary')+appPort.buttons('Save Layout Preset|Set as Default|Reset Defaults')+'</div><p id=layoutStatus></p>')
 modelPort.$('#typeInfo').textContent='Body '+s.body+' pt · Formulas '+s.formula+' pt · Minimum '+s.minimum+' pt. Presets include formatting. Change type sizes in Format.'
 bindColumns(dialogsPort.modal)
 const get=k=>modelPort.$('[data-key="'+k+'"]',dialogsPort.modal)
 const preset=get('layoutPreset')
 preset.setAttribute('aria-describedby','typeInfo')
 preset.parentElement.after(modelPort.$('#typeInfo'))
 get('layoutPreset').value=name
 get('layoutPreset').onchange=e=>settings(presetList().get(e.target.value),e.target.value)
 get('density').onchange=e=>{
 const nums={Comfortable:[10,7,8],Standard:[6,4,5],Compact:[3,2,2],Maximum:[1,1,1]}[e.target.value]
 if(nums)['gap','spacing','padding'].forEach((k,i)=>get(k).value=nums[i])
 }
 for(let k of ['gap','spacing','padding'])get(k).oninput=()=>get('density').value='Custom'
 function read(){
 const v=dialogsPort.values()
 modelPort.check(Math.min(v.gap,v.spacing,v.padding)>=0,'Spacing cannot be negative.')
 return {layout:{...readColumns(v),balance:v.balance,density:v.density,reduce:false},style:{...s,gap:v.gap,spacing:v.spacing,padding:v.padding},mode:v.mode}
 }
 for(let [cmd,fn] of Object.entries({
 'Review settings':cfg=>{const v=dialogsPort.values(),{draft,token}=modelPort.projectSession.begin('layout');try{modelPort.setPreset(draft,cfg);layoutPort.pack(modelPort.projectQueries(draft).boxes(),draft.pages,true,false,true,draft);studioPort.propose(draft,{grid:v.grid,snap:v.snap,sensitivity:+v.sensitivity},null,token)}catch(error){modelPort.projectSession.cancel(token);alert(error.message)}},
 'Save Layout Preset':cfg=>{preset('layout',cfg);settings(cfg)},
 'Set as Default':cfg=>{preferencesPort.setItem('defaultLayout',JSON.stringify(cfg));modelPort.$('#layoutStatus').textContent='Default saved for new projects.'},
 'Reset Defaults':()=>settings({layout:{...modelPort.layoutDefaults},mode:'Balanced',style:{...modelPort.base}})
 }))appPort.actions[cmd]=()=>{try{fn(read())}catch(e){alert(e.message)}}
}
appPort.actions['Layout settings']=()=>settings()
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
 for(const b of modelPort.all('nav button,header button'))describe(b)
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
 return Object.freeze({
  bindColumns,
  columnFields,
  presetField,
  presetList,
  readColumns,
  setupHints
 })
}
