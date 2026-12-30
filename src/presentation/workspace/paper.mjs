// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createPaper({appPort,dialogsPort,layoutPort,modelPort,renderPort,studioPort,writingPort}){
const defaults={enabled:true,corner:'Bottom right',format:'1/4',size:6,font:'Regular',color:'#222222',offset:3,start:1,skip:false,alternate:false,omit:true,reserved:false}
function obstacles(p,items){
 return layoutPort.layoutPageObstacles(p,items)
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
 if(v.size<1||v.offset<0||!Number.isInteger(v.start))return alert('Check size, offset and starting number.')
 appPort.change(project=>project.numbers=v);dialogsPort.modal.close()
}
function decoratePages(project=modelPort.currentProject()){
 for(let p of project.pages){
 let root=renderPort.node(p),f=layoutPort.folio(p,project),v=project.numbers
 if(f){let n=document.createElement('div');n.className='number';n.style.cssText=renderPort.pos(f)
 Object.assign(n.style,{color:v.color,fontSize:v.size+'pt',fontStyle:v.font==='Italic'?'italic':'normal',fontWeight:v.font==='Bold'?'bold':'normal',textAlign:f.right?'right':'left'})
 n.textContent=f.text;root.append(n)}
 for(let a of p.ink||[])root.insertAdjacentHTML('beforeend',inkSVG(a))
 for(let name of studioPort.sections(p).filter(Boolean)){
 let group=p.boxes.filter(b=>b.section===name)
 if(!group.some(b=>b.outline))continue
 let x=Math.min(...group.map(b=>b.x)),y=Math.min(...group.map(b=>b.y))
 let n=document.createElement('div');n.className='boundary';n.style.cssText=renderPort.pos({x,y,w:Math.max(...group.map(b=>b.x+b.w))-x,h:Math.max(...group.map(b=>b.y+b.h))-y})
 root.append(n)
 }
 }}
const inkDefaults={kind:'Line',weight:3,line:'Solid',color:'#111111',fill:false,behind:false,locked:false,label:'Section'}
let pendingInk=null
function inkSVG(a){
 let [[x,y],...rest]=a.points,[u,v]=rest.at(-1)||[x,y],angle=Math.atan2(v-y,u-x)
 let shape='<polyline points="'+a.points.map(t=>t.join(',')).join(' ')+'"/>'
 if(a.kind==='Rectangle')shape='<rect x="'+Math.min(x,u)+'" y="'+Math.min(y,v)+'" width="'+Math.abs(x-u)+'" height="'+Math.abs(y-v)+'"/>'
 if(a.kind==='Arrow')shape+='<path d="M'+u+' '+v+'l'+(-13*Math.cos(angle-.5))+' '+(-13*Math.sin(angle-.5))+' M'+u+' '+v+'l'+(-13*Math.cos(angle+.5))+' '+(-13*Math.sin(angle+.5))+'"/>'
 if(a.kind==='Label')shape='<text x="'+x+'" y="'+y+'" font-size="'+(a.weight+11)+'" stroke="none" fill="'+a.color+'">'+modelPort.esc(a.label)+'</text>'
 let dash={Dotted:'1 5',Dashed:'9 5'}[a.line]||'none'
 return '<svg class="ink" data-ink="'+a.id+'" style="z-index:'+(a.behind?0:4)+'" width="100%" height="100%"><g stroke="'+a.color+'" stroke-width="'+a.weight+'" stroke-linecap="round" stroke-dasharray="'+dash+'" fill="'+(a.fill&&a.kind==='Rectangle'?a.color:'none')+'">'+shape+(a.line==='Double'?'<g stroke="white" stroke-width="'+a.weight/3+'">'+shape+'</g>':'')+'</g></svg>'
}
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
 if(a)appPort.change(project=>{const target=project.pages.flatMap(p=>p.ink||[]).find(t=>t.id===a.id);modelPort.check(target,"Drawing no longer exists.");Object.assign(target,opts)})
 else{pendingInk=opts;modelPort.$('#pages').classList.add('drawing');modelPort.notice('Drag to draw · Esc cancels')}
 }
 if(a){
 const pageId=modelPort.currentProject().pages.find(p=>p.ink?.includes(a)).id
 appPort.actions['Delete drawing']=()=>{appPort.change(project=>{const list=modelPort.projectQueries(project).find(pageId)?.ink;modelPort.check(list?.some(t=>t.id===a.id),"Drawing no longer exists.");list.splice(list.findIndex(t=>t.id===a.id),1)});dialogsPort.modal.close()}
 appPort.actions['Duplicate drawing']=()=>{appPort.change(project=>{const list=modelPort.projectQueries(project).find(pageId)?.ink,target=list?.find(t=>t.id===a.id);modelPort.check(target,"Drawing no longer exists.");list.push({...modelPort.copy(target),id:modelPort.uid(),points:target.points.map(([x,y])=>[x+6,y+6])})});dialogsPort.modal.close()}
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
 const {token,draft}=modelPort.projectSession.begin("drawing"),{find,safe}=modelPort.projectQueries(draft),p=find(root.dataset.id),r=root.getBoundingClientRect(),s=safe(p)
 const xy=t=>[Math.max(s.x,Math.min(s.x+s.w,(t.clientX-r.left)/modelPort.zoom)),Math.max(s.y,Math.min(s.y+s.h,(t.clientY-r.top)/modelPort.zoom))]
 let first=xy(e),a
 if(pendingInk){a={...pendingInk,id:modelPort.uid(),points:[first,first]};(p.ink??=[]).push(a);pendingInk=null;svg=null;root.insertAdjacentHTML('beforeend',inkSVG(a))}
 else a=p.ink.find(t=>t.id===svg.dataset.ink)
 let before=a.points,edge=before.findIndex(([x,y],i)=>(!i||i===before.length-1)&&Math.hypot(first[0]-x,first[1]-y)<7)
 let move=t=>{
 if(!modelPort.projectSession.isCurrent(token)){activeDrawing?.cancel();return}
 let q=xy(t)
 if(modelPort.snap&&!t.altKey)for(let b of p.boxes)for(let [i,k,w] of [[0,'x','w'],[1,'y','h']])for(let v of [b[k],b[k]+b[w]])if(Math.abs(v-q[i])<4)q[i]=v
 if(svg){a.points=before.map(([x,y],i)=>edge<0||a.kind==='Label'?[x+q[0]-first[0],y+q[1]-first[1]]:i===edge?q:[x,y])}
 else if(a.kind==='Pen')a.points.push(q)
 else{
 if(t.shiftKey)q[Math.abs(q[0]-first[0])>Math.abs(q[1]-first[1])?1:0]=Math.abs(q[0]-first[0])>Math.abs(q[1]-first[1])?first[1]:first[0]
 if(a.kind==='Horizontal')q[1]=first[1]
 if(a.kind==='Vertical')q[0]=first[0]
 a.points=[first,q]
 }
 modelPort.$('[data-ink="'+a.id+'"]',root).outerHTML=inkSVG(a)
 }
 function stop(commit){
 document.removeEventListener('pointermove',move)
 document.removeEventListener('pointerup',release)
 document.removeEventListener('pointercancel',cancel)
 activeDrawing=null
 try{if(commit)modelPort.projectSession.commit(token,draft);else modelPort.projectSession.cancel(token)}
 catch(error){modelPort.projectSession.cancel(token);modelPort.notice(error.message)}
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
  decoratePages,
  defaults,
  inkDefaults,
  startPaper,
  suggestions
 })
}
