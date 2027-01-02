// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createWorkspace({appPort,dialogsPort,layoutPort,modelPort,toolbarPort,preferencesPort}){
// Workspace state is independent of project JSON, selection and undo.
const workspaceMenu=(label,html,id='')=>'<details class="drop" '+(id?'id="'+id+'"':'')+'><summary>'+label+'</summary><div class="ui-menu">'+html+'</div></details>'
const chromeIcon=(path)=>'<svg width="17" height="17" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+path+'"/></svg>'
const panelButton=(id,name,x)=>'<button type="button" id="'+id+'" title="Toggle '+name+'" aria-label="Toggle '+name+'">'+chromeIcon('M3 4h18v16H3z M'+x+' 4v16')+'</button>'
let workspaceFrame,layoutPanels
function mountWorkspace(size){
 const menu=workspaceMenu
 appPort.actions['Select document']=()=>appPort.choose()
 modelPort.$('#workspace').innerHTML='<div id="history">'+toolbarPort.toolIcon('Undo')+toolbarPort.toolIcon('Redo')+'</div><div id="utilities">'+
 menu('Edit',appPort.buttons('Copy|Paste|Duplicate|Find and replace'))+
 menu('Review',appPort.buttons('Whitespace|Validate'))+menu('View',appPort.buttons('Preview|Interface size|Help'))+'</div>'
 modelPort.$('#file').innerHTML=menu('Project',appPort.btn('New project','New')+appPort.btn('Open project / restore backup','Open')+appPort.btn('Save project to file','Save')+appPort.btn('Save project as…','Save As'))+
 '<div id="transfer">'+appPort.btn('Import','Import Content')+menu('Export',appPort.btn('JSON / project backup','Export Content')+appPort.btn('Draft print / PDF','Export PDF')+appPort.btn('Exam-ready PDF'))+'</div>'+
 dialogsPort.ai.replace('>Generate AI Prompt<',' aria-label="Generate AI Prompt">'+chromeIcon('M10 3Q10 11 2 12Q10 13 10 21Q11 13 19 12Q11 11 10 3 M19 2v6 M16 5h6')+'<span>Generate AI Prompt</span><')
 modelPort.$('header').insertAdjacentHTML('beforeend',menu('Menu','','mainMore'))
 modelPort.$('nav').innerHTML=panelButton('showTree','outline',9)+
 '<details id="target" class="drop"><summary title="Change formatting scope"><span id="scope" aria-live="polite"></span></summary><div id="parents" class="ui-menu"></div></details>'+
 menu('Insert',appPort.buttons('Add page|Add topic|New topic group|New academic branch|Drawing')+'<section id="inserts"></section>','insertMenu')+
 '<div id=sizes>'+size('Text','body')+size('Formula','formula')+'<small id=unit></small></div><div id=formatTools></div><div id=marks></div>'+
 '<div id="autos">'+['Auto-Pack','Auto-Fill','Auto-Cram'].map(k=>toolbarPort.toolIcon(k,k,true)).join('')+
 menu('Options','<section id=autoFit>'+appPort.btn('Auto-Fit · Tighten boxes','Auto-Fit')+'</section>'+appPort.btn('Fit limits'),'autoOptions')+'</div>'+
 '<div id="zoomTools">'+toolbarPort.toolIcon('−','Zoom out')+'<button title="Fit width" aria-label="Fit width" data-cmd="Fit width" id="zoom"></button>'+toolbarPort.toolIcon('+','Zoom in')+'</div>'+
 menu('More','','formatMore')+panelButton('showEditor','inspector',15)
 modelPort.$('#autoOptions summary').setAttribute('aria-label','Automatic layout options')
 modelPort.$('#autoOptions summary').title='Automatic layout options'
 for(const n of modelPort.all('header button,nav button'))n.classList.add('ui-button')
 modelPort.$('#file .primary').classList.add('ui-primary')
 for(const [more,ids] of [['mainMore',['utilities','transfer','history','file']],['formatMore',['marks','zoomTools','sizes','autos','insertMenu','formatTools']]]){
   const m=modelPort.$('#'+more)
   m.groups=ids.map(id=>{
     const el=modelPort.$('#'+id),anchor=document.createComment(id)
     el.before(anchor)
     return {el,anchor}
   })
 }
 function dismiss(except){
   for(const d of modelPort.all('.drop[open]'))if(!d.contains(except))d.open=false
 }
 document.addEventListener('click',e=>{
   const entry=e.target.closest('.drop')
   if(entry&&e.target.closest('button')){
     const outer=entry.closest('#mainMore,#formatMore')||entry
     if(document.activeElement.closest('.drop'))outer.firstElementChild.focus({preventScroll:true})
     dismiss()
   }else dismiss(entry)
 })
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&modelPort.$('.drop[open]')){
     const d=e.target.closest('.drop[open]')||modelPort.$('.drop[open]')
     d.open=false;d.firstElementChild.focus();e.stopImmediatePropagation();e.preventDefault()
   }
 },true)
 document.addEventListener('focusin',e=>{if(!e.target.closest('.drop'))dismiss()})
 document.addEventListener('toggle',e=>{
   const d=e.target
   if(d.matches('.drop')&&!d.open){scheduleWorkspace();return}
   if(!d.matches('.drop[open]')||d.closest('.ui-menu'))return
   const r=d.firstElementChild.getBoundingClientRect(),popup=d.lastElementChild
   popup.style.left=Math.max(6,Math.min(r.left,innerWidth-popup.offsetWidth-6))+'px'
   popup.style.top=r.bottom+7+'px'
   popup.style.maxHeight=Math.max(90,innerHeight-r.bottom-16)+'px'
 },true)
 addEventListener('resize',()=>{dismiss();scheduleWorkspace()})
 new MutationObserver(scheduleWorkspace).observe(document.body,{attributes:true,attributeFilter:['style']})
 new MutationObserver(scheduleWorkspace).observe(modelPort.$('#marks'),{childList:true})
 document.fonts.ready.then(scheduleWorkspace)
}
function updateScope(kind,label,page,o){
 const one=modelPort.selection.length===1,scope=modelPort.$('#scope'),root=modelPort.$('#parents')
 const desc=one&&o?.data?(o.data.name||o.data.type):label
 const action=modelPort.$('#target summary')
 action.setAttribute('aria-label','Formatting scope · '+label)
 scope.textContent=desc;scope.title=label+' · Change formatting scope'
 root.innerHTML='<strong>'+modelPort.esc(label)+'</strong>'+appPort.btn('Document','Select document')+
   (one&&page&&page!==o?appPort.btn('Page '+(modelPort.currentProject().pages.indexOf(page)+1)+' · '+page.title,'select:'+page.id):'')+
   (one&&o?.data?appPort.btn('Box · '+modelPort.parent(o).title,'select:'+modelPort.parent(o).id):'')
 if(one&&o&&modelPort.logicalMode())root.insertAdjacentHTML('beforeend',modelPort.logicalIndex().path(o.id).filter(r=>r.kind==='group'&&r.object!==o).map(r=>appPort.btn(r.object.title,'select:'+r.object.id)).join(''))
 const b=modelPort.currentBox()
 modelPort.$('#inserts').innerHTML=one&&b&&!modelPort.locked(b)?'<small>Inside selected box</small>'+Object.keys(modelPort.types).map(k=>appPort.btn(k,'add:'+k)).join(''):''
}
function scheduleWorkspace(){
 cancelAnimationFrame(workspaceFrame)
 workspaceFrame=requestAnimationFrame(()=>{
   layoutPanels?.()
   for(const id of ['mainMore','formatMore']){
     const more=modelPort.$('#'+id),bar=more.parentElement,box=more.lastElementChild
     if(more.open||bar.querySelector('.drop[open]'))continue
     // Restore original order before testing available space. Keep the real controls and listeners.
     for(const {el,anchor} of more.groups)if(el.parentNode===box)anchor.after(el)
     more.hidden=true
     for(const {el} of more.groups){
       if(bar.scrollWidth<=bar.clientWidth)break
       if(!el.offsetWidth)continue
       more.hidden=false
       if(el.matches('details'))el.open=false
       for(const d of modelPort.all('.drop[open]',el))d.open=false
       box.append(el)
     }
   }
 })
}
function workspaceSummary(page){
 const cfg=modelPort.layoutOf(page||undefined)
 const facts=[['Pages',modelPort.pageSummary().replace(/^1 pages$/,'1 page')],['Paper',modelPort.currentProject().width+' × '+modelPort.currentProject().height+' in'],['Columns',cfg.columns||layoutPort.automaticColumns[modelPort.currentProject().mode]||'Auto'],['Column gap',cfg.columnGap+' px']]
 return '<dl class="facts">'+facts.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+modelPort.esc(String(v))+'</dd></div>').join('')+'</dl>'+
   '<p class="ui-help">'+(page?'Use Style &amp; layout for this page.':'Select a box or element on the page to edit its content here.')+'</p>'
}
function workspaceFooter(){
 modelPort.$('footer').innerHTML='<span>'+modelPort.esc(modelPort.pageSummary().replace(/^1 pages$/,'1 page'))+'</span><span>'+modelPort.boxes().length+' topics</span><span>'+modelPort.sum(modelPort.boxes().map(b=>b.elements.length))+' elements</span>'+
 '<button id="issueLink" class="'+(appPort.alerts.length?'hasIssues':'')+'">'+appPort.alerts.length+' layout issues</button>'+
 '<small>Ctrl-click to multi-select &nbsp; · &nbsp; Drag blank workspace to pan</small><span id="footZoom">'+Math.round(modelPort.zoom*100)+'%</span>'
 modelPort.$('#issueLink').onclick=()=>{
   if(!modelPort.$('#showTree').matches('[aria-expanded=true]'))modelPort.$('#showTree').click()
   modelPort.$('#issues').tabIndex=-1;modelPort.$('#issues').focus();modelPort.$('#issues').scrollIntoView({block:'end'})
 }
}
function setupPanels(){
 const tree=modelPort.$('#libraryPanel'),editor=modelPort.$('#editor'),main=modelPort.$('main')
 modelPort.$('#treeTools').insertAdjacentHTML('afterbegin','<h2>Outline</h2>')
 const icons=['M6 11l6-6 6 6 M6 19l6-6 6 6','M5 15l7-7 7 7','M5 9l7 7 7-7','M6 5l6 6 6-6 M6 13l6 6 6-6','M12 2v4 M12 18v4 M2 12h4 M18 12h4 M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 11v2','M4 3h6v8H4z M14 3h6v8h-6z M4 14h6v7H4z M14 14h6v7h-6z']
 modelPort.all('#treeTools .row button').forEach((b,i)=>{b.innerHTML=chromeIcon(icons[i]);b.classList.add('ui-button','ui-icon')})
 const panels=[{side:'left',el:tree,toggle:modelPort.$('#showTree'),base:240,min:204},{side:'right',el:editor,toggle:modelPort.$('#showEditor'),base:308,min:272}]
 let mode,shown,preferred={}
 try{preferred=JSON.parse(preferencesPort.getItem('builder-panels')||'{}')||{}}catch{}
 function save(){try{preferencesPort.setItem('builder-panels',JSON.stringify(preferred))}catch{}}
 layoutPanels=()=>{
   const w=main.clientWidth,wide=w>=1040,overlay=w<800,next=wide?'both':overlay?'overlay':'single'
   if(mode!==next){mode=next;shown=wide?null:!overlay&&w>=800?(modelPort.selected()?'right':'left'):null}
   main.dataset.dock=mode
   const enabled=p=>wide?!preferred[p.side+'Closed']:p.side===shown
   let space=w-520-panels.filter(enabled).length*6
   for(const p of panels){
     const {el,toggle,side,grip,min}=p,on=enabled(p),other=panels.find(t=>t!==p)
     const max=Math.max(min,Math.min(520,space-(enabled(other)?other.min:0)))
     const size=Math.round(Math.min(max,Math.max(min,Number(preferred[side])||p.base)))
     if(on)space-=size-min
     main.style.setProperty('--'+side,on?size+'px':'0px')
     main.style.setProperty('--'+side+'Grip',on&&!overlay?'6px':'0px')
     el.hidden=!on;grip.hidden=!on||overlay
     toggle.setAttribute('aria-expanded',String(on))
     for(const [key,value] of Object.entries({min,max,now:size}))grip.setAttribute('aria-value'+key,value)
   }
 }
 for(const p of panels){
   const {side,el,toggle}=p,left=side==='left',dir=left?1:-1
   toggle.setAttribute('aria-controls',el.id)
   toggle.onclick=()=>{
     if(mode==='both'){preferred[side+'Closed']=!el.hidden;save()}
     else shown=el.hidden?side:null
     layoutPanels()
     if(!el.hidden&&mode==='overlay'){el.tabIndex=-1;el.focus({preventScroll:true})}
   }
   const g=p.grip=document.createElement('div')
   g.className='grip';g.tabIndex=0;g.role='separator'
   g.title='Resize '+(left?'outline':'inspector')+' · Arrow keys to resize · Home to reset'
   g.setAttribute('aria-label',g.title);g.setAttribute('aria-orientation','vertical');g.setAttribute('aria-controls',el.id)
   if(left)el.after(g);else el.before(g)
   function resize(w){
     preferred[side]=Math.max(p.min,Math.min(+g.getAttribute('aria-valuemax'),w));layoutPanels()
   }
   g.onpointerdown=e=>{
     const start=el.offsetWidth;g.setPointerCapture(e.pointerId)
     g.onpointermove=t=>resize(start+dir*(t.clientX-e.clientX))
     g.onlostpointercapture=()=>{g.onpointermove=null;save()}
   }
   g.ondblclick=()=>{delete preferred[side];save();layoutPanels()}
   g.onkeydown=e=>{
     if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return
     e.stopPropagation();e.preventDefault()
     if(e.key==='Home')g.ondblclick()
     else{resize(el.offsetWidth+(e.key==='ArrowRight'?1:-1)*dir*12);save()}
   }
 }
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&mode==='overlay'&&shown&&!modelPort.$('dialog[open],:popover-open,.drop[open]')){
     const t=panels.find(p=>p.side===shown).toggle
     t.click();t.focus();e.stopImmediatePropagation()
   }
 },true)
 modelPort.$('article').addEventListener('pointerdown',()=>{if(mode==='overlay'){shown=null;layoutPanels()}})
 layoutPanels()
}
 return Object.freeze({
  chromeIcon,
  mountWorkspace,
  scheduleWorkspace,
  setupPanels,
  updateScope,
  workspaceFooter,
  workspaceMenu,
  workspaceSummary
 })
}
