// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createStudio({appPort,automaticPort,dialogsPort,groupsPort,layoutPort,modelPort,paperPort,renderPort,settingsPort,surfacesPort,typographyPort,workspacePort,filesPort,preferencesPort}){
let fileSaveInProgress=false,fileHandle=null,thumbs=false,proposal,proposalToken,searchTerm=''
async function manualSave(as=false){
 if(fileSaveInProgress){modelPort.notice("A save is already in progress. Save again when it finishes.");return}
 fileSaveInProgress=true
 const {source,token}=modelPort.projectSession.begin('file-save'),serial=JSON.stringify(source,null,2),suggestedName=source.title.replace(/[\\/:*?"<>|]/g,'-')+'.project.json'
 try{
 if(!filesPort.canSave()){appPort.download(suggestedName,serial);modelPort.projectSession.cancel(token);modelPort.notice('Project downloaded');return}
 const handle=(!as&&fileHandle)||await filesPort.savePicker({suggestedName,types:[{description:'Editable project',accept:{'application/json':['.json']}}]})
 if(!modelPort.projectSession.isCurrent(token)){modelPort.projectSession.cancel(token);modelPort.notice('Document changed. Save again.');return}
 modelPort.notice('Saving…')
 const w=await handle.createWritable();await w.write(serial);await w.close()
 if(modelPort.projectSession.isCurrent(token)){fileHandle=handle;modelPort.notice('Saved to file')}
 else modelPort.notice('Saved earlier version; active document has changed')
 modelPort.projectSession.cancel(token)
 }catch(err){const current=modelPort.projectSession.isCurrent(token);modelPort.projectSession.cancel(token);if(current&&err.name!=='AbortError'){modelPort.notice('Save failed');if(confirm('Could not write this file. Download a project copy?'))appPort.download(suggestedName,serial)}}
 finally{fileSaveInProgress=false}
}
const members=b=>b?.section?modelPort.parent(b).boxes.filter(x=>x.section===b.section):b?[b]:[]
const sectionKey=(p,name)=>'group:'+p.id+':'+name
const sections=p=>[...new Set(p.boxes.map(b=>b.section||''))]
function reveal(o,project=modelPort.currentProject()){
 if(!o)return
 let p=modelPort.currentPage(project),b=modelPort.currentBox(project)
 for(let id of ['root',p.id,sectionKey(p,b?.groupId||b?.section||''),b?.id])appPort.fold.delete(id)
}
function navigate(){
 let row=(o,text)=>appPort.btn((appPort.alerts.some(x=>x[0]===o.id)?'⚠ ':'')+(modelPort.locked(o)?'◆ ':'')+(text||o.title||o.data?.name||o.data?.text?.slice(0,26)||o.data?.type||'Untitled'),'select:'+o.id,modelPort.selection.includes(o.id)?'on':'')
 let branch=(id,title,sub)=>'<details data-tree="'+modelPort.esc(id)+'" '+(appPort.fold.has(id)?'':'open')+'><summary>'+title+'</summary>'+sub+'</details>'
 let tree=modelPort.currentProject().pages.map((p,i)=>branch(p.id,row(p,(i+1)+' · '+modelPort.pageLabel(p)),groupsPort.groupTree(p,branch,row)+sections(p).map(name=>{
 let list=p.boxes.filter(b=>!b.groupId&&(b.section||'')===name);if(!list.length)return ''
 return branch(sectionKey(p,name),appPort.btn(name||'Ungrouped','group:'+list[0].id),list.map(b=>branch(b.id,row(b),b.elements.map(e=>row(e)).join(''))).join(''))
 }).join(''))).join('')
 if(searchTerm)tree=modelPort.objects().filter(o=>searchable(o).toLowerCase().includes(searchTerm.toLowerCase())).map(o=>row(o,(o.title||o.data?.type)+' · '+searchable(o).slice(0,55))).join('')||'No matches'
 else tree=branch('root',appPort.btn('Document','Select document',modelPort.selection.length?'':'on'),tree)
 modelPort.$('#outline').innerHTML=(modelPort.excess()?'<div class=budget>'+modelPort.pageSummary()+appPort.btn('Remove empty placeholders')+'</div>':'')+tree
 for(const n of modelPort.all('#outline button.on'))n.setAttribute('aria-current','true')
 if(thumbs)miniatures(modelPort.$('#thumbs'),170,true)
}
function searchable(o){
 if(!o.data)return [o.title,o.section].filter(Boolean).join(' ')
 return Object.entries(o.data).filter(([k])=>!['id','src'].includes(k)).map(([,v])=>String(v)).join(' ')
}
function treeLevel(level){
 let nodes=modelPort.all('#outline details'),depth=n=>{let d=0;while(n=n.parentElement.closest('details'))d++;return d}
 if(level==='more')level=Math.min(3,...nodes.filter(n=>!n.open).map(depth))
 if(level==='less')level=Math.max(-1,...nodes.filter(n=>n.open).map(depth))-1
 for(let n of nodes){n.open=depth(n)<=level;if(n.open)appPort.fold.delete(n.dataset.tree);else appPort.fold.add(n.dataset.tree)}
}
function miniatures(host,width,link=false,project=modelPort.currentProject()){
 host.replaceChildren()
 for(let [i,p] of project.pages.entries()){
 let outer=document.createElement('div'),clone=renderPort.node(p).cloneNode(true),z=width/(96*project.width)
 clone.style.transform='scale('+z+')';clone.querySelectorAll('canvas,.safe,.handle,.guide').forEach(n=>n.remove())
 clone.querySelectorAll('.sel,.err').forEach(n=>n.classList.remove('err'))
 outer.className='mini';outer.style.cssText='width:'+width+'px;height:'+width*project.height/project.width+'px'
 outer.append(clone);host.append('Page '+(i+1),outer)
 if(link)outer.onclick=()=>appPort.choose(p,true)
 }
 if(host.closest('dialog'))surfacesPort.fitDialogPages(host,width,project)
}
function layoutMetrics(warnings,automatic,project=modelPort.currentProject()){
 const {boxes}=modelPort.projectQueries(project)
 const space=layoutPort.layoutDocumentSpace(project.pages,{},project),items=boxes().flatMap(b=>b.elements)
 const {usable,boxed,free}=space
 const count=re=>warnings.filter(([,w])=>re.test(w)).length
 const sizes=items.map(e=>typographyPort.smallestType(e,project)).filter(Number.isFinite)
 const metrics={'Pages used':space.used,'Boxed area':Math.round(100*boxed/(usable||1))+'%','Estimated free area':Math.round(100*free/(usable||1))+'%',
 'Overlap':count(/Overlap|Drawing collision|Page number collision/),'Clipping risk':count(/overflow|Outside topic/),'Margin issues':count(/margin|outside page/),'Smallest body or math':sizes.length?+Math.min(...sizes).toFixed(2)+' pt':'-','Total issues':warnings.length}
 if(automatic?.mode==='fill'){
   const s=layoutPort.layoutDocumentSpace(layoutPort.fillPages(automatic.scope,automatic.opts,project),{rendered:true},project)
   metrics['Printed content (scope)']=layoutPort.fillPercent(s,'content').toFixed(1)+'%'
   metrics['Blank in frames (scope)']=(100*Math.max(0,s.boxed-s.content)/(s.usable||1)).toFixed(1)+'%'
 }
 return metrics
}
function cancelLayoutProposal(){
 if(proposalToken)modelPort.projectSession.cancel(proposalToken)
 proposal=null;proposalToken=null
}
function propose(draft,view,automatic,token){
 proposal=null
 proposalToken=token
 const metrics=layoutMetrics(appPort.alerts,automatic)
 const before=modelPort.currentProject()
 dialogsPort.show('Review layout','<div class=row>'+appPort.btn('Apply layout','Apply layout','primary')+appPort.btn('Cancel','Close')+'<span id=delta></span></div><div class="split compare"><div>Before<div id=before></div></div><div>Proposed<div id=after></div></div></div>')
 const width=Math.min(340,Math.max(108,Math.floor((innerWidth-100)/2)))
 miniatures(modelPort.$('#before'),width)
 try{

 if(view)draft.view=view
 modelPort.checkProject(draft)
 renderPort.withRenderedCandidate(draft,()=>{
 const warnings=automatic?automaticPort.validateAutomatic(automatic.scope,automatic.mode,automatic.opts,automatic.contract,automatic.beforeWarnings,draft):layoutPort.validate(draft),after=layoutMetrics(warnings,automatic,draft)
 proposal=modelPort.projectSession.stage(token,draft)
 if(!proposal){dialogsPort.modal.close();modelPort.notice("No changes to apply.");return}
 modelPort.$('#delta').textContent=(warnings.length?warnings.length+' issues · check before applying':'No layout issues')+' · '+modelPort.pageSummary(draft)
 modelPort.$('.compare',dialogsPort.modal).insertAdjacentHTML('beforebegin','<div class=stats>'+Object.keys(metrics).map(k=>'<div>'+k+'<strong>'+metrics[k]+' → '+after[k]+'</strong></div>').join('')+'</div>')
 miniatures(modelPort.$('#after'),width,false,draft)
 if(JSON.stringify(before.adjustments)!==JSON.stringify(draft.adjustments))modelPort.$('#delta').textContent+=' · '+typographyPort.typeSummary(draft)
 })
 }catch(e){modelPort.projectSession.cancel(token);dialogsPort.modal.close();alert(e.message)}
}
function alignGuide(o,k,v,project=modelPort.currentProject()){
 const {siblings}=modelPort.projectQueries(project)
 const size=k==='x'?'w':'h'
 const edge=layoutPort.area(o,project);for(const line of [edge[k],edge[k]+edge[size]-o[size]])if(Math.abs(v-line)<4/modelPort.zoom)return {v:line,line}
 for(let t of siblings(o))if(!modelPort.selection.includes(t.id))for(let f of [0,.5,1])for(let g of [0,1,.5]){
 let line=t[k]+f*t[size],x=line-g*o[size]
 if(Math.abs(v-x)<4/modelPort.zoom)return {v:x,line}
 }}
function transfer(e,drag){
 const project=drag.draft,{find,locked,parent,siblings}=modelPort.projectQueries(project)
 if(drag.handle||drag.items.length!==1)return
 let [o,old]=drag.items[0],target=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n.matches(o.data?'.box':'.page'))
 if(!target)return
 let dest=find(target.dataset.id)
 if(!dest||locked(dest))return
 if(!o.data){
 let hover=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n.matches('.box')&&n.dataset.id!==o.id)
 if(hover){let other=find(hover.dataset.id);if(other&&other.section!==o.section)o.section=other.section||''}
 }
 if(parent(o)===dest)return
 let r=(o.data?modelPort.$('.inner',target):target).getBoundingClientRect(),list=siblings(o)
 list.splice(list.indexOf(o),1);(dest.elements||dest.boxes).push(o)
 o.x=(e.clientX-r.left)/modelPort.zoom-8;o.y=(e.clientY-r.top)/modelPort.zoom-5;layoutPort.clamp(o,project);reveal(o,project)
}
function utilization(){
 const count=layoutPort.overflowIds(appPort.alerts).size
 const fix=modelPort.$('#fixOverflow')
 if(fix&&fix.dataset.reportFor!==String(count))modelPort.$('#fixResult').textContent=''
 if(fix){fix.disabled=!count;fix.textContent='Fix all overflow'+(count?' ('+count+')':'')}
 let viewport=modelPort.$('article').getBoundingClientRect(),p=modelPort.currentPage(),largest=0
 for(let t of modelPort.currentProject().pages){let r=renderPort.node(t).getBoundingClientRect(),h=Math.min(r.bottom,viewport.bottom)-Math.max(r.top,viewport.top);if(h>largest){p=t;largest=h}}
 const {usable,boxed,free}=layoutPort.layoutPageSpace(p)
 modelPort.$('#usage').textContent='Page '+(1+modelPort.currentProject().pages.indexOf(p))+' · '+Math.round(100*boxed/usable)+'% boxed · '+Math.round(100*free/usable)+'% free'
}
function importOptions(){
 return '<div id="destinations"><label>Destination<select id="where">'+modelPort.currentProject().pages.map((p,i)=>'<option value="'+p.id+'" '+(p===modelPort.currentPage()?'selected':'')+'>Page '+(i+1)+'</option>'+p.boxes.map(b=>'<option value="'+b.id+'">'+(i+1)+' / '+modelPort.esc(b.title)+'</option>').join('')).join('')+'</select></label><label>Section name<input id="incoming" list="known" placeholder="Optional"></label><datalist id="known">'+[...new Set(modelPort.boxes().map(b=>b.section).filter(Boolean))].map(v=>'<option>'+modelPort.esc(v)+'</option>').join('')+'</datalist></div>'
}
function importSettings(){
 let v=dialogsPort.values(),where=modelPort.$('#where').value
 if(v.target==='Selected topic'&&!modelPort.find(where)?.elements)where=modelPort.currentBox()?.id
 return {where,preset:settingsPort.presetList().get(v.layoutPreset),section:modelPort.$('#incoming').value.trim()}
}
function duplicates(a){
 if(modelPort.$('#incoming')&&(modelPort.$('#incoming').value===''&&(a.document?.importMode==='append')))modelPort.$('#incoming').value=a.document?.title||a.topics[0].title
 const seen=new Set(),matches=[]
 function visit(d,report){
 let value=d.latex||d.text||d.steps?.join(' ')
 if(!value)return
 let key=value.trim().replace(/\s+/g,' ')
 if(report&&seen.has(key))matches.push(value)
 seen.add(key)
 }
 modelPort.boxes().forEach(b=>b.elements.forEach(e=>visit(e.data,false)))
 a.topics.forEach(t=>t.elements.forEach(d=>visit(d,true)))
 return matches.length?'<details class=budget><summary>'+matches.length+' possible repeats · kept on import</summary>'+matches.map(modelPort.esc).join('<br>')+'</details>':''
}
function replaceTerms(){
 let from=modelPort.$('#term').value,to=modelPort.$('#replacement').value
 if(!from)return
 let replace=x=>Array.isArray(x)?x.map(replace):typeof x==='string'?x.split(from).join(to):x
 appPort.change(project=>{const {objects,locked}=modelPort.projectQueries(project);for(let o of objects())if(!locked(o)){
 if(o.title)o.title=replace(o.title)
 if(o.data)for(let k of Object.keys(o.data))if(!['src','type','id'].includes(k))o.data[k]=replace(o.data[k])
 }})
 dialogsPort.modal.close()
}
function acceptOpen(token,project,handle=null){
 if(!modelPort.projectSession.isCurrent(token)){modelPort.projectSession.cancel(token);modelPort.notice('Document changed. Open again.');return false}
 modelPort.projectSession.commit(token,project);fileHandle=handle;modelPort.selection=[];appPort.refresh();return true
}
async function openProject(){
 if(!filesPort.canOpen())return modelPort.$('#open').click()
 const {token}=modelPort.projectSession.begin('file-open')
 try{
 let [handle]=await filesPort.openPicker({types:[{description:'Cheatsheet project',accept:{'application/json':['.json']}}]})
 let a=modelPort.checkProject(JSON.parse(await (await handle.getFile()).text()))
 acceptOpen(token,a,handle)
 }catch(err){modelPort.projectSession.cancel(token);if(err.name!=='AbortError'){if(err.name==='SecurityError')modelPort.$('#open').click();else alert(err.message)}}
}
function startStudio(){
 dialogsPort.modal.addEventListener("close",()=>{if(!dialogsPort.modal.open)cancelLayoutProposal()})
 appPort.actions['Fix all overflow']=layoutPort.fixAllOverflow
 Object.assign(appPort.actions,{
 Open:openProject,Save:()=>manualSave(),'Save As':()=>manualSave(true),
 'Apply layout':()=>{if(!proposal||!dialogsPort.modal.open)return;const token=proposalToken;proposal=null;proposalToken=null;try{modelPort.projectSession.apply(token);dialogsPort.modal.close();appPort.refresh()}catch(error){dialogsPort.modal.close();modelPort.notice('Layout preview is stale. Run the tool again.')}},
 'Find and replace':()=>dialogsPort.show('Find and replace','<p>Exact text across unlocked titles and content, including LaTeX.</p><label>Find<input id=term></label><label>Replace with<input id=replacement></label>'+appPort.btn('Replace all')),
 'Replace all':replaceTerms,
 'Group topics':()=>{let a=modelPort.selection.map(modelPort.find).filter(b=>b.elements&&!modelPort.locked(b));if(!a.length&&modelPort.currentBox()&&!modelPort.locked(modelPort.currentBox()))a=[modelPort.currentBox()]
 if(!a.length)return alert('Ctrl-click the topics to group first.')
 let name=prompt('Section name · blank to ungroup',a[0].section||'')
 if(name!==null)appPort.change(project=>{const {find}=modelPort.projectQueries(project);a.forEach(b=>find(b.id).section=name.trim())})},
 Thumbnails:()=>{thumbs=!thumbs;modelPort.$('#thumbs').hidden=!thumbs;navigate()},
 'Interface size':()=>{dialogsPort.show('Interface size','<label for=uiSize>Interface scale</label><div class="scaleControl"><input type=range min=80 max=150 step=5 id=uiSize><output for=uiSize></output></div><p class=ui-help>Changes take effect immediately. Page size and printed text stay the same.</p>')
 let s=modelPort.$('#uiSize');s.value=100*Number(document.body.style.getPropertyValue('--ui')||1)
 s.oninput=()=>{document.body.style.setProperty('--ui',s.value/100);modelPort.$('output',dialogsPort.modal).textContent=s.value+'%';try{preferencesPort.setItem('ui-size',s.value)}catch{}};s.oninput()}
 })
 for(let [name,direction] of [['To front','front'],['To back','back']])appPort.actions[name]=()=>appPort.change({type:'reorder',id:modelPort.selection[0],direction})
 try{document.body.style.setProperty('--ui',Number(preferencesPort.getItem('ui-size')||100)/100)}catch{}
 modelPort.$('#treeTools').innerHTML='<input type=search placeholder="Search document" aria-label="Search document"><div class=row>'+['Collapse all','Collapse level','Expand level','Expand all','Focus selection','Thumbnails'].map((k,i)=>'<button title="'+k+'" aria-label="'+k+'">'+['⇈','⌃','⌄','⇊','◎','▥'][i]+'</button>').join('')+'</div><div id=usage></div><div id=thumbs hidden></div>'
 let q=modelPort.$('#treeTools input')
 q.oninput=()=>{searchTerm=q.value;navigate()}
 modelPort.all('#treeTools button').forEach((b,i)=>b.onclick=()=>{
 if(i===5)return appPort.actions.Thumbnails()
 if(searchTerm){searchTerm=q.value='';navigate()}
 treeLevel([-1,'less','more',3,-1][i])
 if(i===4){reveal(modelPort.selected());navigate();modelPort.$('#outline .on')?.scrollIntoView({block:'nearest'})}
 })
 modelPort.$('#usage').insertAdjacentHTML('afterend','<button id="fixOverflow" data-cmd="Fix all overflow" title="Repair overflowing content on every page. Locked items stay fixed. Undo with Ctrl+Z.">Fix all overflow</button><small id="fixResult" role="status"></small>')
 modelPort.$('#outline').onclick=e=>{
 let key=e.target.dataset.cmd
 if(key?.startsWith('topicGroup:')){e.preventDefault();appPort.choose(modelPort.find(key.slice(11)));appPort.actions['Select group']();return}
 if(!key?.startsWith('group:'))return
 e.preventDefault();let b=modelPort.find(key.slice(6)),a=b.section?members(b):modelPort.parent(b).boxes.filter(t=>!t.section)
 modelPort.selection=a.map(t=>t.id);reveal(b);appPort.refresh();renderPort.node(b).scrollIntoView({block:'nearest'})
 }
 workspacePort.setupPanels()
 let art=modelPort.$('article');art.addEventListener('scroll',()=>requestAnimationFrame(utilization))
 art.addEventListener('wheel',e=>{
 if(!e.ctrlKey)return;e.preventDefault()
 let p=e.target.closest('.page')||renderPort.node(modelPort.currentPage()),rect=p.getBoundingClientRect(),id=p.dataset.id,old=modelPort.zoom
 appPort.scale(e.deltaY<0?.1:-.1)
 let r=renderPort.node(modelPort.find(id)).getBoundingClientRect()
 art.scrollBy(r.left-e.clientX+(e.clientX-rect.left)*modelPort.zoom/old,r.top-e.clientY+(e.clientY-rect.top)*modelPort.zoom/old)
 },{passive:false})
 document.addEventListener('keydown',e=>{if(!dialogsPort.modal.open&&e.ctrlKey&&e.key.toLowerCase()==='s'){e.preventDefault();e.stopImmediatePropagation();document.activeElement.blur();appPort.actions.Save()}},true)
 paperPort.startPaper()
}
 return Object.freeze({
  acceptOpen,
  alignGuide,
  cancelLayoutProposal,
  duplicates,
  get fileHandle(){return fileHandle},set fileHandle(value){fileHandle=value},
  importOptions,
  importSettings,
  layoutMetrics,
  manualSave,
  miniatures,
  navigate,
  openProject,
  get proposal(){return proposal},set proposal(value){proposal=value},
  propose,
  reveal,
  sectionKey,
  sections,
  startStudio,
  transfer,
  utilization
 })
}
