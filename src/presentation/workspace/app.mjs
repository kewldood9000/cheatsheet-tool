// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createApp({aiPort,controlsPort,groupsPort,inspectorPort,interactionsPort,layoutPort,modelPort,paperPort,previewPort,renderPort,studioPort,toolbarPort,workspacePort,writingPort,filesPort,candidateReadiness}){
const actions={},btn=(label,cmd=label,cls='')=>'<button class="'+cls+'" data-cmd="'+modelPort.esc(cmd)+'">'+modelPort.esc(label)+'</button>'
const buttons=names=>names.split('|').map(x=>btn(x)).join('')
const field=(name,v,k=name,options=null)=>'<label>'+modelPort.esc(name)+(options?'<select data-key="'+k+'">'+options.map(x=>'<option '+(String(x)===String(v)?'selected':'')+'>'+modelPort.esc(x)+'</option>').join('')+'</select>':'<input data-key="'+k+'" type="'+(typeof v==='boolean'?'checkbox':typeof v==='number'?'number" step="any':'text')+'" value="'+modelPort.esc(v)+'" '+(v===true?'checked':'')+'>')+'</label>'
const val=n=>n.type==='checkbox'?n.checked:n.type==='number'?Number(n.value):n.value
let clip=[],timer,liveEdit,drag,alerts=[],fold=new Set()
const download=filesPort.download
// The presentation reads the application's frozen committed snapshot and
// invokes controlled transactions; it cannot replace or mutate the owner.
// Synchronous commands receive only a private project candidate. Selection
// changes are restored on rejection, and a successful command commits once.
function change(operation){
 finish()
 const ids=modelPort.selection.slice()
 let token
 try{
  if(typeof operation==='function'){
   const request=modelPort.projectSession.begin();token=request.token
   operation(request.draft)
   modelPort.projectSession.commit(token,request.draft)
  }else{
   const result=modelPort.projectSession.execute(operation)
   if(result.selection)modelPort.selection=[...result.selection]
  }
 }catch(error){if(token)modelPort.projectSession.cancel(token);modelPort.selection=ids;alert(error.message)}
 refresh()
}
function historyStep(direction){
 finish()
 const result=modelPort.projectSession.step(direction)
 if(result.changed){if(result.documentChanged)studioPort.fileHandle=null;refresh()}
}
function choose(o,go=false,multi=false){
 const id=o?.id;finish();o=id?modelPort.find(id):null
 if(!o)modelPort.selection=[]
 else if(multi&&modelPort.selected()&&modelPort.parent(o)===modelPort.parent(modelPort.selected())&&!o.boxes)modelPort.selection=modelPort.selection.includes(o.id)?modelPort.selection.filter(x=>x!==o.id):[o.id,...modelPort.selection]
 else modelPort.selection=[o.id]
 studioPort.reveal(o);refresh();if(go&&o)renderPort.node(o)?.scrollIntoView({block:'nearest',inline:'nearest'})
}
const styleOpts={font:['Arial','Georgia','Times New Roman','Calibri','Consolas'],borderStyle:['solid','dashed','dotted','double'],align:['left','center','right']}
const styleFields=o=>Object.entries(modelPort.style(o)).map(([k,v])=>field((inspectorPort.fieldNames[k]||k)+(o&&Object.hasOwn(o.style,k)?' •':''),v,'style.'+k,styleOpts[k])).join('')
function inspect(){
 let o=modelPort.selected(),b=modelPort.currentBox(),d=o?.data
 let html='<h2>'+(d?modelPort.esc(d.type):b?'Topic box':o?'Page':'Document')+'</h2>'
 if(!o||o.boxes){
 html+=o?field('Page name',o.title,'title'):''
 html+=workspacePort.workspaceSummary(o)
 }else{
 html+='<fieldset style="padding:0;border:0" '+(modelPort.locked(o)?'disabled':'')+'>'
 if(b===o)html+=field('Topic',o.title,'title')+groupsPort.groupTools(b)+field('Section',b.section,'section')+'<details><summary>＋ Add content</summary><div class=row>'+Object.keys(modelPort.types).map(t=>btn('+ '+t,'add:'+t)).join('')+'</div></details>'
 else{
 html+=field('Name',d.name,'data.name')
 if(['table','graph'].includes(d.type))html+='<div id=matrixEditor></div>'
 for(let [k,v] of Object.entries(modelPort.types[d.type])){
 if(d.type==='table'&&!['title','example'].includes(k)||['points','curves'].includes(k))continue
 let value=d[k]
 if(k==='src'){html+='<label>Image file<input type=file id=asset accept="image/*"></label>';continue}
 if(['display','grid','stem','ratio','crop'].includes(k))continue
 else if(typeof v==='boolean'||typeof v==='number')html+=field(({xMin:'X minimum',xMax:'X maximum',yMin:'Y minimum',yMax:'Y maximum'})[k]||k,value,'data.'+k)
 else html+='<div class="editorLabel">'+modelPort.esc(k==='latex'?'LaTeX source':k.replace(/([a-z])([A-Z])/g,'$1 $2'))+(Array.isArray(v)?(['rows','points','widths'].includes(k)?' · JSON':' · one per line'):'')+'</div><textarea aria-label="'+modelPort.esc(k)+'" data-key="data.'+k+'">'+modelPort.esc(Array.isArray(v)?(['rows','points','widths'].includes(k)?JSON.stringify(value):value.join('\n')):value)+'</textarea>'
 }
 }
 html+='</fieldset>'
 }
 let removal=o?'<div class="remove">'+toolbarPort.toolIcon('Delete','Delete '+(modelPort.selection.length>1?'selection':o.boxes?'page':b===o?'topic':'element'),true)+'</div>':''
 if(modelPort.selection.length>1)html='<h2>'+modelPort.selection.length+' selected</h2>'+(o.elements?btn('Assign section','Group topics'):'')
 modelPort.$('#editor').innerHTML=html+removal
 const heading=modelPort.$('#editor h2')
 heading.prepend(Object.assign(document.createElement('small'),{textContent:'Inspector'}))
 if(o&&modelPort.locked(o))heading.append(Object.assign(document.createElement('span'),{textContent:'Locked'}))
 toolbarPort.renderFormatPanel(o)
 if(d&&modelPort.selection.length===1){writingPort.writingTools(o);if(modelPort.$('#matrixEditor'))controlsPort.matrixEditor(o)}
 inspectorPort.bindInspector(o)
}
function audit(){
 if(typeof aiPort.syncAI==='function')aiPort.syncAI()
 toolbarPort.syncToolbar()
 alerts=layoutPort.validate();studioPort.navigate();studioPort.utilization()
 modelPort.all('canvas',modelPort.$('#pages')).forEach(n=>n.remove())
 modelPort.$('#issues').innerHTML='<h3>'+alerts.length+' layout issues</h3>'+alerts.map(([id,m])=>btn(m+' · '+(modelPort.find(id).title||modelPort.find(id).data?.type||'topic'),'select:'+id)).join('')+(modelPort.heat?'<h3>Estimated whitespace</h3>Blue outside · amber inside<br>Line bounds, math and graphic footprints. Spacing excluded from recovery estimate.'+modelPort.currentProject().pages.map((p,i)=>'<p>P'+(i+1)+' · '+layoutPort.analyze(p)+'</p>'+paperPort.suggestions(p)).join(''):'')
 previewPort.refreshPreview?.()
 workspacePort.workspaceFooter()
}
function refresh(){
 modelPort.grid=modelPort.currentProject().view?.grid??false;modelPort.snap=modelPort.currentProject().view?.snap??true;modelPort.sensitivity=modelPort.currentProject().view?.sensitivity??4
 modelPort.selection=modelPort.selection.filter(id=>modelPort.find(id));modelPort.$('#title').value=modelPort.currentProject().title;renderPort.draw();inspect();audit()
}
function resize(o,old,project=modelPort.currentProject()){
 if(o.elements&&(o.w!==old.w||o.h!==old.h))interactionsPort.constrainTopic(o,old,o.w,o.h,project)
 else layoutPort.clamp(o,project)
}
// Text, matrix and inline edits share one candidate until the field is
// committed. Rendering it does not make the draft the active document.
function liveCandidate(id){
 if(liveEdit&&liveEdit.id!==id)finish()
 if(!liveEdit)liveEdit={...modelPort.projectSession.begin('live-edit'),id}
 if(!modelPort.projectSession.isCurrent(liveEdit.token)){
  modelPort.projectSession.cancel(liveEdit.token);liveEdit=null
  throw Error('The document changed. Start the edit again.')
 }
 modelPort.notice('Unsaved changes')
 return liveEdit.draft
}
function previewLive(project,delay=180){
 clearTimeout(timer)
 timer=setTimeout(()=>{if(liveEdit?.draft===project&&modelPort.projectSession.isCurrent(liveEdit.token))layoutPort.validate(project)},delay)
}
function edit(n){
 let k=n.dataset.key,v=val(n)
 if(!k||n.type==='number'&&(!n.value||!Number.isFinite(v)))return
 try{
 const project=liveCandidate(k==='project'?null:modelPort.selection[0]),{find,parent,style}=modelPort.projectQueries(project),o=find(modelPort.selection[0])
 if(k==='project')project.title=v
 else if(k.startsWith('data.')){
 let key=k.slice(5)
 if(Array.isArray(o.data[key]))v=['rows','points','widths'].includes(key)?JSON.parse(v):v?v.split('\n'):[]
 let data={...o.data,[key]:v};modelPort.validateData(data);o.data=data
 if(n.closest('#formatPanel')){if(!o.sizeLock)o.h=layoutPort.measure(o,style(o),project).h}
 else writingPort.remeasure(o,project)
 }else if(k.startsWith('style.')){
 modelPort.check(typeof v!=='string'||/^[#\w ,.-]+$/.test(v),'Invalid style');o.style[k.slice(6)]=v
 }else{let old=modelPort.copy(o);o[k]=v;if(['x','y','w','h'].includes(k))resize(o,old,project)}
 n.setCustomValidity('')
 if(k.startsWith('data.')){for(let el of parent(o).elements)renderPort.node(el).style.cssText=renderPort.pos(el);renderPort.node(parent(o)).style.height=parent(o).h+'px';modelPort.$('.content',renderPort.node(o)).outerHTML=renderPort.content(o,style(o),project)}
 else if(o?.data&&k.startsWith('style.'))modelPort.$('.content',renderPort.node(o)).outerHTML=renderPort.content(o,style(o),project)
 else if(k!=='project')renderPort.draw(project)
 previewLive(project)
 }catch(error){n.setCustomValidity(error.message);n.reportValidity()}
}
function finish(k){
 if(!liveEdit)return
 const {token,draft}=liveEdit;liveEdit=null;clearTimeout(timer)
 try{modelPort.projectSession.commit(token,draft)}
 catch(error){modelPort.projectSession.cancel(token);modelPort.notice(error.message);refresh();return}
 if(['locked','x','y','w','h'].includes(k))inspect()
 audit()
}
function cancelLiveEdit(){
 if(!liveEdit)return false
 modelPort.projectSession.cancel(liveEdit.token);liveEdit=null;clearTimeout(timer);refresh();return true
}
modelPort.$('#title').dataset.key='project'
for(let root of [modelPort.$('#editor'),modelPort.$('#title'),modelPort.$('#formatPanel')]){
 root.oninput=e=>edit(e.target)
 root.onchange=e=>{
 let n=e.target,o=modelPort.selected()
 if(n.id==='dest')change(project=>{const {find,locked,siblings,safe,style}=modelPort.projectQueries(project),o=find(modelPort.selection[0]);let t=find(n.value);if(locked(t))throw Error('Destination locked');siblings(o).splice(siblings(o).indexOf(o),1);let list=t.boxes||t.elements;list.push(o);layoutPort.clamp(o,project);if(t.boxes){let spot=layoutPort.place(o,safe(t),list.slice(0,-1),style(t).gap);if(spot)Object.assign(o,spot)}})
 else if(n.id==='asset'&&n.files[0]){
 const {token,draft}=modelPort.projectSession.begin('image-upload'),target=modelPort.projectQueries(draft).find(o?.id)
 if(!target||modelPort.locked(target,draft)){modelPort.projectSession.cancel(token);return}
 const fail=()=>{modelPort.projectSession.cancel(token);modelPort.notice('Cannot decode image')}
 filesPort.readImage(n.files[0],({src,width,height})=>{
 if(!modelPort.projectSession.isCurrent(token)){modelPort.projectSession.cancel(token);modelPort.notice('Document changed. Choose the image again.');return}
 try{target.data.src=src;target.originalSize=[width,height];target.data.ratio=width/height;target.imageMode='Contain';target.h=layoutPort.measure(target,modelPort.style(target,draft),draft).h;modelPort.projectSession.commit(token,draft);refresh()}catch(error){modelPort.projectSession.cancel(token);modelPort.notice(error.message)}
 },fail)
 }else finish(n.dataset.key)
 }
}
function insert(o,project=modelPort.currentProject()){
 const {locked,style}=modelPort.projectQueries(project)
 let p=modelPort.currentPage(project),b=modelPort.currentBox(project),list=o.boxes?project.pages:o.elements?p.boxes:b?.elements
 modelPort.check(list&&!locked(o.data?b:p),'Select an unlocked topic first')
 if(o.boxes&&project.targetPages)list.splice(project.targetPages++,0,o)
 else list.push(o)
 modelPort.selection=[o.id]
 if(!o.boxes){let a=layoutPort.area(o,project);o.w=Math.min(o.w,a.w);if(o.data){o.w=a.w;o.h=layoutPort.measure(o,style(o),project).h}
 let loc=layoutPort.place(o,a,list.slice(0,-1),4)
 if(loc)Object.assign(o,loc);else{o.x=a.x;o.y=a.y;layoutPort.clamp(o,project);if(o.data)layoutPort.fit(b,undefined,false,undefined,undefined,project)}}
}
function paste(){
 if(!clip.length)return
 change(project=>{let ids=[]
 for(let o of modelPort.copy(clip)){
 function renew(t){t.id=modelPort.uid();(t.boxes||t.elements||[]).forEach(renew)}
 if(o.elements)o.foundation=false;renew(o);insert(o,project);ids.push(o.id)
 }modelPort.selection=ids})
}
Object.assign(actions,{
 'Remove empty placeholders':()=>change({type:'remove-empty-placeholders'}),
 'Add page':()=>change({type:'insert-page',page:modelPort.page(),activePageId:modelPort.currentPage().id}),'Add topic':()=>change(project=>insert(modelPort.box(),project)),
 'Whitespace':()=>{modelPort.heat=!modelPort.heat;audit();modelPort.$('#issues').scrollIntoView({block:'nearest'})},
 Validate:()=>{audit();modelPort.$('#issues').scrollIntoView({block:'nearest'});if(!alerts.length)modelPort.notice('No layout issues')},
 Undo:()=>historyStep('undo'),Redo:()=>historyStep('redo'),
 Copy:()=>clip=modelPort.copy(modelPort.selection.map(modelPort.find)),Paste:paste,Duplicate:()=>{actions.Copy();paste()},
 Delete:()=>change({type:'remove',ids:[...modelPort.selection]}),
 'Reset overrides':()=>change(project=>modelPort.selected(project).style={}),
 '−':()=>scale(-.1),'+':()=>scale(.1),'Fit width':()=>scale((modelPort.$('article').clientWidth-64)/(96*modelPort.currentProject().width)-modelPort.zoom),
 Preview:()=>previewPort.openPaperPreview(),
 'Export PDF':async()=>{await ready();audit();if(confirm((modelPort.excess()?modelPort.pageSummary()+'. All '+modelPort.currentProject().pages.length+' pages will print. ':'')+(alerts.length?alerts.length+' issues — content may be clipped. ':'')+'Save as PDF at 100% with '+modelPort.currentProject().width.toFixed(2)+' × '+modelPort.currentProject().height.toFixed(2)+' in paper. Use no margins, disable headers and footers, and enable background graphics. Anything beyond the paper edge will be clipped.'))filesPort.print()},
 Save:()=>download(modelPort.currentProject().title+'.project.json',modelPort.currentProject()),'Save As':()=>{let name=prompt('Project name',modelPort.currentProject().title);if(name){change(project=>project.title=name);actions.Save()}},
 Open:()=>modelPort.$('#open').click()
})
function scale(delta){modelPort.zoom=Math.max(.2,Math.min(3,modelPort.zoom+delta));refresh()}
for(let [k,direction] of [['Earlier','earlier'],['Later','later']])actions[k]=()=>change({type:'reorder',id:modelPort.selection[0],direction})
for(let cmd of ['Left','Top','Space X','Space Y'])actions[cmd]=()=>change(project=>{
 const {find,locked}=modelPort.projectQueries(project)
 let axis=['Left','Space X'].includes(cmd)?'x':'y',size=axis==='x'?'w':'h',items=modelPort.selection.map(find).sort((a,b)=>a[axis]-b[axis]),first=items[0],last=items.at(-1),x=first[axis],gap=(last[axis]+last[size]-x-modelPort.sum(items.map(o=>o[size])))/(items.length-1)
 items.forEach(o=>{if(!locked(o))o[axis]=x;if(cmd.startsWith('Space'))x+=gap+o[size]})
})
modelPort.$('#open').onchange=async e=>{let file=e.target.files[0];e.target.value='';if(file){const {token}=modelPort.projectSession.begin('file-open');try{let a=modelPort.checkProject(JSON.parse(await file.text()));studioPort.acceptOpen(token,a)}catch(err){modelPort.projectSession.cancel(token);alert(err.message)}}}
document.onclick=e=>{
 let cmd=e.target.closest('button')?.dataset.cmd;if(!cmd)return
 if(cmd.startsWith('select:')){e.preventDefault();choose(modelPort.find(cmd.slice(7)),true,e.ctrlKey)}
 else if(cmd.startsWith('add:'))change(project=>insert(modelPort.element(cmd.slice(4)),project))
 else actions[cmd]?.()
}
modelPort.$('#outline').addEventListener('toggle',e=>{if(e.target.isConnected){let id=e.target.dataset.tree;if(e.target.open)fold.delete(id);else fold.add(id)}},true)
document.onkeydown=e=>{
 if(e.key==='Escape'&&modelPort.$('#formatPanel:popover-open'))return
 if(e.target.isContentEditable||modelPort.$('dialog').open||e.target.matches('input,textarea,select'))return
 let cmd=e.ctrlKey&&!e.key.startsWith('Arrow')?({s:'Save',z:e.shiftKey?'Redo':'Undo',y:'Redo',c:'Copy',v:'Paste',d:'Duplicate'})[e.key.toLowerCase()]:e.key
 if(actions[cmd]){e.preventDefault();actions[cmd]()}
 if(cmd==='Escape')choose()
 if(cmd?.startsWith('Arrow')&&modelPort.selected()&&!modelPort.selected().boxes){
 e.preventDefault()
 change(project=>{
 const {find,locked,parent}=modelPort.projectQueries(project)
 const items=modelPort.selection.map(find).filter(o=>!locked(o)&&!o.positionLock)
 const initial=items.map(({x,y})=>({x,y}))
 for(const o of items){
 o[/Left|Right/.test(cmd)?'x':'y']+=(/Up|Left/.test(cmd)?-1:1)*(e.shiftKey?10:e.ctrlKey?.1:1)
 layoutPort.clamp(o,project)
 }
 if(items[0]?.elements){
 const plan=interactionsPort.pushPlan(parent(items[0]),items,project)
 if(plan)interactionsPort.applyPush(plan)
 else items.forEach((o,i)=>Object.assign(o,initial[i]))
 }
 })
 }
}
modelPort.$('article').onpointerdown=e=>{
 // Commit the old target before pointerdown changes selection and rebuilds the inspector.
 if(document.activeElement.closest('nav,#editor,#formatPanel,#title'))document.activeElement.blur()
 finish();if(drag)interactionsPort.cancelMove()
 if(interactionsPort.columnDrag(e))return
 let t=e.target.closest('[data-id]'),o=t&&modelPort.find(t.dataset.id),handle=e.target.matches('.handle')
 if(!handle&&o?.data&&writingPort.doublePress(o.id,e)){if(inspectorPort.isImage(o)){choose(o);if(!modelPort.locked(o))inspectorPort.expandImage(o)}else writingPort.openInline(o);return}
 if(!o||o.boxes){drag={pan:true,x:e.clientX,y:e.clientY};if(o||modelPort.selection.length)choose(o);return}
 if(e.ctrlKey||!modelPort.selection.includes(o.id))choose(o,false,e.ctrlKey)
 if(e.ctrlKey||modelPort.locked(o)||(!handle&&o.positionLock)||document.body.classList.contains('clean'))return
 if(inspectorPort.isImage(o)){e.preventDefault();modelPort.$('article').setPointerCapture(e.pointerId)}
 const request=modelPort.projectSession.begin('gesture'),query=modelPort.projectQueries(request.draft)
 drag={...request,x:e.clientX,y:e.clientY,edge:e.target.dataset.edge,ratio:inspectorPort.isImage(o)?inspectorPort.naturalSize(o).ratio:null,items:(handle?[o.id]:modelPort.selection).map(query.find).filter(i=>!query.locked(i)&&(handle||!i.positionLock)).map(i=>[i,modelPort.copy(i)]),handle}
 if(o.elements&&!handle&&drag.items.length===1)interactionsPort.startTopicMove(e,o)
 if(handle&&o.elements){e.preventDefault();modelPort.$('article').setPointerCapture(e.pointerId)}
}
document.onpointermove=e=>{
 if(!drag){
 const art=modelPort.$('article')
 if(art.classList.contains('columnHover'))modelPort.$('.columnMarker')?.remove()
 art.classList.toggle('columnHover',!!e.target.closest?.('td,th')&&interactionsPort.columnDrag(e))
 return
 }
 let dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(drag.pan){modelPort.$('article').scrollBy(-dx,-dy);drag.x=e.clientX;drag.y=e.clientY;return}
 if(!modelPort.projectSession.isCurrent(drag.token)){interactionsPort.cancelMove();modelPort.notice("Document changed. Start the gesture again.");return}
 const project=drag.draft,{parent}=modelPort.projectQueries(project)
 if(!dx&&!dy&&!drag.moved)return
 if(drag.column){drag.moved=true;drag.update(e.clientX);return}
 if(drag.anchor){drag.moved=true;drag.alt=e.altKey;interactionsPort.moveTopic(drag,e.clientX,e.clientY);return}
 if(drag.handle&&drag.items[0][0].elements){drag.moved=true;interactionsPort.resizeWithPush(drag,dx/modelPort.zoom,dy/modelPort.zoom);return}
 if(!drag.handle){let art=modelPort.$('article'),r=art.getBoundingClientRect();if(e.clientY>r.bottom-32||e.clientY<r.top+32)art.scrollBy(0,e.clientY>r.bottom-32?28:-28)}
 if(drag.items.length>1&&!drag.handle){

 for(const [o,old] of drag.items){
 const a=layoutPort.area(o,project)
 dx=Math.max((a.x-old.x)*modelPort.zoom,Math.min(dx,(a.x+a.w-old.x-old.w)*modelPort.zoom))
 dy=Math.max((a.y-old.y)*modelPort.zoom,Math.min(dy,(a.y+a.h-old.y-old.h)*modelPort.zoom))
 }
 }
 drag.moved=true;modelPort.all('.guide').forEach(n=>n.remove())
 for(let [o,old] of drag.items){
 if(drag.edge){inspectorPort.dragImage(o,old,dx/modelPort.zoom,dy/modelPort.zoom);continue}
 for(let [k,d] of [['x',dx],['y',dy]]){
 let key=drag.handle?(k==='x'?'w':'h'):k,v=old[key]+d/modelPort.zoom
 if(modelPort.grid&&modelPort.snap&&drag.items.length===1)v=Math.round(v/8)*8
 if(modelPort.snap&&drag.items.length===1&&!drag.handle&&!e.altKey){
 let other=studioPort.alignGuide(o,k,v,project)
 if(other){v=other.v;let line=document.createElement('div');line.className='guide';line.style.cssText=k==='x'?'left:'+other.line+'px;width:1px;height:100%':'top:'+other.line+'px;height:1px;width:100%';renderPort.node(o).parentElement.append(line)}
 }
 o[key]=v
 }
 layoutPort.clamp(o,project);let n=renderPort.node(o);for(let key of ['left','top','width','height'])n.style[key]=o[{left:'x',top:'y',width:'w',height:'h'}[key]]+'px'
 }
 if(drag.items.length>1&&drag.items[0][0].elements){
 const group=drag.items.map(([o])=>o),plan=interactionsPort.pushPlan(parent(group[0]),group,project)
 if(plan)drag.groupMove={positions:group.map(({x,y})=>({x,y})),plan}
 else group.forEach((b,i)=>{
 const {x,y}=drag.groupMove?.positions[i]||drag.items[i][1]
 Object.assign(b,{x,y});renderPort.node(b).style.cssText=renderPort.pos(b)
 })
 interactionsPort.previewPush(drag,drag.groupMove?.plan)
 }
}
document.onpointerup=e=>{
 const state=drag;drag=null
 if(!state?.token)return
 const {draft:project,token}=state,{siblings}=modelPort.projectQueries(project)
 if(!state.moved){modelPort.projectSession.cancel(token);return}
 try{
 modelPort.check(modelPort.projectSession.isCurrent(token),'Document changed. Start the gesture again.')
 if(state.ghost&&!interactionsPort.dropTopic(state))throw Error('Drop inside a page with room for the topic.')
 if(state.validSize)interactionsPort.applyPush(state.validSize.plan)
 if(state.groupMove)interactionsPort.applyPush(state.groupMove.plan)
 if(state.column)writingPort.remeasure(state.items[0][0],project)
 else if(!state.ghost&&!state.handle)studioPort.transfer(e,state)
 if(!state.column&&state.items.some(([o])=>!o.overlap&&siblings(o).some(t=>t!==o&&!t.overlap&&layoutPort.hit(o,t)&&!state.items.some(([v])=>v===t))))throw Error('Overlap prevented. Enable Allow overlap to place here.')
 modelPort.projectSession.commit(token,project)
 }catch(error){modelPort.projectSession.cancel(token);modelPort.notice(error.message)}
 finally{state.ghost?.remove();state.extension?.remove();refresh()}
}
function readyCandidate(project){const rendered=renderPort.withRenderedCandidate(project,()=>ready());return candidateReadiness(project,rendered)}
async function ready(){await Promise.all([document.fonts.ready,...modelPort.all('#pages img').map(i=>i.decode().catch(()=>{}))])}
 return Object.freeze({
  actions,
  get alerts(){return alerts},
  audit,
  btn,
  buttons,
  cancelLiveEdit,
  change,
  choose,
  download,
  get drag(){return drag},set drag(value){drag=value},
  edit,
  field,
  finish,
  get fold(){return fold},
  insert,
  inspect,
  liveCandidate,
  previewLive,
  ready,
  readyCandidate,
  refresh,
  resize,
  scale,
  styleFields,
  styleOpts,
  val
 })
}
