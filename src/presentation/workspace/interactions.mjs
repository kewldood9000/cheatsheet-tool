// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createInteractions({appPort,layoutPort,modelPort,renderPort,studioPort}){
// Measure candidate layouts on the actual topic so inherited styles resolve correctly.
function constrainTopic(b,start,w,h,project=modelPort.currentProject()){
 const {safe,parent,style}=modelPort.projectQueries(project)
 const a=safe(parent(b)),maxW=a.x+a.w-start.x,maxH=a.y+a.h-start.y
 const initial=modelPort.copy(start),s=style(b)
 function trial(width,compress){
 Object.assign(b,modelPort.copy(initial))
 b.w=width;b.h=Math.min(h,maxH)
 if(compress)b.style.spacing=0
 if(layoutPort.room(b,project).w<4)return false
 if(b.resize==='Scale'&&!compress&&!b.elements.some(layoutPort.fixedGeometry)){
 const from=layoutPort.room(initial,project),to=layoutPort.room(b,project),factor=Math.min(to.w/from.w,to.h/from.h)
 if(factor<=0)return false
 for(const e of b.elements)if(!e.locked){
 const size=(e.data.type==='formula'?style(e).formula:style(e).body)
 if(factor*style(e).scale*size<s.minimum)return false
 e.x*=factor;e.y*=factor;e.w*=factor;e.style.scale=style(e).scale*factor;e.h=layoutPort.measure(e,style(e),project).h
 }
 }
 let r=layoutPort.room(b,project)
 if(compress||['Reflow','Repack'].includes(b.resize)||b.elements.some(e=>layoutPort.outside(e,r))){
 try{layoutPort.fit(b,b.resize==='Reflow'&&!compress?'reflow':'pack',false,undefined,undefined,project)}catch{return false}
 }
 b.x=start.x;b.y=start.y
 r=layoutPort.room(b,project)
 const minH=r.extra+Math.max(3,...b.elements.map(e=>e.y+e.h))
 if(minH>Math.min(maxH,Math.max(start.h,h))+.01)return false
 b.h=Math.min(maxH,Math.max(minH,h))
 r=layoutPort.room(b,project)
 return b.elements.every((e,i)=>{
 const m=layoutPort.measure(e,style(e),project)
 if(e.data.type==='table'&&e.w<Math.min(start.elements[i].w,24*Math.max(1,e.data.headers.length,e.data.rows[0]?.length||0)))return false
 return !layoutPort.outside(e,r)&&!m.wide&&m.h<=e.h+1&&!b.elements.slice(0,i).some(t=>!t.overlap&&!e.overlap&&layoutPort.hit(t,e))
 })
 }
 function attempt(width){
 const ok=trial(width,false)
 if(ok&&b.h<=h+.01)return true
 const normal=ok?modelPort.copy(b):null
 if(trial(width,true)&&(!normal||b.h<normal.h-.01))return true
 if(normal)Object.assign(b,normal)
 return !!normal
 }
 w=Math.max(2*(s.padding+s.border)+5,Math.min(maxW,w))
 h=Math.max(1,Math.min(h,maxH))
 if(w<=maxW&&attempt(w))return
 let low=w,high=Math.min(start.w,maxW),best=initial
 if(high>=low&&attempt(high))best=modelPort.copy(b)
 for(let i=0;i<10&&high-low>1;i++){
 const mid=(high+low)/2
 if(attempt(mid)){best=modelPort.copy(b);high=mid}else low=mid
 }
 Object.assign(b,best)
}
function columnDrag(e){
 const cell=e.target.closest('#pages .el th,#pages .el td')
 if(!cell)return false
 const table=cell.closest('table'),o=modelPort.find(table.closest('.el').dataset.id)
 if(!o||modelPort.locked(o)||o.sizeLock||o.data.type!=='table')return false
 const rect=cell.getBoundingClientRect(),cells=Array.from(table.rows[0].cells)
 const index=Math.abs(e.clientX-rect.right)<5?cell.cellIndex:Math.abs(e.clientX-rect.left)<5?cell.cellIndex-1:-1
 if(index<0||index>=cells.length-1)return false
 if(e.type==='pointermove'){
 const marker=document.createElement('div'),r=table.getBoundingClientRect()
 marker.className='columnMarker'
 Object.assign(marker.style,{left:(cells[index].getBoundingClientRect().right-2)+'px',top:r.top+'px',height:r.height+'px'})
 document.body.append(marker)
 return true
 }
 modelPort.$('.columnMarker')?.remove()
 e.preventDefault()
 const px=cells.map(n=>n.getBoundingClientRect().width),total=modelPort.sum(px)
 appPort.choose(o)
 modelPort.$('article').setPointerCapture(e.pointerId)
 const request=modelPort.projectSession.begin('gesture'),target=modelPort.projectQueries(request.draft).find(o.id)
 appPort.drag={...request,column:true,items:[[target,modelPort.copy(target)]],handle:true,x:e.clientX,y:e.clientY}
 appPort.drag.update=x=>{
 const both=px[index]+px[index+1],min=Math.min(both/3,12*modelPort.zoom)
 const first=Math.max(min,Math.min(both-min,px[index]+x-appPort.drag.x))
 const widths=px.slice();widths.splice(index,2,first,both-first)
 target.data.widths=widths.map(n=>100*n/total)
 modelPort.$('.content',renderPort.node(target)).outerHTML=renderPort.content(target,modelPort.style(target,request.draft),request.draft)
 modelPort.all('#matrixEditor input[placeholder="Auto"]').forEach((n,i)=>{if(i<widths.length)n.value=+target.data.widths[i].toFixed(2)})
 }
 return true
}
function startTopicMove(e,o){
 const art=modelPort.$('article'),rect=renderPort.node(o).getBoundingClientRect()
 e.preventDefault();art.setPointerCapture(e.pointerId)
 appPort.drag.anchor={x:e.clientX-rect.left,y:e.clientY-rect.top,scroll:art.scrollTop}
 appPort.drag.pointer=[e.clientX,e.clientY]
}
function moveTopic(state,x,y){
 const project=state.draft,{locked,parent,safe}=modelPort.projectQueries(project)
 const art=modelPort.$('article'),a=art.getBoundingClientRect(),[o,old]=state.items[0]
 state.pointer=[x,y]
 if(!state.ghost){
 state.extension=document.createElement('div')
 state.extension.className='pageExtension'
 document.body.append(state.extension)
 const ghost=renderPort.node(o).cloneNode(true)
 ghost.removeAttribute('data-id')
 ghost.classList.add('moveGhost')
 ghost.style.transform='scale('+modelPort.zoom+')'
 document.body.append(ghost);state.ghost=ghost
 renderPort.node(o).style.opacity='.22'
 }
 const left=x-state.anchor.x,top=y-state.anchor.y
 Object.assign(state.ghost.style,{left:left+'px',top:top+'px'})
 const dest=project.pages.find(p=>{const r=renderPort.node(p).getBoundingClientRect();return !locked(p)&&y>=r.top&&y<=r.bottom&&x>=r.left&&x<=r.right})
 const pg=dest||parent(o),r=renderPort.node(pg).getBoundingClientRect(),limit=safe(pg)
 const pos={...old,x:(left-r.left)/modelPort.zoom,y:(top-r.top)/modelPort.zoom}
 state.target=dest&&old.w<=limit.w+.01&&old.h<=limit.h+.01?dest:null
 state.location=pos
 const beyond=!state.target||layoutPort.outside(pos,limit)
 state.ghost.classList.toggle('beyond',beyond)
 const begin=r.top+limit.y*modelPort.zoom,end=begin+limit.h*modelPort.zoom,bottom=top+old.h*modelPort.zoom
 state.extension.hidden=!beyond||top>=begin&&bottom<=end
 Object.assign(state.extension.style,{left:r.left+'px',width:r.width+'px',top:(top<begin?top:end)+'px',height:Math.max(0,begin-top,bottom-end)+'px'})
 modelPort.all('#pages .dropTarget').forEach(n=>n.classList.remove('dropTarget'))
 if(state.target)renderPort.node(dest).classList.add('dropTarget')
 planMove(state)
 const rate=y<a.top+45?-16:y>a.bottom-45?16:0
 if(rate&&!state.raf)state.raf=requestAnimationFrame(()=>{
 state.raf=0
 if(appPort.drag!==state)return
 const last=art.scrollTop,py=state.pointer[1]
 if(py<a.top+45||py>a.bottom-45)art.scrollTop+=py<a.top+45?-16:16
 if(art.scrollTop!==last)moveTopic(state,...state.pointer)
 })
}
function dropTopic(state){
 const {parent}=modelPort.projectQueries(state.draft)
 state.ghost.remove();state.extension.remove()
 if(!state.target||state.validMove?.page!==state.target)return false
 const [o]=state.items[0],dest=state.target,src=parent(o)
 if(src!==dest){
 src.boxes.splice(src.boxes.indexOf(o),1);dest.boxes.push(o)
 }
 o.x=state.validMove.dest.x;o.y=state.validMove.dest.y
 applyPush(state.validMove.plan)
 if(src!==dest)studioPort.reveal(o,state.draft)
 return true
}
function cancelMove(){
 if(!appPort.drag)return
 appPort.drag.ghost?.remove();appPort.drag.extension?.remove()
 if(appPort.drag.token)modelPort.projectSession.cancel(appPort.drag.token)
 appPort.drag=null;appPort.refresh()
}
document.addEventListener('pointercancel',cancelMove)
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&appPort.drag){e.stopImmediatePropagation();cancelMove()}},true)
// Plan from the original positions on every pointer frame. Only commit on release.
function pushPlan(page,anchors,project=modelPort.currentProject()){
 const {safe}=modelPort.projectQueries(project)
 const bounds=safe(page),active=new Set(anchors.map(b=>b.id))
 const neighbors=page.boxes.filter(b=>!active.has(b.id)&&!b.overlap)
 const immovable=layoutPort.layoutPageObstacles(page,neighbors.filter(b=>b.locked||b.positionLock||b.manual),project)
 const mobile=neighbors.filter(b=>!immovable.includes(b))
 const fixed=anchors.filter(b=>!b.overlap)
 if(fixed.some(b=>layoutPort.outside(b,bounds)||immovable.some(t=>layoutPort.hit(t,b))))return null
 let budget=180
 function solve(front,placed,remaining,plan){
 if(--budget<0)return null
 const b=remaining.find(o=>front.some(a=>layoutPort.hit(o,a)))
 if(!b)return plan
 if(plan.size>90)return null
 const rest=remaining.filter(t=>t!==b)
 const options=[]
 for(const a of front.filter(t=>layoutPort.hit(t,b))){
 for(const [k,size] of [['x','w'],['y','h']]){
 for(const edge of [a[k]+a[size],a[k]-b[size]]){
 const next={...b,[k]:edge}
 if(layoutPort.outside(next,bounds)||placed.some(t=>layoutPort.hit(t,next)))continue
 options.push({next,distance:Math.abs(edge-b[k])})
 }
 }
 }
 function attempt(next){
 const updated=new Map(plan);updated.set(b,{x:next.x,y:next.y})
 return solve([...front,next],[...placed,next],rest,updated)
 }
 for(const {next} of options.sort((a,b)=>a.distance-b.distance)){
 const answer=attempt(next)
 if(answer)return answer
 if(budget<0)return null
 }
 // A blocked chain can also use a nearby vacant region, including the vacated slot.
 const occupied=[...placed,...rest]
 const xs=new Set([bounds.x,b.x]),ys=new Set([bounds.y,b.y])
 for(const t of occupied){xs.add(t.x+t.w);xs.add(t.x-b.w);ys.add(t.y+t.h);ys.add(t.y-b.h)}
 const nearest=(s,v)=>[...s].sort((a,b)=>Math.abs(a-v)-Math.abs(b-v)).slice(0,24)
 let best,dist=1/0
 for(const x of nearest(xs,b.x))for(const y of nearest(ys,b.y)){
 const d=Math.hypot(x-b.x,y-b.y)
 if(d>=dist)continue
 const r={...b,x,y}
 if(!layoutPort.outside(r,bounds)&&!occupied.some(t=>layoutPort.hit(t,r))){best=r;dist=d}
 }
 return best?attempt(best):null
 }
 return solve(fixed,[...fixed,...immovable],mobile,new Map())
}
function applyPush(plan){
 for(const [box,xy] of plan)Object.assign(box,xy)
}
function previewPush(state,plan){
 for(const b of state.previewed||[])renderPort.node(b).style.removeProperty('transform')
 state.previewed=[]
 if(!plan)return
 for(const [b,xy] of plan){
 renderPort.node(b).style.transform='translate('+(xy.x-b.x)+'px,'+(xy.y-b.y)+'px)'
 state.previewed.push(b)
 }
}
function planMove(state){
 const project=state.draft,{safe,parent}=modelPort.projectQueries(project)
 const [b,start]=state.items[0],page=state.target
 if(!page){previewPush(state,null);return}
 const a=safe(page),dest={...state.location}
 for(const [key,size] of [['x','w'],['y','h']]){
 if(modelPort.snap&&!state.alt){
 if(modelPort.grid)dest[key]=Math.round(dest[key]/8)*8
 if(page===parent(b))dest[key]=studioPort.alignGuide(b,key,dest[key],project)?.v??dest[key]
 }
 dest[key]=Math.max(a[key],Math.min(a[key]+a[size]-b[size],dest[key]))
 }
 const plan=pushPlan(page,[dest],project)
 if(plan)state.validMove={page,dest,plan}
 else if(page===parent(b)){
 const from=state.validMove?.page===page?state.validMove.dest:start
 let lo=0,hi=1
 for(let i=0;i<10;i++){
 const mid=(lo+hi)/2,trial={...dest,x:from.x+(dest.x-from.x)*mid,y:from.y+(dest.y-from.y)*mid}
 const partial=pushPlan(page,[trial],project)
 if(partial){lo=mid;state.validMove={page,dest:trial,plan:partial}}else hi=mid
 }
 }
 const best=state.validMove?.page===page?state.validMove:null
 previewPush(state,best?.plan)
 if(!plan)state.ghost.classList.add('beyond')
 if(best){
 const rect=renderPort.node(page).getBoundingClientRect()
 state.ghost.style.left=rect.left+best.dest.x*modelPort.zoom+'px'
 state.ghost.style.top=rect.top+best.dest.y*modelPort.zoom+'px'
 }
}
function resizeWithPush(state,dx,dy){
 const project=state.draft,{parent}=modelPort.projectQueries(project)
 const [b,start]=state.items[0],page=parent(b)
 const trySize=f=>{
 constrainTopic(b,start,start.w+dx*f,start.h+dy*f,project)
 const plan=pushPlan(page,[b],project)
 if(!plan)return false
 state.validSize={box:modelPort.copy(b),plan};return true
 }
 if(!trySize(1)){
 let lo=0,hi=1
 for(let i=0;i<8;i++){
 const mid=(lo+hi)/2
 if(trySize(mid))lo=mid;else hi=mid
 }
 }
 Object.assign(b,state.validSize?.box||modelPort.copy(start))
 renderPort.node(b).outerHTML=renderPort.boxMarkup(b,project);renderPort.node(b).classList.add('sel')
 previewPush(state,state.validSize?.plan)
}
 return Object.freeze({
  applyPush,
  cancelMove,
  columnDrag,
  constrainTopic,
  dropTopic,
  moveTopic,
  previewPush,
  pushPlan,
  resizeWithPush,
  startTopicMove
 })
}
