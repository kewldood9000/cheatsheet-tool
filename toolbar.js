'use strict'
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
function selectionScope(){
 const targets=selection.map(find)
 const o=targets[0],multi=targets.length>1
 const kind=!targets.length?'document':targets.some(t=>!t)?'missing':multi?'multiple':o.boxes?'page':o.elements?o.groupId&&!o.foundation?'sub-box':'topic':'element'
 const page=o&&(o.boxes?o:o.elements?parent(o):parent(parent(o)))
 const label=kind==='document'?'Document':kind==='missing'?'Unavailable':multi?targets.length+' selected':kind==='page'?'Page '+(doc.pages.indexOf(o)+1):(o.data?.type||kind)+' · '+(o.title||o.data?.name||parent(o).title)
 return {kind,label,targets,page}
}
function selectionContext(){
 const {kind,label,targets}=selectionScope()
 check(kind!=='missing','Select a current target.')
 return copy({kind,label,documentId:documentKey(),revision:revisionKey(),settings:{pages:targetCount(),mode:doc.mode,width:doc.width,height:doc.height,margins:doc.margins,layout:layoutOf(),style:doc.style,adjustments:adjustment()},
 targets:targets.map(o=>{
 const b=o.data?parent(o):o.elements?o:null,p=b?parent(b):o
 return {id:o.id,parentId:parent(o)?.id,pageId:p.id,groupId:b?.groupId,type:o.data?.type,locked:!!locked(o),
 bounds:o.boxes?safe(o):o.elements?room(o):area(o),style:style(o),layout:layoutOf(b||o)}
 })})
}
function buildToolbar(){
 const menu=(title,items)=>'<details class=drop><summary>'+title+'</summary><div>'+items+'</div></details>'
 $('#file').innerHTML=menu('Project',btn('New project','New')+btn('Open project / restore backup','Open')+btn('Save project to file','Save')+btn('Save project as…','Save As'))+
 btn('Import','Import Content')+menu('Export',btn('JSON / project backup','Export Content')+btn('Print / PDF','Export PDF'))+ai
 $('#workspace').innerHTML=toolIcon('Undo')+toolIcon('Redo')+menu('Tools',buttons('Add page|Add topic|New topic group|Drawing|Copy|Paste|Duplicate|Find and replace|Whitespace|Validate|Preview|Interface size|Help'))+
 toolIcon('−','Zoom out')+'<button title="Fit width" aria-label="Fit width" data-cmd="Fit width" id="zoom"></button>'+toolIcon('+','Zoom in')
 function close(except){all('.drop').forEach(m=>{if(m!==except)m.open=false})}
 document.addEventListener('click',e=>close(e.target.closest('.drop summary')?.parentElement))
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('.drop[open]')){close();e.stopImmediatePropagation()}},true)
 const size=(name,key)=>'<label>'+name+' <input type=number step="0.1" id="quick'+key+'" aria-label="'+name+' size" placeholder="Mixed"></label>'
 $('nav').innerHTML='<div id=scope aria-live=polite></div><div id=parents></div><div class=tools id=sizes>'+size('Text','body')+size('Formula','formula')+'<small id=unit></small></div><div id=formatTools></div><div class=tools>'+['Auto-Pack','Auto-Fill','Auto-Cram'].map(k=>toolIcon(k,k,true)).join('')+btn('Limits','Fit limits')+'</div><div id=marks></div>'
 for(const key of ['body','formula']){
 const n=$('#quick'+key)
 n.onblur=()=>syncToolbar()
 n.onchange=()=>applyQuickSize(key,n)
 n.onkeydown=e=>{
 if(e.key==='Enter')n.blur()
 if(e.key==='Escape'){e.preventDefault();n.value=n.defaultValue;n.blur();syncToolbar()}
 if(['ArrowUp','ArrowDown'].includes(e.key)){
 e.preventDefault()
 n.value=tenth(+(n.value||n.dataset.start)+(e.key==='ArrowUp'?1:-1)*(e.ctrlKey?.1:e.shiftKey?1:.5))
 applyQuickSize(key,n);n.defaultValue=n.value
 }
 }
 }
 setupHints()
}
function sizeKey(o,key){return key==='body'&&o.data?.type==='subheading'?'heading':key}
function sizeTargets(targets,key){
 return targets.flatMap(o=>o.boxes?[o,...o.boxes.flatMap(b=>[b,...b.elements])]:o.elements?[o,...o.elements]:[o])
 .filter(t=>!locked(t)&&t.data?.type!=='divider'&&(key!=='formula'||!t.data||t.data.type==='formula'||Object.values(t.data).some(x=>String(x).includes('$'))))
}
function containsLock(t){return t.locked||(t.boxes||t.elements||[]).some(containsLock)}
function points(t,key){
 const s=style(t)
 return tenth(printed(t,s)[sizeKey(t,key)]*(t.data?s.scale:1))
}
function applyQuickSize(key,input){
 const {kind,targets}=selectionScope(),n=+input.value
 if(input.value===''||!Number.isFinite(n)||kind==='missing')return syncToolbar()
 finish()
 change(()=>{
 if(kind==='document'){
 const a={...adjustment(),[key==='body'?'text':'formula']:tenth(n)}
 check(doc.style.body+a.text>0&&doc.style.heading+a.text>0&&doc.style.formula+a.formula>0,'Sizes must stay positive.')
 setAdjust(a);remeasureAll();return
 }
 const list=sizeTargets(targets,key).filter(t=>!containsLock(t))
 check(list.length&&n>0,'Choose a positive point size for an unlocked target.')
 // Resolve every baseline before updating inherited styles.
 const edits=list.map(t=>{
 const s=style(t),scale=t.data?s.scale:1,k=sizeKey(t,key)
 const value=s[k]+(n-points(t,key))/scale
 check(value>0,'Reduce the document adjustment first.')
 return {t,k,value}
 })
 for(const {t,k,value} of edits)t.style[k]=value
 for(const e of list)if(e.data&&!e.sizeLock)e.h=measure(e,style(e)).h
 })
}
function syncToolbar(){
 $('#zoom').textContent=Math.round(zoom*100)+'%'
 $('[data-cmd="Whitespace"]').setAttribute('aria-pressed',heat)
 for(let [cmd,stack] of [['Undo',undo],['Redo',redo]])$('#workspace [data-cmd="'+cmd+'"]').disabled=!stack.length
 const {kind,label,targets,page}=selectionScope(),global=kind==='document',o=targets[0]
 $('#scope').textContent=label;$('#scope').title=label+' · Click outside the paper for document settings'
 $('#parents').innerHTML=targets.length===1&&page&&page!==o?(o.data?btn('↑ Box','select:'+parent(o).id):'')+btn('↑ Page','select:'+page.id):''
 $('#unit').textContent=global?'Δ pt':'pt'
 for(const key of ['body','formula']){
 const n=$('#quick'+key),values=global?[adjustment()[key==='body'?'text':'formula']]:kind==='missing'?[]:sizeTargets(targets,key).filter(t=>!containsLock(t)).map(t=>points(t,key))
 n.disabled=!values.length
 n.dataset.start=values[0]??0
 if(document.activeElement!==n)n.value=values.every(v=>v===values[0])?values[0]??'':''
 if(document.activeElement!==n)n.defaultValue=n.value
 n.title=n.disabled?'No editable '+key+' in this selection':global?'Document adjustment from baseline (pt)':new Set(values).size>1?'Mixed sizes · enter a point size to unify':'Selected size in points'
 }
 for(const cmd of ['Auto-Pack','Auto-Cram','Auto-Fill']){
 const b=$('nav [data-cmd="'+cmd+'"]')
 const reason=global?'':!o||targets.every(locked)?'Select an unlocked object.':''
 b.disabled=!!reason;b.title=reason||b.dataset.hint||cmd
 if(reason)b.setAttribute('aria-description',reason)
 else if(b.dataset.hint)b.setAttribute('aria-description',b.dataset.hint)
 }
}
function renderFormatPanel(o){
 const root=$('#formatPanel'),multi=selection.length>1
 root.ontoggle=null
 if(root.matches(':popover-open'))root.hidePopover()
 $('#marks').replaceChildren()
 $('#formatTools').innerHTML=o?'<button popovertarget="formatPanel">Style & layout</button>':
 btn('Styles','Formatting')+btn('Type options','Text and formula sizes')+btn('Layout','Layout settings')+buttons('Page setup|Page numbers')+btn('Tighten boxes','Auto-Fit')
 root.replaceChildren()
 if(!o)return
 let html='<div class=row><strong>'+esc(selectionScope().label)+'</strong><button popovertarget="formatPanel" popovertargetaction="hide">Close</button></div>'
 if(!multi&&!o.boxes)html+=field('Locked',o.locked,'locked')
 html+='<fieldset '+(!multi&&locked(o)?'disabled':'')+'>'
 if(!multi){
 if(o.elements){
 html+=field('Resize',o.resize,'resize',['Preserve','Reflow','Scale','Repack'])+btn('Fit box')+(o.groupId?btn('Repack whole group','Repack group'):'')
 if(o.section)html+=field('Section outline',!!o.outline,'outline')+field('Show section title',!!o.sectionTitle,'sectionTitle')
 }
 if(o.data){
 html+=frameControls(o)
 if(o.data.type==='table')html+='<div id=widths></div>'
 if(o.data.type==='formula')html+=field('Display equation',o.data.display,'data.display')
 if(o.data.type==='graph')for(const k of ['ratio','grid','stem'])html+=field(k,o.data[k],'data.'+k)
 }
 if(!o.boxes){
 const dest=o.data?boxes():doc.pages
 html+='<label>Move to<select id=dest>'+dest.map((t,i)=>'<option value="'+esc(t.id)+'" '+(t===parent(o)?'selected':'')+'>'+ (i+1)+' '+esc(t.boxes?pageLabel(t):t.title)+'</option>').join('')+'</select></label>'+field('Allow overlap',!!o.overlap,'overlap')
 }
 html+='<div class=row>'+buttons('Earlier|Later')+(o.boxes?btn('Fit page'):buttons('To front|To back'))+'</div>'
 }else if(selection.every(id=>parent(find(id))===parent(o)))html+='<div class=row>'+buttons('Left|Top|Space X|Space Y|Fit selected')+'</div>'
 html+='<details><summary>Formatting overrides</summary>'+localStyles(o)+btn('Reset overrides')+'</details></fieldset>'
 root.innerHTML=html+localLayout(o)
 root.ontoggle=event=>{
 if(event.newState==='closed'&&$('#pendingBar [data-cmd="Reset selection"]')?.disabled===false){
 // A light dismiss cancels a staged preview without altering the selected object.
 draw();audit();inspect()
 }
 }
 if(multi){
 const targets=selection.map(find)
 for(const n of all('[data-key]',root)){
 const k=n.dataset.key
 const values=targets.map(t=>k==='inside'?layoutOf(t).inside:style(t)[k.slice(6)])
 if(new Set(values).size>1){
 if(n.type==='checkbox')n.indeterminate=true
 else if(n.tagName==='SELECT')n.add(new Option('Mixed','',true,true),0)
 else {n.value='';n.placeholder='Mixed'}
 }
 }
 }
}
