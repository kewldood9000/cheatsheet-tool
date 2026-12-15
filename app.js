'use strict';
const actions={},btn=(label,cmd=label,cls='')=>'<button class="'+cls+'" data-cmd="'+esc(cmd)+'">'+esc(label)+'</button>'
const buttons=names=>names.split('|').map(x=>btn(x)).join('')
const field=(name,v,k=name,options=null)=>'<label>'+esc(name)+(options?'<select data-key="'+k+'">'+options.map(x=>'<option '+(String(x)===String(v)?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select>':'<input data-key="'+k+'" type="'+(typeof v==='boolean'?'checkbox':typeof v==='number'?'number" step="any':'text')+'" value="'+esc(v)+'" '+(v===true?'checked':'')+'>')+'</label>'
const val=n=>n.type==='checkbox'?n.checked:n.type==='number'?Number(n.value):n.value
let undo=[],redo=[],clip=[],timer,backup,drag,alerts=[],msg='',fold=new Set()
function notice(v){msg=v;$('#status').textContent=v}
function download(name,v){
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([typeof v==='string'?v:JSON.stringify(v,null,2)],{type:'application/octet-stream'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function remember(old){
 undo.push(old);if(undo.length>55)undo.shift();redo=[];saveLocal()
}
function change(fn){
 let old=copy(doc)
 try{fn();checkProject(doc);remember(old)}catch(e){doc=old;alert(e.message)}
 refresh()
}
function historyStep(a,b){if(a.length){if(a.at(-1).pages[0]?.id!==doc.pages[0]?.id)fileHandle=null;b.push(doc);doc=a.pop();saveLocal();refresh()}}
function choose(o,go=false,multi=false){
 if(!o)selection=[]
 else if(multi&&selected()&&parent(o)===parent(selected())&&!o.boxes)selection=selection.includes(o.id)?selection.filter(x=>x!==o.id):[o.id,...selection]
 else selection=[o.id]
 reveal(o);refresh();if(go&&o)node(o)?.scrollIntoView({block:'nearest',inline:'nearest'})
}
const styleOpts={font:['Arial','Georgia','Times New Roman','Calibri','Consolas'],borderStyle:['solid','dashed','dotted','double'],align:['left','center','right']}
const styleFields=o=>Object.entries(style(o)).map(([k,v])=>field((fieldNames[k]||k)+(o&&Object.hasOwn(o.style,k)?' •':''),v,'style.'+k,styleOpts[k])).join('')
function inspect(){
 let o=selected(),b=currentBox(),d=o?.data
 let html='<h2>'+(d?esc(d.type):b?'Topic box':o?'Page':'Document')+'</h2>'
 if(!o||o.boxes){
 html+=o?field('Page name',o.title,'title'):''
 html+='<p>'+pageSummary()+'<br>'+doc.width+' × '+doc.height+' inches</p>'
 }else{
 html+=field('Locked',o.locked,'locked')+'<fieldset style="padding:0;border:0" '+(locked(o)?'disabled':'')+'>'
 if(b===o)html+=field('Topic',o.title,'title')+field('Resize',b.resize,'resize',['Preserve','Reflow','Scale','Repack'])+buttons('Fit box|Repack box')+groupTools(b)+sectionControls(b)+'<details><summary>＋ Add content</summary><div class=row>'+Object.keys(types).map(t=>btn('+ '+t,'add:'+t)).join('')+'</div></details>'
 else{
 html+=field('Name',d.name,'data.name')+frameControls(o)
 if(['table','graph'].includes(d.type))html+='<div id=matrixEditor></div>'
 for(let [k,v] of Object.entries(types[d.type])){
 if(d.type==='table'&&!['title','example'].includes(k)||['points','curves'].includes(k))continue
 let value=d[k]
 if(k==='src'){html+='<input type=file id=asset accept="image/*">';continue}
 if(isImage(o)&&['ratio','crop'].includes(k))continue
 else if(typeof v==='boolean'||typeof v==='number')html+=field(k,value,'data.'+k)
 else html+='<div>'+k+(Array.isArray(v)?(['rows','points','widths'].includes(k)?' · JSON':' · one per line'):'')+'</div><textarea data-key="data.'+k+'">'+esc(Array.isArray(v)?(['rows','points','widths'].includes(k)?JSON.stringify(value):value.join('\n')):value)+'</textarea>'
 }
 html+=btn('Fit element')
 }
 let dest=d?boxes():doc.pages
 html+='<label>Move to<select id=dest>'+dest.map((t,i)=>'<option value="'+t.id+'" '+(t===parent(o)?'selected':'')+'>'+ (i+1)+' '+esc(t.boxes?pageLabel(t):t.title)+'</option>').join('')+'</select></label>'+field('Allow overlap',!!o.overlap,'overlap')+'</fieldset>'
 if(selection.length>1)html+=buttons('Left|Top|Space X|Space Y')
 }
 if(o)html+='<details><summary>Arrange</summary>'+buttons('Earlier|Later|Duplicate')+(o.boxes?'':buttons('To front|To back'))+'</details>'+'<details><summary>Formatting overrides</summary>'+localStyles(o)+btn('Reset overrides')+'</details>'
 let removal=o?'<div class="remove">'+toolIcon('Delete','Delete '+(selection.length>1?'selection':o.boxes?'page':b===o?'topic':'element'),true)+'</div>':''
 if(selection.length>1)html='<h2>'+selection.length+' selected</h2>'+buttons('Left|Top|Space X|Space Y'+(o.elements?'|Group topics':''))+'<details><summary>Formatting overrides</summary>'+localStyles(o)+btn('Reset overrides')+'</details>'
 $('#editor').innerHTML=html+localLayout(o)+removal
 if(d&&selection.length===1){writingTools(o);if($('#matrixEditor'))matrixEditor(o)}
 bindInspector(o)
}
function audit(){
 syncToolbar()
 alerts=validate();navigate();utilization()
 all('canvas',$('#pages')).forEach(n=>n.remove())
 $('#issues').innerHTML='<h3>'+alerts.length+' layout issues</h3>'+alerts.map(([id,m])=>btn(m+' · '+(find(id).title||find(id).data?.type||'topic'),'select:'+id)).join('')+(heat?'<h3>Estimated whitespace</h3>Blue outside · amber inside<br>Line bounds, math and graphic footprints. Spacing excluded from recovery estimate.'+doc.pages.map((p,i)=>'<p>P'+(i+1)+' · '+analyze(p)+'</p>'+suggestions(p)).join(''):'')
 refreshPreview?.()
 $('footer').textContent=pageSummary()+'　/　'+boxes().length+' topics　/　'+sum(boxes().map(b=>b.elements.length))+' elements　 ·　 '+alerts.length+' issues　 ·　 '+Math.round(zoom*100)+'%　 ·　 Ctrl-click to multi-select　 ·　 Drag blank workspace to pan'
}
function refresh(){
 grid=doc.view?.grid??false;snap=doc.view?.snap??true;sensitivity=doc.view?.sensitivity??4
 selection=selection.filter(id=>find(id));$('#title').value=doc.title;draw();inspect();audit()
}
function resize(o,old){
 if(o.elements&&(o.w!==old.w||o.h!==old.h))constrainTopic(o,old,o.w,o.h)
 else clamp(o)
}
function edit(n){
 let k=n.dataset.key,o=selected(),v=val(n)
 if(!k||n.type==='number'&&(!n.value||!Number.isFinite(v)))return
 if(!backup)backup=copy(doc);notice('Unsaved changes')
 try{
 if(k==='project')doc.title=v
 else if(k.startsWith('data.')){
 let key=k.slice(5)
 if(Array.isArray(o.data[key]))v=['rows','points','widths'].includes(key)?JSON.parse(v):v?v.split('\n'):[]
 let data={...o.data,[key]:v};validateData(data);o.data=data;remeasure(o)
 }else if(k.startsWith('style.')){
 check(typeof v!=='string'||/^[#\w ,.-]+$/.test(v),'Invalid style');o.style[k.slice(6)]=v
 }else{let old=copy(o);o[k]=v;if(['x','y','w','h'].includes(k))resize(o,old)}
 n.setCustomValidity('');if(k.startsWith('data.')){for(let el of parent(o).elements)node(el).style.cssText=pos(el);let boxNode=node(parent(o));boxNode.style.height=parent(o).h+'px';$('.content',node(o)).outerHTML=content(o,style(o))}else if(o?.data&&k.startsWith('style.'))$('.content',node(o)).outerHTML=content(o,style(o));else if(k!=='project')draw();clearTimeout(timer);timer=setTimeout(audit,180)
 }catch(e){n.setCustomValidity(e.message);n.reportValidity()}
}
function finish(k){
 if(backup){remember(backup);backup=null;if(['locked','x','y','w','h'].includes(k))inspect();audit()}
}
$('#title').dataset.key='project'
for(let root of [$('#editor'),$('#title')]){
 root.oninput=e=>edit(e.target)
 root.onchange=e=>{
 let n=e.target,o=selected()
 if(n.id==='dest')change(()=>{let t=find(n.value);if(locked(t))throw Error('Destination locked');siblings(o).splice(siblings(o).indexOf(o),1);let list=t.boxes||t.elements;list.push(o);clamp(o);if(t.boxes){let spot=place(o,safe(t),list.slice(0,-1),style(t).gap);if(spot)Object.assign(o,spot)}})
 else if(n.id==='asset'&&n.files[0]){
 let f=new FileReader();f.onload=()=>{let img=new Image();img.onload=()=>change(()=>{o.data.src=f.result;o.originalSize=[img.width,img.height];o.data.ratio=img.width/img.height;o.imageMode='Contain';o.h=measure(o,style(o)).h});img.onerror=()=>alert('Cannot decode image');img.src=f.result};f.readAsDataURL(n.files[0])
 }else finish(n.dataset.key)
 }
}
const siblings=o=>o.boxes?doc.pages:o.elements?parent(o).boxes:parent(o).elements
function insert(o){
 let p=currentPage(),b=currentBox(),list=o.boxes?doc.pages:o.elements?p.boxes:b?.elements
 check(list&&!locked(o.data?b:p),'Select an unlocked topic first')
 if(o.boxes&&doc.targetPages)list.splice(doc.targetPages++,0,o)
 else list.push(o)
 selection=[o.id]
 if(!o.boxes){let a=area(o);o.w=Math.min(o.w,a.w);if(o.data){o.w=a.w;o.h=measure(o,style(o)).h}
 let loc=place(o,a,list.slice(0,-1),4)
 if(loc)Object.assign(o,loc);else{o.x=a.x;o.y=a.y;clamp(o);if(o.data)fit(b)}}
}
function paste(){
 if(!clip.length)return
 change(()=>{let ids=[]
 for(let o of copy(clip)){
 function renew(t){t.id=uid();(t.boxes||t.elements||[]).forEach(renew)}
 if(o.elements)o.foundation=false;renew(o);insert(o);ids.push(o.id)
 }selection=ids})
}
function layout(fitOnly){
 propose(()=>{
 check(boxes().length,'Add a topic first.')
 if(fitOnly)boxes().forEach(b=>fit(b,'fit'))
 else pack(boxes(),doc.pages)
 })
}
Object.assign(actions,{
 'Remove empty placeholders':()=>change(()=>{doc.pages=doc.pages.filter((p,i)=>i<targetCount()||p.boxes.length||p.ink?.length);if(!excess())delete doc.targetPages}),
 'Add page':()=>change(()=>insert(page())),'Add topic':()=>change(()=>insert(box())),
 'Fit element':()=>change(()=>{tighten(selected())}),
 'Fit box':()=>change(()=>fit(currentBox(),'fit')),'Repack box':()=>change(()=>fit(currentBox())),
 'Auto-Optimize':()=>propose(optimize),'Auto-Pack':()=>layout(false),'Auto-Fit':()=>layout(true),
 'Whitespace':()=>{heat=!heat;audit();$('#issues').scrollIntoView({block:'nearest'})},
 Validate:()=>{audit();$('#issues').scrollIntoView({block:'nearest'});if(!alerts.length)notice('No layout issues')},
 Undo:()=>historyStep(undo,redo),Redo:()=>historyStep(redo,undo),
 Copy:()=>clip=copy(selection.map(find)),Paste:paste,Duplicate:()=>{actions.Copy();paste()},
 Delete:()=>change(()=>{for(let o of selection.map(find)){if(locked(o)||o.boxes&&doc.pages.length===1)continue;let a=siblings(o);a.splice(a.indexOf(o),1);if(o.boxes&&doc.targetPages>=doc.pages.length)delete doc.targetPages}selection=[]}),
 'Reset overrides':()=>change(()=>selected().style={}),
 '−':()=>scale(-.1),'+':()=>scale(.1),'Fit width':()=>scale(($('article').clientWidth-64)/(96*doc.width)-zoom),
 Preview:()=>openPaperPreview(),
 'Export PDF':async()=>{await ready();audit();if(confirm((excess()?pageSummary()+'. All '+doc.pages.length+' pages will print. ':'')+(alerts.length?alerts.length+' issues — content may be clipped. ':'')+'Save as PDF at 100% with '+doc.width.toFixed(2)+' × '+doc.height.toFixed(2)+' in paper. Use no margins, disable headers and footers, and enable background graphics. Anything beyond the paper edge will be clipped.'))window.print()},
 Save:()=>download(doc.title+'.project.json',doc),'Save As':()=>{let name=prompt('Project name',doc.title);if(name){change(()=>doc.title=name);actions.Save()}},
 Open:()=>$('#open').click()
})
function scale(delta){zoom=Math.max(.2,Math.min(3,zoom+delta));refresh()}
for(let [k,step] of [['Earlier',-1],['Later',1]])actions[k]=()=>change(()=>{let o=selected(),a=siblings(o),i=a.indexOf(o);if(a[i+step]&&!locked(o)){a.splice(i,1);a.splice(i+step,0,o)}})
for(let cmd of ['Left','Top','Space X','Space Y'])actions[cmd]=()=>change(()=>{
 let axis=['Left','Space X'].includes(cmd)?'x':'y',size=axis==='x'?'w':'h',items=selection.map(find).sort((a,b)=>a[axis]-b[axis]),first=items[0],last=items.at(-1),x=first[axis],gap=(last[axis]+last[size]-x-sum(items.map(o=>o[size])))/(items.length-1)
 items.forEach(o=>{if(!locked(o))o[axis]=x;if(cmd.startsWith('Space'))x+=gap+o[size]})
})
$('#open').onchange=async e=>{let file=e.target.files[0];e.target.value='';if(file)try{let a=checkProject(JSON.parse(await file.text()));change(()=>{fileHandle=null;doc=a;selection=[]})}catch(err){alert(err.message)}}
document.onclick=e=>{
 let cmd=e.target.closest('button')?.dataset.cmd;if(!cmd)return
 if(cmd.startsWith('select:')){e.preventDefault();choose(find(cmd.slice(7)),true,e.ctrlKey)}
 else if(cmd.startsWith('add:'))change(()=>insert(element(cmd.slice(4))))
 else actions[cmd]?.()
}
$('#outline').addEventListener('toggle',e=>{if(e.target.isConnected){let id=e.target.dataset.tree;if(e.target.open)fold.delete(id);else fold.add(id)}},true)
document.onkeydown=e=>{
 if(e.target.isContentEditable||$('dialog').open||e.target.matches('input,textarea,select'))return
 let cmd=e.ctrlKey&&!e.key.startsWith('Arrow')?({s:'Save',z:e.shiftKey?'Redo':'Undo',y:'Redo',c:'Copy',v:'Paste',d:'Duplicate'})[e.key.toLowerCase()]:e.key
 if(actions[cmd]){e.preventDefault();actions[cmd]()}
 if(cmd==='Escape')choose()
 if(cmd?.startsWith('Arrow')&&selected()&&!selected().boxes){
 e.preventDefault()
 change(()=>{
 const items=selection.map(find).filter(o=>!locked(o)&&!o.positionLock)
 const initial=items.map(({x,y})=>({x,y}))
 for(const o of items){
 o[/Left|Right/.test(cmd)?'x':'y']+=(/Up|Left/.test(cmd)?-1:1)*(e.shiftKey?10:e.ctrlKey?.1:1)
 clamp(o)
 }
 if(items[0]?.elements){
 const plan=pushPlan(parent(items[0]),items)
 if(plan)applyPush(plan)
 else items.forEach((o,i)=>Object.assign(o,initial[i]))
 }
 })
 }
}
$('article').onpointerdown=e=>{
 if(columnDrag(e))return
 let t=e.target.closest('[data-id]'),o=t&&find(t.dataset.id),handle=e.target.matches('.handle')
 if(!handle&&o?.data&&doublePress(o.id,e)){if(isImage(o)){choose(o);if(!locked(o))expandImage(o)}else openInline(o);return}
 if(!o||o.boxes){drag={pan:true,x:e.clientX,y:e.clientY};if(o)choose(o);return}
 if(e.ctrlKey||!selection.includes(o.id))choose(o,false,e.ctrlKey)
 if(e.ctrlKey||locked(o)||(!handle&&o.positionLock)||document.body.classList.contains('clean'))return
 if(isImage(o)){e.preventDefault();$('article').setPointerCapture(e.pointerId)}
 drag={x:e.clientX,y:e.clientY,old:copy(doc),edge:e.target.dataset.edge,ratio:isImage(o)?naturalSize(o).ratio:null,items:(handle?[o]:selection.map(find)).filter(i=>!locked(i)&&(handle||!i.positionLock)).map(i=>[i,copy(i)]),handle}
 if(o.elements&&!handle&&drag.items.length===1)startTopicMove(e,o)
 if(handle&&o.elements){e.preventDefault();$('article').setPointerCapture(e.pointerId)}
}
document.onpointermove=e=>{
 if(!drag){
 const art=$('article')
 if(art.classList.contains('columnHover'))$('.columnMarker')?.remove()
 art.classList.toggle('columnHover',!!e.target.closest?.('td,th')&&columnDrag(e))
 return
 }
 let dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(drag.pan){$('article').scrollBy(-dx,-dy);drag.x=e.clientX;drag.y=e.clientY;return}
 if(!dx&&!dy&&!drag.moved)return
 if(drag.column){drag.moved=true;drag.update(e.clientX);return}
 if(drag.anchor){drag.moved=true;drag.alt=e.altKey;moveTopic(drag,e.clientX,e.clientY);return}
 if(drag.handle&&drag.items[0][0].elements){drag.moved=true;resizeWithPush(drag,dx/zoom,dy/zoom);return}
 if(!drag.handle){let art=$('article'),r=art.getBoundingClientRect();if(e.clientY>r.bottom-32||e.clientY<r.top+32)art.scrollBy(0,e.clientY>r.bottom-32?28:-28)}
 if(drag.items.length>1&&!drag.handle){

 for(const [o,old] of drag.items){
 const a=area(o)
 dx=Math.max((a.x-old.x)*zoom,Math.min(dx,(a.x+a.w-old.x-old.w)*zoom))
 dy=Math.max((a.y-old.y)*zoom,Math.min(dy,(a.y+a.h-old.y-old.h)*zoom))
 }
 }
 drag.moved=true;all('.guide').forEach(n=>n.remove())
 for(let [o,old] of drag.items){
 if(drag.edge){dragImage(o,old,dx/zoom,dy/zoom);continue}
 for(let [k,d] of [['x',dx],['y',dy]]){
 let key=drag.handle?(k==='x'?'w':'h'):k,v=old[key]+d/zoom
 if(grid&&snap&&drag.items.length===1)v=Math.round(v/8)*8
 if(snap&&drag.items.length===1&&!drag.handle&&!e.altKey){
 let other=alignGuide(o,k,v)
 if(other){v=other.v;let line=document.createElement('div');line.className='guide';line.style.cssText=k==='x'?'left:'+other.line+'px;width:1px;height:100%':'top:'+other.line+'px;height:1px;width:100%';node(o).parentElement.append(line)}
 }
 o[key]=v
 }
 clamp(o);let n=node(o);for(let key of ['left','top','width','height'])n.style[key]=o[{left:'x',top:'y',width:'w',height:'h'}[key]]+'px'
 }
 if(drag.items.length>1&&drag.items[0][0].elements){
 const group=drag.items.map(([o])=>o),plan=pushPlan(parent(group[0]),group)
 if(plan)drag.groupMove={positions:group.map(({x,y})=>({x,y})),plan}
 else group.forEach((b,i)=>{
 const {x,y}=drag.groupMove?.positions[i]||drag.items[i][1]
 Object.assign(b,{x,y});node(b).style.cssText=pos(b)
 })
 previewPush(drag,drag.groupMove?.plan)
 }
}
document.onpointerup=e=>{
 const state=drag;drag=null
 if(!state?.moved)return
 if(state.ghost&&!dropTopic(state)){doc=state.old;refresh();notice('Drop inside a page with room for the topic.');return}
 if(state.validSize)applyPush(state.validSize.plan)
 if(state.groupMove)applyPush(state.groupMove.plan)
 if(state.column)remeasure(state.items[0][0])
 else if(!state.ghost&&!state.handle)transfer(e,state)
 if(!state.column&&state.items.some(([o])=>!o.overlap&&siblings(o).some(t=>t!==o&&!t.overlap&&hit(o,t)&&!state.items.some(([v])=>v===t)))){doc=state.old;refresh();notice('Overlap prevented. Enable Allow overlap to place here.');return}
 remember(state.old);refresh()
}
async function ready(){await Promise.all([document.fonts.ready,...all('#pages img').map(i=>i.decode().catch(()=>{}))])}

