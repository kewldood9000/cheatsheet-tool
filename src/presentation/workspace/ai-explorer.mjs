// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createAiExplorer({aiPort,appPort,dialogsPort,modelPort,revisionsPort,workspacePort}){
// Browsing is a presentation hierarchy, not an authorization hierarchy.
// Legacy groups retain their page-local grouping. Logical branches use the
// canonical academic order independently of physical page allocation.
const aiRoot='@document'
const aiTypeLabel=t=>({'document':'Document','page':'Page','topic':'Content box','sub-box':'Sub-box','branch':'Academic branch','multiple':'Multiple selection'}[t]||t.charAt(0).toUpperCase()+t.slice(1))
const aiIconPaths={
 document:'M6 2h9l5 5v15H6z M15 2v5h5 M9 12h8 M9 16h8',
 page:'M5 3h14v18H5z M8 7h8 M8 10h8',
 topic:'M3 5h7l2 3h9v13H3z M3 10h18',
 'sub-box':'M3 5h7l2 3h9v13H3z M7 14h10v4H7z',
 text:'M4 5h16 M4 9h16 M4 13h12 M4 17h16',
 formula:'M17 3H5l7 9-7 9h12 M17 3v4 M17 21v-4',
 table:'M3 4h18v16H3z M3 9h18 M3 14h18 M10 4v16 M16 4v16',
 graph:'M3 3v18h18 M6 16l5-7 4 4 5-7',
 image:'M3 4h18v16H3z M5 17l5-6 4 4 3-3 4 5 M15 8h1',
 diagram:'M3 3h7v6H3z M14 15h7v6h-7z M7 9v9h7',
 procedure:'M4 5h2 M4 12h2 M4 19h2 M9 5h11 M9 12h11 M9 19h11',
 definition:'M3 4h8v16H3z M13 5h8 M13 10h8 M13 15h8',
 example:'M4 3h16v18H4z M8 7h8 M8 11h8 M8 15h4',
 warning:'M12 3 22 21H2z M12 9v5 M12 17h.01',
 condition:'M12 2 22 12 12 22 2 12z M9 12l2 2 4-4',
 variables:'M5 5h2l4 14h2l5-14h2 M4 19h3',
 subheading:'M5 4v16 M19 4v16 M5 12h14',
 divider:'M3 12h18',
 back:'M10 4 2 12l8 8 M3 12h18',
 up:'M4 10l8-8 8 8 M12 3v18',
 locate:'M12 2v4 M12 18v4 M2 12h4 M18 12h4 M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z'
}
const aiIcon=t=>workspacePort.chromeIcon(aiIconPaths[t]||aiIconPaths.text)
function aiTree(){
 const nodes=new Map()
 const add=(id,parent,type,name,segment,container,alias='',position='')=>{
  const n={id,parent,type,name,segment,container,alias,position,children:[]}
  nodes.set(id,n)
  return n
 }
 add(aiRoot,null,'document',modelPort.currentProject().title,'Document — '+modelPort.currentProject().title,true)
 const logical=modelPort.logicalMode()?modelPort.logicalIndex():null
 if(logical)for(const r of logical.records.values())if(r.kind==='group')add(r.object.id,r.parentId||aiRoot,'branch',r.object.title,r.object.title,true,r.object.label||'')
 modelPort.currentProject().pages.forEach((p,i)=>{
  add(p.id,aiRoot,'page','Page '+(i+1)+' — '+p.title,'Page '+(i+1)+' — '+p.title,true)
  const bases=new Map(p.boxes.filter(b=>b.groupId&&b.foundation).map(b=>[b.groupId,b]))
  for(const [j,b] of p.boxes.entries()){
   const g=modelPort.groupFor(b),sub=!!b.groupId&&!b.foundation,base=bases.get(b.groupId)
   const name=(b.label?b.label+' ':'')+b.title
   const alias=sub?g?.title||'':''
   const segment=(sub?'Sub-box ':'Content box ')+(j+1)+' — '+name+(!base&&alias?' ('+alias+')':'')
   add(b.id,logical&&b.groupId?b.groupId:sub&&base?base.id:p.id,sub?'sub-box':'topic',name,segment,true,alias,(sub?'Sub-box ':'Content box ')+(j+1))
   b.elements.forEach((e,k)=>{
    const d=e.data
    const preview=String(d.text||d.latex||d.caption||d.steps?.[0]||d.problem||d.definitions?.[0]||d.curves?.[0]||aiTypeLabel(d.type))
    const name=String(d.name||d.title||(preview.length>100?preview.slice(0,100)+'…':preview))
    add(e.id,b.id,d.type,name,(k+1)+' — '+aiTypeLabel(d.type)+' — '+name,false,'',aiTypeLabel(d.type)+' · Element '+(k+1))
   })
  }
 })
 for(const n of nodes.values())if(n.parent)nodes.get(n.parent).children.push(n.id)
 if(logical){
  for(const r of logical.records.values())if(r.kind==='group')
   nodes.get(r.object.id).children=logical.members(r.object.id).map(c=>c.object.id)
  const root=nodes.get(aiRoot),groups=logical.members(null).filter(r=>r.kind==='group').map(r=>r.object.id)
  root.children=[...groups,...root.children.filter(id=>nodes.get(id).type!=='branch')]
 }
 function path(n){return n.path??=(n.parent?path(nodes.get(n.parent))+' > ':'')+n.segment}
 for(const n of nodes.values()){path(n);n.search=(n.path+' '+n.alias+' '+aiTypeLabel(n.type)+' '+n.id+' '+(modelPort.find(n.id)?.methodIds||[]).join(' ')).toLowerCase()}
 return nodes
}
function cancelAIExplorerClick(ex=aiPort.aiDialog?.explorer){
 if(ex){clearTimeout(ex.pending);ex.pending=null;ex.pendingId=null;for(const n of modelPort.all('.ai-target-row[data-pending]'))n.removeAttribute('data-pending')}
}
function aiExplorerReset(ex,nodes,key,documentChanged=false){
 cancelAIExplorerClick(ex)
 ex.nodes=nodes
 const valid=id=>nodes.get(id)?.container
 if(documentChanged)ex.location=aiRoot
 else if(!valid(ex.location))ex.location=nodes.get(key)?.parent||aiRoot
 ex.history=documentChanged?[]:ex.history.filter(valid)
 if(documentChanged)ex.query=''
}
function aiExplorerMount(ex){
 modelPort.$('#aiExplorer').innerHTML='<div class="ai-explorer-tools"><button type=button id=aiBack aria-label="Back">'+aiIcon('back')+'Back</button><button type=button id=aiUp aria-label="Up to parent">'+aiIcon('up')+'Up</button><input type=search id=aiSearch aria-label="Search all targets" placeholder="Search all targets"><button type=button id=aiClear>Clear</button></div><div id=aiBreadcrumbs aria-label="Browsing location"></div><div id=aiFolder role=group aria-label="Targets in browsing location" tabindex="-1"></div><div class="ai-explorer-footer"><small id=aiCount role=status></small><button type=button id=aiSelectContainer>Select Current Container</button></div><small class=ai-explorer-help>Click selects · Double-click opens folders. Keyboard: Space selects; Enter opens or selects.</small>'
 modelPort.$('#aiSearch').value=ex.query
 modelPort.$('#aiSearch').oninput=e=>{cancelAIExplorerClick(ex);ex.query=e.target.value;aiExplorerRender(ex)}
 modelPort.$('#aiClear').onclick=()=>{cancelAIExplorerClick(ex);ex.query='';aiExplorerRender(ex);modelPort.$('#aiSearch').focus()}
 modelPort.$('#aiBack').onclick=()=>{cancelAIExplorerClick(ex);const id=ex.history.pop();if(id)aiExplorerNavigate(ex,id,{back:true})}
 modelPort.$('#aiUp').onclick=()=>{const n=ex.nodes.get(ex.location);if(n.parent)aiExplorerNavigate(ex,n.parent)}
 modelPort.$('#aiSelectContainer').onclick=()=>aiCommitTarget(ex.location)
 aiExplorerRender(ex)
}
function aiExplorerNavigate(ex,id,{back=false,focusId=null}={}){
 if(ex!==aiPort.aiDialog?.explorer||!ex.nodes.get(id)?.container)return
 cancelAIExplorerClick(ex)
 if(!back&&id!==ex.location)ex.history.push(ex.location)
 ex.location=id;ex.query=''
 aiExplorerRender(ex)
 const row=focusId&&modelPort.all('.ai-target-row').find(n=>n.dataset.target===focusId)
 ;(row||modelPort.$('#aiFolder')).focus({preventScroll:true})
 if(row)row.scrollIntoView({block:'nearest'})
}
function aiExplorerRender(ex){
 const folder=modelPort.$('#aiFolder'),loc=ex.nodes.get(ex.location),q=ex.query.trim().toLowerCase()
 if(!folder||!loc)return
 modelPort.$('#aiSearch').value=ex.query
 modelPort.$('#aiClear').hidden=!ex.query
 modelPort.$('#aiBack').disabled=!ex.history.length
 modelPort.$('#aiUp').disabled=!loc.parent
 const crumbs=[]
 for(let n=loc;n;n=ex.nodes.get(n.parent))crumbs.unshift(n)
 modelPort.$('#aiBreadcrumbs').replaceChildren(...crumbs.flatMap((n,i)=>{
  const b=document.createElement('button');b.type='button';b.textContent=n.id===aiRoot?'Document':n.name
  b.title=n.segment;b.dataset.location=n.id;b.onclick=()=>aiExplorerNavigate(ex,n.id)
  if(n===loc)b.setAttribute('aria-current','location')
  if(!i)return [b]
  const mark=document.createElement('span');mark.textContent='›';mark.setAttribute('aria-hidden','true')
  return [mark,b]
 }))
 const results=q?[...ex.nodes.values()].filter(n=>q.split(/\s+/).every(term=>n.search.includes(term))):loc.children.map(id=>ex.nodes.get(id)).sort((a,b)=>Number(b.container)-Number(a.container))
 folder.replaceChildren()
 folder.setAttribute('aria-label',q?'Search results':'Contents of '+loc.name)
 const frag=document.createDocumentFragment()
 for(const n of results){
  const wrap=document.createElement('div');wrap.className='ai-target-item'
  const b=document.createElement('button');b.type='button';b.className='ai-target-row';b.dataset.target=n.id
  b.setAttribute('aria-label',n.segment+(q?' in '+(ex.nodes.get(n.parent)?.path||'Document'):''))
  b.innerHTML=aiIcon(n.type)+'<span class=ai-target-text><strong>'+modelPort.esc(n.name)+'</strong><small>'+modelPort.esc((n.position||aiTypeLabel(n.type))+(n.container?' · '+n.children.length+(n.children.length===1?' item':' items'):'')+(q?' · '+(ex.nodes.get(n.parent)?.path||'Document root'):n.alias?' · '+n.alias:''))+'</small></span><span class=ai-selected-mark aria-hidden=true>✓</span>'
  b.onclick=e=>{
   cancelAIExplorerClick(ex)
   if(e.detail===0||!n.container){aiCommitTarget(n.id);return}
   if(e.detail>1)return
   const revision=ex.revision
   ex.pendingId=n.id
   b.dataset.pending='true'
   ex.pending=setTimeout(()=>{
    cancelAIExplorerClick(ex)
    if(ex===aiPort.aiDialog?.explorer&&dialogsPort.modal.open&&modelPort.$('#aiExplorer')&&revision===revisionsPort.revisionKey())aiCommitTarget(n.id)
   },550)
  }
  b.ondblclick=e=>{if(n.container){e.preventDefault();cancelAIExplorerClick(ex);aiExplorerNavigate(ex,n.id)}}
  b.onkeydown=e=>{
   if(e.key==='Enter'||e.key===' '){
    e.preventDefault();e.stopPropagation();cancelAIExplorerClick(ex)
    if(e.key==='Enter'&&n.container)aiExplorerNavigate(ex,n.id);else aiCommitTarget(n.id)
   }else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
    e.preventDefault();e.stopPropagation()
    const rows=modelPort.all('.ai-target-row',folder),index=rows.indexOf(b)
    rows[e.key==='Home'?0:e.key==='End'?rows.length-1:Math.max(0,Math.min(rows.length-1,index+(e.key==='ArrowDown'?1:-1)))].focus()
   }
  }
  wrap.append(b)
  if(q&&n.parent){
   const locate=document.createElement('button');locate.type='button';locate.className='ai-locate';locate.title='Show in folder';locate.setAttribute('aria-label','Show '+n.segment+' in folder');locate.innerHTML=aiIcon('locate')
   locate.onclick=()=>aiExplorerNavigate(ex,n.parent,{focusId:n.id});wrap.append(locate)
  }
  frag.append(wrap)
 }
 if(!results.length){const p=document.createElement('p');p.textContent=q?'No matching targets. Try another search.':'This container is empty.';frag.append(p)}
 folder.append(frag);folder.scrollTop=0
 modelPort.$('#aiCount').textContent=results.length+(q?' search result':' item')+(results.length===1?'':'s')
 aiExplorerMark()
 if(!q)aiExplorerReveal()
}
function aiExplorerReveal(){
 const folder=modelPort.$('#aiFolder'),row=modelPort.all('.ai-target-row',folder).find(b=>b.dataset.target===aiPort.aiDialog.key)
 if(!row)return
 const bounds=folder.getBoundingClientRect(),r=row.getBoundingClientRect()
 if(r.bottom>bounds.bottom)folder.scrollTop+=r.bottom-bounds.bottom+6
 if(r.top<bounds.top)folder.scrollTop+=r.top-bounds.top-6
}
function aiExplorerMark(){
 const key=aiPort.aiDialog?.invalid?null:aiPort.aiDialog?.key
 for(const button of modelPort.all('.ai-target-row'))button.setAttribute('aria-pressed',String(button.dataset.target===key))
 const ex=aiPort.aiDialog?.explorer
 if(ex&&modelPort.$('#aiSelectContainer'))modelPort.$('#aiSelectContainer').setAttribute('aria-pressed',String(ex.location===key))
}
function aiExplorerSummary(){
 const s=aiPort.aiDialog,ex=s.explorer,n=ex.nodes.get(s.key)
 modelPort.$('#aiCommitted').dataset.target=s.invalid?'':s.key
 modelPort.$('#aiTargetName').innerHTML=s.invalid?'Target unavailable':s.key==='@multiple'?aiIcon('topic')+modelPort.esc(s.scope.targets.length+' selected objects'):n?aiIcon(n.type)+modelPort.esc(n.name):'Target unavailable'
 modelPort.$('#aiTargetType').textContent=s.invalid?'Select or refresh a current target.':s.key==='@multiple'?'Multiple selection':n?aiTypeLabel(n.type):''
 modelPort.$('#targetPath').textContent=s.invalid?'No prompt can be generated until the target is refreshed.':s.key==='@multiple'?modelPort.selection.map(id=>ex.nodes.get(id)?.path).join(' • '):n?.path||''
 modelPort.$('#aiScopeHint').hidden=s.invalid||!n?.children.some(id=>ex.nodes.get(id)?.type==='sub-box')
 aiExplorerMark()
}
function aiCommitTarget(id){
 const s=aiPort.aiDialog,ex=s?.explorer
 if(!ex||!dialogsPort.modal.open||!modelPort.$('#aiExplorer'))return
 cancelAIExplorerClick(ex)
 if(ex.documentId!==revisionsPort.documentKey()||ex.revision!==revisionsPort.revisionKey()){aiPort.syncAI();return}
 if(!ex.nodes.has(id)||id!==aiRoot&&!modelPort.find(id)){aiPort.aiInvalid('This target no longer exists. Select a current target.');return}
 if(!s.invalid&&id===s.key)return
 ex.committing=true
 try{appPort.choose(id===aiRoot?null:modelPort.find(id),true);if(aiPort.aiDialog.invalid)aiPort.aiSelector({fromExplorer:true,reset:true})}
 finally{ex.committing=false}
}
 return Object.freeze({
  aiExplorerMount,
  aiExplorerRender,
  aiExplorerReset,
  aiExplorerReveal,
  aiExplorerSummary,
  aiRoot,
  aiTree,
  cancelAIExplorerClick
 })
}
