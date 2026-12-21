'use strict'
// Workspace state is independent of project JSON, selection and undo.
const workspaceMenu=(label,html,id='')=>'<details class="drop" '+(id?'id="'+id+'"':'')+'><summary>'+label+'</summary><div class="ui-menu">'+html+'</div></details>'
const chromeIcon=(path)=>'<svg width="17" height="17" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+path+'"/></svg>'
const panelButton=(id,name,x)=>'<button type="button" id="'+id+'" title="Toggle '+name+'" aria-label="Toggle '+name+'">'+chromeIcon('M3 4h18v16H3z M'+x+' 4v16')+'</button>'
let workspaceFrame,layoutPanels
function mountWorkspace(size){
 const menu=workspaceMenu
 actions['Select document']=()=>choose()
 $('#workspace').innerHTML='<div id="history">'+toolIcon('Undo')+toolIcon('Redo')+'</div><div id="utilities">'+
 menu('Edit',buttons('Copy|Paste|Duplicate|Find and replace'))+
 menu('Review',buttons('Whitespace|Validate'))+menu('View',buttons('Preview|Interface size|Help'))+'</div>'
 $('#file').innerHTML=menu('Project',btn('New project','New')+btn('Open project / restore backup','Open')+btn('Save project to file','Save')+btn('Save project as…','Save As'))+
 '<div id="transfer">'+btn('Import','Import Content')+menu('Export',btn('JSON / project backup','Export Content')+btn('Print / PDF','Export PDF'))+'</div>'+
 ai.replace('>Generate AI Prompt<',' aria-label="Generate AI Prompt">'+chromeIcon('M10 3Q10 11 2 12Q10 13 10 21Q11 13 19 12Q11 11 10 3 M19 2v6 M16 5h6')+'<span>Generate AI Prompt</span><')
 $('header').insertAdjacentHTML('beforeend',menu('Menu','','mainMore'))
 $('nav').innerHTML=panelButton('showTree','outline',9)+
 '<details id="target" class="drop"><summary title="Change formatting scope"><span id="scope" aria-live="polite"></span></summary><div id="parents" class="ui-menu"></div></details>'+
 menu('Insert',buttons('Add page|Add topic|New topic group|Drawing')+'<section id="inserts"></section>','insertMenu')+
 '<div id=sizes>'+size('Text','body')+size('Formula','formula')+'<small id=unit></small></div><div id=formatTools></div><div id=marks></div>'+
 '<div id="autos">'+['Auto-Pack','Auto-Fill','Auto-Cram'].map(k=>toolIcon(k,k,true)).join('')+
 menu('Options','<section id=autoFit>'+btn('Auto-Fit · Tighten boxes','Auto-Fit')+'</section>'+btn('Fit limits'),'autoOptions')+'</div>'+
 '<div id="zoomTools">'+toolIcon('−','Zoom out')+'<button title="Fit width" aria-label="Fit width" data-cmd="Fit width" id="zoom"></button>'+toolIcon('+','Zoom in')+'</div>'+
 menu('More','','formatMore')+panelButton('showEditor','inspector',15)
 $('#autoOptions summary').setAttribute('aria-label','Automatic layout options')
 $('#autoOptions summary').title='Automatic layout options'
 for(const n of all('header button,nav button'))n.classList.add('ui-button')
 $('#file .primary').classList.add('ui-primary')
 for(const [more,ids] of [['mainMore',['utilities','transfer','history','file']],['formatMore',['marks','zoomTools','sizes','autos','insertMenu','formatTools']]]){
   const m=$('#'+more)
   m.groups=ids.map(id=>{
     const el=$('#'+id),anchor=document.createComment(id)
     el.before(anchor)
     return {el,anchor}
   })
 }
 function dismiss(except){
   for(const d of all('.drop[open]'))if(!d.contains(except))d.open=false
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
   if(e.key==='Escape'&&$('.drop[open]')){
     const d=e.target.closest('.drop[open]')||$('.drop[open]')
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
 window.addEventListener('resize',()=>{dismiss();scheduleWorkspace()})
 new MutationObserver(scheduleWorkspace).observe(document.body,{attributes:true,attributeFilter:['style']})
 new MutationObserver(scheduleWorkspace).observe($('#marks'),{childList:true})
 document.fonts.ready.then(scheduleWorkspace)
}
function updateScope(kind,label,page,o){
 const one=selection.length===1,scope=$('#scope'),root=$('#parents')
 const desc=one&&o?.data?(o.data.name||o.data.type):label
 const action=$('#target summary')
 action.setAttribute('aria-label','Formatting scope · '+label)
 scope.textContent=desc;scope.title=label+' · Change formatting scope'
 root.innerHTML='<strong>'+esc(label)+'</strong>'+btn('Document','Select document')+
   (one&&page&&page!==o?btn('Page '+(doc.pages.indexOf(page)+1)+' · '+page.title,'select:'+page.id):'')+
   (one&&o?.data?btn('Box · '+parent(o).title,'select:'+parent(o).id):'')
 const b=currentBox()
 $('#inserts').innerHTML=one&&b&&!locked(b)?'<small>Inside selected box</small>'+Object.keys(types).map(k=>btn(k,'add:'+k)).join(''):''
}
function scheduleWorkspace(){
 cancelAnimationFrame(workspaceFrame)
 workspaceFrame=requestAnimationFrame(()=>{
   layoutPanels?.()
   for(const id of ['mainMore','formatMore']){
     const more=$('#'+id),bar=more.parentElement,box=more.lastElementChild
     if(more.open||bar.querySelector('.drop[open]'))continue
     // Restore original order before testing available space. Keep the real controls and listeners.
     for(const {el,anchor} of more.groups)if(el.parentNode===box)anchor.after(el)
     more.hidden=true
     for(const {el} of more.groups){
       if(bar.scrollWidth<=bar.clientWidth)break
       if(!el.offsetWidth)continue
       more.hidden=false
       if(el.matches('details'))el.open=false
       for(const d of all('.drop[open]',el))d.open=false
       box.append(el)
     }
   }
 })
}
function workspaceSummary(page){
 const cfg=layoutOf(page||undefined)
 const facts=[['Pages',pageSummary().replace(/^1 pages$/,'1 page')],['Paper',doc.width+' × '+doc.height+' in'],['Columns',cfg.columns||automaticColumns[doc.mode]||'Auto'],['Column gap',cfg.columnGap+' px']]
 return '<dl class="facts">'+facts.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(String(v))+'</dd></div>').join('')+'</dl>'+
   '<p class="ui-help">'+(page?'Use Style &amp; layout for this page.':'Select a box or element on the page to edit its content here.')+'</p>'
}
function workspaceFooter(){
 $('footer').innerHTML='<span>'+esc(pageSummary().replace(/^1 pages$/,'1 page'))+'</span><span>'+boxes().length+' topics</span><span>'+sum(boxes().map(b=>b.elements.length))+' elements</span>'+
 '<button id="issueLink" class="'+(alerts.length?'hasIssues':'')+'">'+alerts.length+' layout issues</button>'+
 '<small>Ctrl-click to multi-select &nbsp; · &nbsp; Drag blank workspace to pan</small><span id="footZoom">'+Math.round(zoom*100)+'%</span>'
 $('#issueLink').onclick=()=>{
   if(!$('#showTree').matches('[aria-expanded=true]'))$('#showTree').click()
   $('#issues').tabIndex=-1;$('#issues').focus();$('#issues').scrollIntoView({block:'end'})
 }
}
function setupPanels(){
 const tree=$('#libraryPanel'),editor=$('#editor'),main=$('main')
 $('#treeTools').insertAdjacentHTML('afterbegin','<h2>Outline</h2>')
 const icons=['M6 11l6-6 6 6 M6 19l6-6 6 6','M5 15l7-7 7 7','M5 9l7 7 7-7','M6 5l6 6 6-6 M6 13l6 6 6-6','M12 2v4 M12 18v4 M2 12h4 M18 12h4 M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 11v2','M4 3h6v8H4z M14 3h6v8h-6z M4 14h6v7H4z M14 14h6v7h-6z']
 all('#treeTools .row button').forEach((b,i)=>{b.innerHTML=chromeIcon(icons[i]);b.classList.add('ui-button','ui-icon')})
 const panels=[{side:'left',el:tree,toggle:$('#showTree'),base:240,min:204},{side:'right',el:editor,toggle:$('#showEditor'),base:308,min:272}]
 let mode,shown,preferred={}
 try{preferred=JSON.parse(localStorage.getItem('builder-panels')||'{}')||{}}catch{}
 function save(){try{localStorage.setItem('builder-panels',JSON.stringify(preferred))}catch{}}
 layoutPanels=()=>{
   const w=main.clientWidth,wide=w>=1040,overlay=w<800,next=wide?'both':overlay?'overlay':'single'
   if(mode!==next){mode=next;shown=wide?null:!overlay&&w>=800?(selected()?'right':'left'):null}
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
   if(e.key==='Escape'&&mode==='overlay'&&shown&&!$('dialog[open],:popover-open,.drop[open]')){
     const t=panels.find(p=>p.side===shown).toggle
     t.click();t.focus();e.stopImmediatePropagation()
   }
 },true)
 $('article').addEventListener('pointerdown',()=>{if(mode==='overlay'){shown=null;layoutPanels()}})
 layoutPanels()
}
