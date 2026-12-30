// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createToolbar({appPort,inspectorPort,layoutPort,modelPort,renderPort,revisionsPort,settingsPort,typographyPort,workspacePort,writingPort}){
const paths={
 Save:'M4 3h12l5 5v13H3V3h1 M8 3v6h8V3 M7 21v-8h10v8',
 Undo:'M9 5 3 11l6 6 M4 11h10q7 0 7 8',
 Redo:'M15 5l6 6-6 6 M20 11H10q-7 0-7 8',
 Delete:'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
 'Add page':'M14 2H4v20h16V8l-6-6v6h6 M8 14h8 M12 10v8',
 'Add topic':'M3 4h18v16H3z M3 8h18 M9 14h6 M12 11v6',
 'Auto-Fill':'M3 3h18M3 21h18M12 10V5m-3 3 3-3 3 3M12 14v5m-3-3 3 3 3-3M4 12h16',
 'Auto-Cram':'M3 3h18M3 21h18M12 4v5m-3-3 3 3 3-3M12 20v-5m-3 3 3-3 3 3M4 12h16',

 'Auto-Pack':'M3 3h7v10H3z M14 3h7v5h-7z M14 12h7v9h-7z M3 17h7v4H3z',
 'Auto-Fit':'M3 3l6 6 M4 9h5V4 M21 3l-6 6 M20 9h-5V4 M3 21l6-6 M4 15h5v5 M21 21l-6-6 M20 15h-5v5',
 Whitespace:'M3 3h18v18H3z M3 10h18 M10 10v11 M15 17l3-3',
 Validate:'M4 12l5 5L20 6',
 Preview:'M2 12Q12-4 22 12Q12 28 2 12Z M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
 'Export PDF':'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5',
 '−':'M5 12h14','+':'M5 12h14M12 5v14'
}
function toolIcon(cmd,label=cmd,show=false){
 return '<button type="button" title="'+label+'" aria-label="'+label+'" data-cmd="'+cmd+'"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[cmd]+'"/></svg>'+(show?label:'')+'</button>'
}
// Read the live selection each time. Empty selection alone means document scope.
// Prompt builders may retain a snapshot without acquiring mutable project references.
function selectionContext(){
 const {kind,label,targets}=modelPort.selectionScope()
 modelPort.check(kind!=='missing','Select a current target.')
 return modelPort.copy({kind,label,documentId:revisionsPort.documentKey(),revision:revisionsPort.revisionKey(),settings:{pages:modelPort.targetCount(),mode:modelPort.currentProject().mode,width:modelPort.currentProject().width,height:modelPort.currentProject().height,margins:modelPort.currentProject().margins,layout:modelPort.layoutOf(),style:modelPort.currentProject().style,adjustments:layoutPort.adjustment()},
 targets:targets.map(o=>{
 const b=o.data?modelPort.parent(o):o.elements?o:null,p=b?modelPort.parent(b):o
 return {id:o.id,parentId:modelPort.parent(o)?.id,pageId:p.id,groupId:b?.groupId,type:o.data?.type,locked:!!modelPort.locked(o),
 bounds:o.boxes?modelPort.safe(o):o.elements?layoutPort.room(o):layoutPort.area(o),style:modelPort.style(o),layout:modelPort.layoutOf(b||o)}
 })})
}
function buildToolbar(){
 const size=(name,key)=>'<label>'+name+' <input type=number step="0.1" id="quick'+key+'" aria-label="'+name+' size" placeholder="Mixed"></label>'
 workspacePort.mountWorkspace(size)
 for(const key of ['body','formula']){
 const n=modelPort.$('#quick'+key)
 n.onblur=()=>syncToolbar()
 n.onchange=()=>applyQuickSize(key,n)
 n.onkeydown=e=>{
 if(e.key==='Enter')n.blur()
 if(e.key==='Escape'){e.preventDefault();n.value=n.defaultValue;n.blur();syncToolbar()}
 if(['ArrowUp','ArrowDown'].includes(e.key)){
 e.preventDefault()
 n.value=typographyPort.tenth(+(n.value||n.dataset.start)+(e.key==='ArrowUp'?1:-1)*(e.ctrlKey?.1:e.shiftKey?1:.5))
 applyQuickSize(key,n);n.defaultValue=n.value
 }
 }
 }
 settingsPort.setupHints()
}
function sizeKey(o,key){return key==='body'&&o.data?.type==='subheading'?'heading':key}
function sizeTargets(targets,key,project=modelPort.currentProject()){
 const {locked}=modelPort.projectQueries(project)
 return targets.flatMap(o=>o.boxes?[o,...o.boxes.flatMap(b=>[b,...b.elements])]:o.elements?[o,...o.elements]:[o])
 .filter(t=>!locked(t)&&t.data?.type!=='divider'&&(key!=='formula'||!t.data||t.data.type==='formula'||Object.values(t.data).some(x=>String(x).includes('$'))))
}
function containsLock(t){return t.locked||(t.boxes||t.elements||[]).some(containsLock)}
function points(t,key,project=modelPort.currentProject()){
 const s=modelPort.style(t,project)
 return typographyPort.tenth(layoutPort.printed(t,s,project)[sizeKey(t,key)]*(t.data?s.scale:1))
}
function applyQuickSize(key,input){
 const {kind,targets}=modelPort.selectionScope(),n=+input.value
 if(input.value===''||!Number.isFinite(n)||kind==='missing')return syncToolbar()
 appPort.finish()
 appPort.change(project=>{
 const {find,style}=modelPort.projectQueries(project)
 if(kind==='document'){
 const a={...layoutPort.adjustment(project),[key==='body'?'text':'formula']:typographyPort.tenth(n)}
 modelPort.check(project.style.body+a.text>0&&project.style.heading+a.text>0&&project.style.formula+a.formula>0,'Sizes must stay positive.')
 typographyPort.setAdjust(a,false,project);typographyPort.remeasureAll(project);return
 }
 const list=sizeTargets(targets.map(t=>find(t.id)),key,project).filter(t=>!containsLock(t))
 modelPort.check(list.length&&n>0,'Choose a positive point size for an unlocked target.')
 // Resolve every baseline before updating inherited styles.
 const edits=list.map(t=>{
 const s=style(t),scale=t.data?s.scale:1,k=sizeKey(t,key)
 const value=s[k]+(n-points(t,key,project))/scale
 modelPort.check(value>0,'Reduce the document adjustment first.')
 return {t,k,value}
 })
 for(const {t,k,value} of edits)t.style[k]=value
 for(const e of list)if(e.data&&!e.sizeLock)e.h=layoutPort.measure(e,style(e),project).h
 })
}
function syncToolbar(){
 modelPort.$('#zoom').textContent=Math.round(modelPort.zoom*100)+'%'
 modelPort.$('[data-cmd="Whitespace"]').setAttribute('aria-pressed',modelPort.heat)
 const history=modelPort.projectSession.history()
 for(const cmd of ['Undo','Redo'])modelPort.$('header [data-cmd="'+cmd+'"]').disabled=!history[cmd.toLowerCase()]
 const {kind,label,targets,page}=modelPort.selectionScope(),global=kind==='document',o=targets[0]
 workspacePort.updateScope(kind,label,page,o)
 modelPort.$('#unit').textContent=global?'Δ pt':'pt'
 for(const key of ['body','formula']){
 const n=modelPort.$('#quick'+key),values=global?[layoutPort.adjustment()[key==='body'?'text':'formula']]:kind==='missing'?[]:sizeTargets(targets,key).filter(t=>!containsLock(t)).map(t=>points(t,key))
 n.disabled=!values.length
 n.dataset.start=values[0]??0
 if(document.activeElement!==n)n.value=values.every(v=>v===values[0])?values[0]??'':''
 if(document.activeElement!==n)n.defaultValue=n.value
 n.title=n.disabled?'No editable '+key+' in this selection':global?'Document adjustment from baseline (pt)':new Set(values).size>1?'Mixed sizes · enter a point size to unify':'Selected size in points'
 }
 for(const cmd of ['Auto-Pack','Auto-Cram','Auto-Fill']){
 const b=modelPort.$('nav [data-cmd="'+cmd+'"]')
 const reason=global?'':!o||targets.every(o=>modelPort.locked(o))?'Select an unlocked object.':''
 b.disabled=!!reason
 if(reason)b.setAttribute('aria-description',reason)
 else if(b.dataset.hint)b.setAttribute('aria-description',b.dataset.hint)
 }
 workspacePort.scheduleWorkspace()
}
function renderFormatPanel(o){
 const root=modelPort.$('#formatPanel'),multi=modelPort.selection.length>1
 root.ontoggle=null
 if(root.matches(':popover-open'))root.hidePopover()
 modelPort.$('#marks').replaceChildren()
 modelPort.$('#formatTools').innerHTML=o?'<button popovertarget="formatPanel">Style &amp; layout</button>':
 workspacePort.workspaceMenu('Format',appPort.btn('Styles','Formatting')+appPort.btn('Text and formula sizes'))+
 workspacePort.workspaceMenu('Layout',appPort.btn('Columns and spacing','Layout settings')+appPort.buttons('Page setup|Page numbers'))
 modelPort.$('#autoFit').hidden=!!o
 root.replaceChildren()
 if(!o)return
 root.setAttribute('aria-label','Style and layout')
 let html='<div class="row panelHeading"><strong>'+modelPort.esc(modelPort.selectionScope().label)+'</strong><button popovertarget="formatPanel" popovertargetaction="hide">Close</button></div>'
 if(!multi&&!o.boxes)html+=appPort.field('Locked',o.locked,'locked')
 html+='<fieldset '+(!multi&&modelPort.locked(o)?'disabled':'')+'>'
 if(!multi){
 if(o.elements){
 html+=appPort.field('Resize',o.resize,'resize',['Preserve','Reflow','Scale','Repack'])+appPort.btn('Fit box')+(o.groupId?appPort.btn('Repack whole group','Repack group'):'')
 if(o.section)html+=appPort.field('Section outline',!!o.outline,'outline')+appPort.field('Show section title',!!o.sectionTitle,'sectionTitle')
 }
 if(o.data){
 html+=writingPort.frameControls(o)
 if(o.data.type==='table')html+='<div id=widths></div>'
 if(o.data.type==='formula')html+=appPort.field('Display equation',o.data.display,'data.display')
 if(o.data.type==='graph')for(const [k,label] of Object.entries({ratio:'Aspect ratio',grid:'Show grid',stem:'Stem plot'}))html+=appPort.field(label,o.data[k],'data.'+k)
 }
 if(!o.boxes){
 const dest=o.data?modelPort.boxes():modelPort.currentProject().pages
 html+='<label>Move to<select id=dest>'+dest.map((t,i)=>'<option value="'+modelPort.esc(t.id)+'" '+(t===modelPort.parent(o)?'selected':'')+'>'+ (i+1)+' '+modelPort.esc(t.boxes?modelPort.pageLabel(t):t.title)+'</option>').join('')+'</select></label>'+appPort.field('Allow overlap',!!o.overlap,'overlap')
 }
 html+='<div class=row>'+appPort.buttons('Earlier|Later')+(o.boxes?appPort.btn('Fit page'):appPort.buttons('To front|To back'))+'</div>'
 }else if(modelPort.selection.every(id=>modelPort.parent(modelPort.find(id))===modelPort.parent(o)))html+='<div class=row>'+appPort.buttons('Left|Top|Space X|Space Y|Fit selected')+'</div>'
 html+='<details><summary>Formatting overrides</summary>'+inspectorPort.localStyles(o)+appPort.btn('Reset overrides')+'</details></fieldset>'
 root.innerHTML=html+inspectorPort.localLayout(o)
 root.ontoggle=event=>{
 if(event.newState==='closed'&&modelPort.$('#pendingBar [data-cmd="Reset selection"]')?.disabled===false){
 // A light dismiss cancels a staged preview without altering the selected object.
 renderPort.draw();appPort.audit();appPort.inspect()
 }
 }
 if(multi){
 const targets=modelPort.selection.map(modelPort.find)
 for(const n of modelPort.all('[data-key]',root)){
 const k=n.dataset.key
 const values=targets.map(t=>k==='inside'?modelPort.layoutOf(t).inside:modelPort.style(t)[k.slice(6)])
 if(new Set(values).size>1){
 if(n.type==='checkbox')n.indeterminate=true
 else if(n.tagName==='SELECT')n.add(new Option('Mixed','',true,true),0)
 else {n.value='';n.placeholder='Mixed'}
 }
 }
 }
}
 return Object.freeze({
  buildToolbar,
  renderFormatPanel,
  selectionContext,
  syncToolbar,
  toolIcon
 })
}
