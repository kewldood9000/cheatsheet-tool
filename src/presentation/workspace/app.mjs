import {styleOptions as styleOpts} from '../../domain/document/defaults.mjs'

// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createApp({aiPort,controlsPort,groupsPort,inspectorPort,interactionsPort,layoutPort,modelPort,paperPort,previewPort,renderPort,studioPort,toolbarPort,workspacePort,writingPort,filesPort,candidateReadiness,editCommands,gestures}){
const actions={},btn=(label,cmd=label,cls='')=>'<button class="'+cls+'" data-cmd="'+modelPort.esc(cmd)+'">'+modelPort.esc(label)+'</button>'
const buttons=names=>names.split('|').map(x=>btn(x)).join('')
const field=(name,v,k=name,options=null)=>'<label>'+modelPort.esc(name)+(options?'<select data-key="'+k+'">'+options.map(x=>'<option '+(String(x)===String(v)?'selected':'')+'>'+modelPort.esc(x)+'</option>').join('')+'</select>':'<input data-key="'+k+'" type="'+(typeof v==='boolean'?'checkbox':typeof v==='number'?'number" step="any':'text')+'" value="'+modelPort.esc(v)+'" '+(v===true?'checked':'')+'>')+'</label>'
const val=n=>n.type==='checkbox'?n.checked:n.type==='number'?Number(n.value):n.value
let clip=[],timer,drag,alerts=[],fold=new Set()
const download=filesPort.download
// The presentation reads the application's frozen committed snapshot and
// invokes controlled transactions; it cannot replace or mutate the owner.
// Synchronous commands receive only a private project candidate. Selection
// changes are restored on rejection, and a successful command commits once.
function change(operation){
 finish()
 const ids=modelPort.selection.slice()
 let success=true
 try{
  const result=modelPort.projectSession.execute(operation)
  if(result.selection)modelPort.selection=[...result.selection]
 }catch(error){success=false;modelPort.reportFailure(error,'editor.command');modelPort.selection=ids;alert(error.message)}
 refresh();return success
}
// Application commands return their new selection only after a successful
// atomic commit. Selection, notices and rendering remain UI concerns.
function runEdit(operation){
 finish()
   let success=false
 try{
  const {result,commit}=operation()
  modelPort.reportPersistence(commit)
  if(Array.isArray(result))modelPort.selection=[...result]
    success=true
 }catch(error){modelPort.reportFailure(error,'editor.command');alert(error.message)}
 refresh()
   return success
}
function historyStep(direction){
 finish()
 const result=modelPort.projectSession.step(direction)
 if(result.changed){if(result.documentChanged)studioPort.clearFileAssociation();refresh()}
}
function choose(o,go=false,multi=false){
 const id=o?.id;finish();o=id?modelPort.find(id):null
 if(!o)modelPort.selection=[]
 else if(multi&&!modelPort.isBranch(o)&&!modelPort.isBranch(modelPort.selected())&&modelPort.selected()&&modelPort.parent(o)===modelPort.parent(modelPort.selected())&&!o.boxes)modelPort.selection=modelPort.selection.includes(o.id)?modelPort.selection.filter(x=>x!==o.id):[o.id,...modelPort.selection]
 else modelPort.selection=[o.id]
 studioPort.reveal(o);refresh();if(go&&o)renderPort.node(modelPort.isBranch(o)?modelPort.branchTopics(o.id)[0]||modelPort.currentPage():o)?.scrollIntoView({block:'nearest',inline:'nearest'})
}
const styleFields=o=>Object.entries(modelPort.style(o)).map(([k,v])=>field((inspectorPort.fieldNames[k]||k)+(o&&Object.hasOwn(o.style,k)?' •':''),v,'style.'+k,styleOpts[k])).join('')
function inspect(){
 let o=modelPort.selected(),b=modelPort.currentBox(),d=o?.data
 if(modelPort.isBranch(o)){modelPort.$('#editor').innerHTML='<h2><small>Inspector</small>Academic branch</h2>'+groupsPort.branchInspector(o);toolbarPort.renderFormatPanel(o);inspectorPort.bindInspector(null);return}
 let html='<h2>'+(d?modelPort.esc(d.type):b?'Topic box':o?'Page':'Document')+'</h2>'
 if(!o||o.boxes){
 html+=o?field('Page name',o.title,'title'):''
 html+=workspacePort.workspaceSummary(o)+(!o?btn('New academic branch'):'')
 }else{
 html+='<fieldset style="padding:0;border:0" '+(modelPort.locked(o)?'disabled':'')+'>'
 if(b===o)html+=field('Topic',o.title,'title')+groupsPort.groupTools(b)+field('Section',b.section,'section')+'<details><summary>＋ Add content</summary><div class=row>'+Object.keys(modelPort.types).map(t=>btn('+ '+t,'add:'+t)).join('')+'</div></details>'
 else{
 html+=field('Name',d.name,'data.name')
 if(d.type==='graph')html+=field('Plot label points (pt)',d.labelPoints??Math.max(modelPort.currentProject().style.minimum,modelPort.currentProject().style.body),'data.labelPoints')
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
 html+=groupsPort.academicTools(o)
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
// Text, matrix and inline edits share one candidate until the field is
// committed. Rendering it does not make the draft the active document.
function prepareLive(id){
 if(editCommands.hasLive&&editCommands.liveId!==id)finish()
 modelPort.notice('Unsaved changes')
}
function editMatrix(id,command){
 prepareLive(id)
 const {project}=editCommands.updateLiveMatrix(id,command)
 renderPort.draw(project);previewLive(project,160)
}
function editFrame(id,key,value){
 prepareLive(id)
 const {project}=editCommands.updateLiveFrame(id,key,value)
 renderPort.draw(project);previewLive(project)
}
function previewLive(project,delay=180){
 clearTimeout(timer)
 timer=setTimeout(()=>{if(editCommands.isLive(project))layoutPort.validate(project)},delay)
}
function edit(n){
 let k=n.dataset.key,v=val(n)
 if(!k||n.type==='number'&&(!n.value||!Number.isFinite(v)))return
 try{
 const id=k==='project'?null:modelPort.selection[0]
 prepareLive(id)
 const {project,object:o}=editCommands.updateLiveField(id,k,v,!!n.closest('#formatPanel')),{parent,style}=modelPort.projectQueries(project)
 n.setCustomValidity('')
 if(k.startsWith('data.')){for(let el of parent(o).elements)renderPort.node(el).style.cssText=renderPort.pos(el);renderPort.node(parent(o)).style.height=parent(o).h+'px';modelPort.$('.content',renderPort.node(o)).outerHTML=renderPort.content(o,style(o),project)}
 else if(o?.data&&k.startsWith('style.'))modelPort.$('.content',renderPort.node(o)).outerHTML=renderPort.content(o,style(o),project)
 else if(k!=='project')renderPort.draw(project)
 previewLive(project)
 }catch(error){modelPort.reportFailure(error,'editor.command');n.setCustomValidity(error.message);n.reportValidity()}
}
function finish(k){
 if(!editCommands.hasLive)return
 clearTimeout(timer)
 try{modelPort.reportPersistence(editCommands.finishLive())}
 catch(error){modelPort.reportFailure(error,'editor.command');modelPort.notice(error.message);refresh();return}
 if(['locked','x','y','w','h'].includes(k))inspect()
 audit()
}
function cancelLiveEdit(){
 if(!editCommands.cancelLive())return false
 clearTimeout(timer);refresh();return true
}
modelPort.$('#title').dataset.key='project'
for(let root of [modelPort.$('#editor'),modelPort.$('#title'),modelPort.$('#formatPanel')]){
 root.oninput=e=>edit(e.target)
 root.onchange=e=>{
 let n=e.target,o=modelPort.selected()
 if(n.id==='dest')runEdit(()=>editCommands.move(modelPort.selection[0],n.value))
 else if(n.id==='asset'&&n.files[0]){
 editCommands.replaceImage(o?.id,n.files[0]).then(result=>{
  modelPort.reportOutcome(result)
  if(result.kind==='committed'){modelPort.reportPersistence(result.commit);refresh()}
  else if(result.message)modelPort.notice(result.message)
 })
 }else finish(n.dataset.key)
 }
}
function paste(){
 if(!clip.length)return
 runEdit(()=>editCommands.paste(clip,modelPort.selection[0]))
}
Object.assign(actions,{
 'Remove empty placeholders':()=>change({type:'remove-empty-placeholders'}),
 'Add page':()=>change({type:'insert-page',page:modelPort.page(),activePageId:modelPort.currentPage().id}),'Add topic':()=>modelPort.isBranch(modelPort.selected())?actions['Add branch box']():runEdit(()=>editCommands.add(modelPort.box(),modelPort.selection[0])),
 'Whitespace':()=>{modelPort.heat=!modelPort.heat;audit();modelPort.$('#issues').scrollIntoView({block:'nearest'})},
 Validate:()=>{audit();modelPort.$('#issues').scrollIntoView({block:'nearest'});if(!alerts.length)modelPort.notice('No layout issues')},
 Undo:()=>historyStep('undo'),Redo:()=>historyStep('redo'),
 Copy:()=>{if(modelPort.isBranch(modelPort.selected())){modelPort.notice('Select branch content boxes to copy.');return}clip=modelPort.copy(modelPort.selection.map(modelPort.find))},Paste:()=>modelPort.isBranch(modelPort.selected())?modelPort.notice('Select a physical destination box or page.'):paste(),Duplicate:()=>{if(!modelPort.isBranch(modelPort.selected())){actions.Copy();paste()}},
 Delete:()=>modelPort.isBranch(modelPort.selected())?actions['Remove branch']():change({type:'remove',ids:[...modelPort.selection]}),
 'Reset overrides':()=>change({type:'reset-overrides',id:modelPort.selection[0]}),
 '−':()=>scale(-.1),'+':()=>scale(.1),'Fit width':()=>scale((modelPort.$('article').clientWidth-64)/(96*modelPort.currentProject().width)-modelPort.zoom),
 Preview:()=>previewPort.openPaperPreview(),
 'Export PDF':async()=>{await ready();audit();if(confirm((modelPort.excess()?modelPort.pageSummary()+'. All '+modelPort.currentProject().pages.length+' pages will print. ':'')+(alerts.length?alerts.length+' issues — content may be clipped. ':'')+'Save as PDF at 100% with '+modelPort.currentProject().width.toFixed(2)+' × '+modelPort.currentProject().height.toFixed(2)+' in paper. Use no margins, disable headers and footers, and enable background graphics. Anything beyond the paper edge will be clipped.'))filesPort.print()},
})
function scale(delta){modelPort.zoom=Math.max(.2,Math.min(3,modelPort.zoom+delta));refresh()}
for(let [k,direction] of [['Earlier','earlier'],['Later','later']])actions[k]=()=>change({type:'reorder',id:modelPort.selection[0],direction})
for(let cmd of ['Left','Top','Space X','Space Y'])actions[cmd]=()=>change({type:'align',direction:cmd,ids:[...modelPort.selection]})
modelPort.$('#open').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(file)await studioPort.openSelected(file)}
document.onclick=e=>{
 let cmd=e.target.closest('button')?.dataset.cmd;if(!cmd)return
 if(cmd.startsWith('select:')){e.preventDefault();choose(modelPort.find(cmd.slice(7)),true,e.ctrlKey)}
 else if(cmd.startsWith('add:'))runEdit(()=>editCommands.add(modelPort.element(cmd.slice(4)),modelPort.selection[0]))
 else actions[cmd]?.()
}
modelPort.$('#outline').addEventListener('toggle',e=>{if(e.target.isConnected){let id=e.target.dataset.tree;if(e.target.open)fold.delete(id);else fold.add(id)}},true)
document.onkeydown=e=>{
 if(e.key==='Escape'&&modelPort.$('#formatPanel:popover-open'))return
 if(e.target.isContentEditable||modelPort.$('dialog').open||e.target.matches('input,textarea,select'))return
 let cmd=e.ctrlKey&&!e.key.startsWith('Arrow')?({s:'Save',z:e.shiftKey?'Redo':'Undo',y:'Redo',c:'Copy',v:'Paste',d:'Duplicate'})[e.key.toLowerCase()]:e.key
 if(actions[cmd]){e.preventDefault();actions[cmd]()}
 if(cmd==='Escape')choose()
 if(cmd?.startsWith('Arrow')&&modelPort.selected()&&!modelPort.selected().boxes&&!modelPort.isBranch(modelPort.selected())){
 e.preventDefault()
 runEdit(()=>gestures.nudge(modelPort.selection,/Left|Right/.test(cmd)?'x':'y',(/Up|Left/.test(cmd)?-1:1)*(e.shiftKey?10:e.ctrlKey?.1:1)))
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
 const state=gestures.begin(handle?[o.id]:modelPort.selection,{handle,edge:e.target.dataset.edge,natural:inspectorPort.isImage(o)?inspectorPort.naturalSize(o):null})
 if(!state)return
 drag=Object.assign(state,{x:e.clientX,y:e.clientY})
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
 if(!gestures.current(drag)){interactionsPort.cancelMove();modelPort.notice("Document changed. Start the gesture again.");return}
 const project=drag.draft
 if(!dx&&!dy&&!drag.moved)return
 if(drag.column){drag.update(e.clientX);return}
 if(drag.anchor){drag.alt=e.altKey;interactionsPort.moveTopic(drag,e.clientX,e.clientY);return}
 if(drag.handle&&drag.items[0][0].elements){interactionsPort.resizeWithPush(drag,dx/modelPort.zoom,dy/modelPort.zoom);return}
 if(!drag.handle){let art=modelPort.$('article'),r=art.getBoundingClientRect();if(e.clientY>r.bottom-32||e.clientY<r.top+32)art.scrollBy(0,e.clientY>r.bottom-32?28:-28)}
 modelPort.all('.guide').forEach(n=>n.remove())
 const {guides,plan}=gestures.moveItems(drag,dx/modelPort.zoom,dy/modelPort.zoom,{snap:modelPort.snap,grid:modelPort.grid,zoom:modelPort.zoom,ids:modelPort.selection,alt:e.altKey})
 for(const [o] of drag.items){
 const n=renderPort.node(o)
 for(let key of ['left','top','width','height'])n.style[key]=o[{left:'x',top:'y',width:'w',height:'h'}[key]]+'px'
 if(drag.edge)modelPort.$('.content',n).outerHTML=renderPort.content(o,modelPort.style(o,project),project)
 }
 for(const {id,key,line} of guides){
 const guide=document.createElement('div');guide.className='guide';guide.style.cssText=key==='x'?'left:'+line+'px;width:1px;height:100%':'top:'+line+'px;height:1px;width:100%';renderPort.node(modelPort.find(id)).parentElement.append(guide)
 }
 if(drag.items.length>1&&drag.items[0][0].elements)interactionsPort.previewPush(drag,plan)

}
document.onpointerup=e=>{
 const state=drag;drag=null
 if(!state||state.pan)return
 if(!state.moved){gestures.cancel(state);return}
 try{
 const result=gestures.finish(state,{topic:!!state.ghost,transfer:!state.ghost&&!state.handle&&!state.column?studioPort.transfer(e,state):null})
 if(result?.reveal)studioPort.reveal(result.reveal,state.draft)
 modelPort.reportPersistence(result?.commit)
 }catch(error){modelPort.reportFailure(error,'editor.command');gestures.cancel(state);modelPort.notice(error.message)}
 finally{state.ghost?.remove();state.extension?.remove();refresh()}

}
function readyCandidate(project){const rendered=renderPort.withRenderedCandidate(project,()=>ready());return candidateReadiness(project,rendered)}
const ready=()=>renderPort.ready()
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
  inspect,
  editMatrix,
  editFrame,
  ready,
  readyCandidate,
  refresh,
  runEdit,
  scale,
  styleFields,
  styleOpts,
  val
 })
}
