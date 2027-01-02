import {numberingDefaults as defaults,inkDefaults} from '../../domain/document/drawing.mjs'
// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createPaper({appPort,dialogsPort,layoutPort,modelPort,renderPort,writingPort,paperCommands,filesPort}){
function obstacles(p,items){
 return layoutPort.layoutPageObstacles(p,items)
}
appPort.actions['Exam-ready PDF']=()=>{
 appPort.finish()
 const source=modelPort.currentProject()
 dialogsPort.show('Exam-ready PDF',appPort.field('Required paper width (in)',source.width,'width')+appPort.field('Required paper height (in)',source.height,'height')+
 appPort.field('Page limit','exact','countMode',['exact','maximum'])+appPort.field('Permitted printed sides',modelPort.targetCount(),'count')+
 '<p>Check technical layout against the supplied exam limits. Academic accuracy and the final printer/PDF output still require verification. For the checked print use 100% scaling, the declared paper size, no browser margins or headers/footers, and enabled background graphics.</p><div id=examCheck role=status></div>'+appPort.btn('Check exam layout','Check exam layout','primary')+appPort.btn('Print checked PDF','Print checked PDF')+appPort.btn('Cancel','Close'))
 const print=modelPort.$('[data-cmd="Print checked PDF"]',dialogsPort.modal),host=modelPort.$('#examCheck')
 let checked
 print.disabled=true
 const invalidate=()=>{checked=null;print.disabled=true;host.textContent='Check the current limits before printing.'}
 for(const n of modelPort.all('[data-key]',dialogsPort.modal))n.oninput=invalidate
 async function check(){
  checked=null;print.disabled=true
  const project=modelPort.currentProject(),limits=dialogsPort.values(),signature=JSON.stringify(limits)
  await appPort.ready()
  if(!host.isConnected||project!==modelPort.currentProject()||signature!==JSON.stringify(dialogsPort.values()))return null
  const result=layoutPort.examPreflight(limits,project)
  const reason=d=>d.constraint==='exam-paper'?'Paper dimensions do not match the declared exam size.':d.constraint==='exam-page-count'?'Printed page count exceeds or does not match the declared allocation.':d.constraint==='unresolved-helper'?'Unresolved helper reference.':d.message
  const line=d=>d.targetIds[0]&&modelPort.find(d.targetIds[0])?appPort.btn(reason(d)+' · '+(modelPort.pathLabel(d.targetIds[0])||modelPort.find(d.targetIds[0]).title||d.targetIds[0]),'select:'+d.targetIds[0]):'<p>'+modelPort.esc(reason(d))+'</p>'
  host.innerHTML='<p>'+result.pages+' pages · '+result.width+' × '+result.height+' in</p><strong>'+(result.ok?'Technical preflight passed':'Exam-ready export blocked')+'</strong>'+result.errors.map(line).join('')+(result.advisories.length?'<h3>Review notes</h3>'+result.advisories.map(line).join(''):'')
  if(result.ok){checked={project,signature};print.disabled=false}
  return result
 }
 appPort.actions['Check exam layout']=check
 appPort.actions['Print checked PDF']=async()=>{
  if(!checked||checked.project!==modelPort.currentProject()||checked.signature!==JSON.stringify(dialogsPort.values()))return invalidate()
  const result=await check()
  if(result?.ok){dialogsPort.modal.close();filesPort.print()}
 }
}
appPort.actions['Page numbers']=()=>{
 let v=modelPort.currentProject().numbers||defaults
 dialogsPort.show('Page numbers',appPort.field('Show page numbers',v.enabled,'enabled')+'<div class=split><div id=corners>'+['Top left','Top right','Bottom left','Bottom right'].map(k=>appPort.btn(k,'corner '+k,k===v.corner?'on':'')).join('')+'</div><div>'+appPort.field('Format',v.format,'format',['1','1/4','Page 1','Page 1 of 4'])+appPort.field('Font size (pt)',v.size,'size')+appPort.field('Style',v.font,'font',['Regular','Bold','Italic'])+'<label>Color<input type=color data-key=color value="'+modelPort.esc(v.color)+'"></label>'+appPort.field('Inset (px)',v.offset,'offset')+appPort.field('Start at',v.start,'start')+appPort.field('Skip first page',v.skip,'skip')+appPort.field('Mirror even pages',v.alternate,'alternate')+appPort.field('Omit placeholders',v.omit,'omit')+appPort.field('Use reserved margin',v.reserved,'reserved')+'</div></div><p>Reserved margins may be clipped by your printer. Otherwise Auto-Pack reserves the selected corner.</p>'+appPort.btn('Apply numbering'))
 for(const b of modelPort.all('#corners button')){
   b.setAttribute('aria-pressed',String(b.classList.contains('on')))
   b.onclick=()=>modelPort.all('#corners button').forEach(n=>{
     n.classList.toggle('on',n===b)
     n.setAttribute('aria-pressed',String(n===b))
   })
 }
}
appPort.actions['Apply numbering']=()=>{
 let v=dialogsPort.values();v.corner=modelPort.$('#corners .on').textContent
 try{paperCommands.validateNumbering(v)}catch(error){modelPort.reportFailure(error,'drawing.command');return alert(error.message)}
 appPort.runEdit(()=>paperCommands.numbering(v));dialogsPort.modal.close()
}
let pendingInk=null
function inkDialog(a){
 let v=a||inkDefaults
 dialogsPort.show(a?'Edit drawing':'Draw on page',appPort.field('Tool',v.kind,'kind',['Line','Horizontal','Vertical','Arrow','Rectangle','Pen','Label'])+appPort.field('Label',v.label,'label')+appPort.field('Stroke width',v.weight,'weight')+appPort.field('Style',v.line,'line',['Solid','Dashed','Dotted','Double'])+'<label>Color<input type=color data-key=color value="'+modelPort.esc(v.color)+'"></label>'+appPort.field('Fill rectangle',v.fill,'fill')+appPort.field('Behind topics',v.behind,'behind')+appPort.field('Lock position',v.locked,'locked')+'<p>Drag to draw. Hold Shift for a straight axis. Drag a drawing or its endpoints to adjust it. Double-click to edit.</p>'+appPort.btn(a?'Apply drawing':'Start drawing','Ink apply','primary')+(a?appPort.buttons('Duplicate drawing|Delete drawing'):''))
 const tool=modelPort.$('[data-key=kind]',dialogsPort.modal)
 tool.onchange=()=>{
   modelPort.$('[data-key=label]',dialogsPort.modal).parentElement.hidden=tool.value!=='Label'
   modelPort.$('[data-key=fill]',dialogsPort.modal).parentElement.hidden=tool.value!=='Rectangle'
   modelPort.$('[data-key=line]',dialogsPort.modal).parentElement.hidden=tool.value==='Label'
 }
 tool.onchange()
 appPort.actions['Ink apply']=()=>{
 let opts=dialogsPort.values();if(opts.weight<.5||opts.weight>80)return alert('Choose 0.5–80 px')
 dialogsPort.modal.close()
 if(a)appPort.runEdit(()=>paperCommands.edit(modelPort.currentProject().pages.find(p=>p.ink?.some(t=>t.id===a.id))?.id,a.id,"edit",opts))
 else{pendingInk=opts;modelPort.$('#pages').classList.add('drawing');modelPort.notice('Drag to draw · Esc cancels')}
 }
 if(a){
 const pageId=modelPort.currentProject().pages.find(p=>p.ink?.includes(a)).id
 appPort.actions['Delete drawing']=()=>{appPort.runEdit(()=>paperCommands.edit(pageId,a.id,'delete'));dialogsPort.modal.close()}
 appPort.actions['Duplicate drawing']=()=>{appPort.runEdit(()=>paperCommands.edit(pageId,a.id,'duplicate'));dialogsPort.modal.close()}
 }}
appPort.actions.Drawing=()=>inkDialog()
let activeDrawing=null
function startPaper(){
 modelPort.$('#pages').addEventListener('pointerdown',e=>{
 let svg=e.target.closest('[data-ink]'),root=e.target.closest('.page')
 if(!root||!svg&&!pendingInk)return
 e.stopPropagation();e.preventDefault()
 appPort.finish()
 const current=modelPort.projectQueries(modelPort.currentProject()).find(root.dataset.id)
 if(svg){const drawing=current.ink.find(t=>t.id===svg.dataset.ink);if(writingPort.doublePress(drawing.id,e))return inkDialog(drawing);if(drawing.locked)return}
 activeDrawing?.cancel()
 const r=root.getBoundingClientRect(),xy=t=>[(t.clientX-r.left)/modelPort.zoom,(t.clientY-r.top)/modelPort.zoom]
 let a
 try{a=paperCommands.begin(root.dataset.id,xy(e),{id:svg?.dataset.ink,options:pendingInk})}
 catch(error){modelPort.reportFailure(error,'drawing.command');modelPort.notice(error.message);return}
 if(pendingInk){pendingInk=null;root.insertAdjacentHTML('beforeend',renderPort.inkSVG(a))}
 let move=t=>{
 if(!paperCommands.current()){activeDrawing?.cancel();return}
 a=paperCommands.update(xy(t),{snap:modelPort.snap,alt:t.altKey,shift:t.shiftKey})
 modelPort.$('[data-ink="'+a.id+'"]',root).outerHTML=renderPort.inkSVG(a)
 }
 function stop(commit){
 document.removeEventListener('pointermove',move)
 document.removeEventListener('pointerup',release)
 document.removeEventListener('pointercancel',cancel)
 activeDrawing=null
 try{if(commit)modelPort.reportPersistence(paperCommands.finish());else paperCommands.cancel()}
 catch(error){modelPort.reportFailure(error,'drawing.command');paperCommands.cancel();modelPort.notice(error.message)}
 appPort.refresh()
 }
 const release=()=>stop(true),cancel=()=>stop(false)
 activeDrawing={cancel}
 document.addEventListener('pointermove',move)
 document.addEventListener('pointerup',release)
 document.addEventListener('pointercancel',cancel)
 },true)
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){pendingInk=null;activeDrawing?.cancel()}})
}
function suggestions(p){
 let matches=[]
 for(let b of modelPort.boxes())if(modelPort.parent(b)!==p&&!modelPort.locked(b)&&layoutPort.place(b,modelPort.safe(p),obstacles(p,p.boxes),modelPort.style(p).gap))matches.push(appPort.btn(b.title,'select:'+b.id))
 let elements=[]
 const local=p.boxes.map(b=>[b,layoutPort.room(b)])
 for(let src of modelPort.boxes())for(let e of src.elements){
 if(modelPort.locked(e)||elements.length>=5)continue
 let pair=local.find(([b,a])=>b!==src&&!modelPort.locked(b)&&layoutPort.place(e,a,b.elements,modelPort.style(b).spacing))
 if(pair)elements.push(appPort.btn((e.data.name||e.data.type)+' → '+pair[0].title,'select:'+e.id))
 }
 return (matches.length?'<details><summary>Topics that fit here</summary>'+matches.slice(0,8).join('')+'</details>':'')+(elements.length?'<details><summary>Element moves that fit</summary>'+elements.join('')+'</details>':'')
}
 return Object.freeze({
  defaults,
  inkDefaults,
  startPaper,
  suggestions
 })
}
