'use strict'
// Measure candidate layouts on the actual topic so inherited styles resolve correctly.
function constrainTopic(b,start,w,h){
 const a=safe(parent(b)),maxW=a.x+a.w-start.x,maxH=a.y+a.h-start.y
 const initial=copy(start),s=style(b)
 function trial(width,compress){
 Object.assign(b,copy(initial))
 b.w=width;b.h=Math.min(h,maxH)
 if(compress)b.style.spacing=0
 if(room(b).w<4)return false
 if(b.resize==='Scale'&&!compress&&!b.elements.some(fixedGeometry)){
 const from=room(initial),to=room(b),factor=Math.min(to.w/from.w,to.h/from.h)
 if(factor<=0)return false
 for(const e of b.elements)if(!e.locked){
 const size=(e.data.type==='formula'?style(e).formula:style(e).body)
 if(factor*style(e).scale*size<s.minimum)return false
 e.x*=factor;e.y*=factor;e.w*=factor;e.style.scale=style(e).scale*factor;e.h=measure(e,style(e)).h
 }
 }
 let r=room(b)
 if(compress||['Reflow','Repack'].includes(b.resize)||b.elements.some(e=>outside(e,r))){
 try{fit(b,b.resize==='Reflow'&&!compress?'reflow':'pack')}catch{return false}
 }
 b.x=start.x;b.y=start.y
 r=room(b)
 const minH=r.extra+Math.max(3,...b.elements.map(e=>e.y+e.h))
 if(minH>Math.min(maxH,Math.max(start.h,h))+.01)return false
 b.h=Math.min(maxH,Math.max(minH,h))
 r=room(b)
 return b.elements.every((e,i)=>{
 const m=measure(e,style(e))
 if(e.data.type==='table'&&e.w<Math.min(start.elements[i].w,24*Math.max(1,e.data.headers.length,e.data.rows[0]?.length||0)))return false
 return !outside(e,r)&&!m.wide&&m.h<=e.h+1&&!b.elements.slice(0,i).some(t=>!t.overlap&&!e.overlap&&hit(t,e))
 })
 }
 function attempt(width){
 const ok=trial(width,false)
 if(ok&&b.h<=h+.01)return true
 const normal=ok?copy(b):null
 if(trial(width,true)&&(!normal||b.h<normal.h-.01))return true
 if(normal)Object.assign(b,normal)
 return !!normal
 }
 w=Math.max(2*(s.padding+s.border)+5,Math.min(maxW,w))
 h=Math.max(1,Math.min(h,maxH))
 if(w<=maxW&&attempt(w))return
 let low=w,high=Math.min(start.w,maxW),best=initial
 if(high>=low&&attempt(high))best=copy(b)
 for(let i=0;i<10&&high-low>1;i++){
 const mid=(high+low)/2
 if(attempt(mid)){best=copy(b);high=mid}else low=mid
 }
 Object.assign(b,best)
}
function columnDrag(e){
 const cell=e.target.closest('#pages .el th,#pages .el td')
 if(!cell)return false
 const table=cell.closest('table'),o=find(table.closest('.el').dataset.id)
 if(!o||locked(o)||o.sizeLock||o.data.type!=='table')return false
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
 $('.columnMarker')?.remove()
 e.preventDefault()
 const px=cells.map(n=>n.getBoundingClientRect().width),total=sum(px)
 choose(o)
 $('article').setPointerCapture(e.pointerId)
 drag={old:copy(doc),column:true,items:[[o,copy(o)]],handle:true,x:e.clientX,y:e.clientY}
 drag.update=x=>{
 const both=px[index]+px[index+1],min=Math.min(both/3,12*zoom)
 const first=Math.max(min,Math.min(both-min,px[index]+x-drag.x))
 const widths=px.slice();widths.splice(index,2,first,both-first)
 o.data.widths=widths.map(n=>100*n/total)
 $('.content',node(o)).outerHTML=content(o,style(o))
 all('#matrixEditor input[placeholder="Auto"]').forEach((n,i)=>{if(i<widths.length)n.value=+o.data.widths[i].toFixed(2)})
 }
 return true
}
function startTopicMove(e,o){
 const art=$('article'),rect=node(o).getBoundingClientRect()
 e.preventDefault();art.setPointerCapture(e.pointerId)
 drag.anchor={x:e.clientX-rect.left,y:e.clientY-rect.top,scroll:art.scrollTop}
 drag.pointer=[e.clientX,e.clientY]
}
function moveTopic(state,x,y){
 const art=$('article'),a=art.getBoundingClientRect(),[o,old]=state.items[0]
 state.pointer=[x,y]
 if(!state.ghost){
 state.extension=document.createElement('div')
 state.extension.className='pageExtension'
 document.body.append(state.extension)
 const ghost=node(o).cloneNode(true)
 ghost.removeAttribute('data-id')
 ghost.classList.add('moveGhost')
 ghost.style.transform='scale('+zoom+')'
 document.body.append(ghost);state.ghost=ghost
 node(o).style.opacity='.22'
 }
 const left=x-state.anchor.x,top=y-state.anchor.y
 Object.assign(state.ghost.style,{left:left+'px',top:top+'px'})
 const dest=doc.pages.find(p=>{const r=node(p).getBoundingClientRect();return !locked(p)&&y>=r.top&&y<=r.bottom&&x>=r.left&&x<=r.right})
 const pg=dest||parent(o),r=node(pg).getBoundingClientRect(),limit=safe(pg)
 const pos={...old,x:(left-r.left)/zoom,y:(top-r.top)/zoom}
 state.target=dest&&old.w<=limit.w+.01&&old.h<=limit.h+.01?dest:null
 state.location=pos
 const beyond=!state.target||outside(pos,limit)
 state.ghost.classList.toggle('beyond',beyond)
 const begin=r.top+limit.y*zoom,end=begin+limit.h*zoom,bottom=top+old.h*zoom
 state.extension.hidden=!beyond||top>=begin&&bottom<=end
 Object.assign(state.extension.style,{left:r.left+'px',width:r.width+'px',top:(top<begin?top:end)+'px',height:Math.max(0,begin-top,bottom-end)+'px'})
 all('#pages .dropTarget').forEach(n=>n.classList.remove('dropTarget'))
 if(state.target)node(dest).classList.add('dropTarget')
 planMove(state)
 const rate=y<a.top+45?-16:y>a.bottom-45?16:0
 if(rate&&!state.raf)state.raf=requestAnimationFrame(()=>{
 state.raf=0
 if(drag!==state)return
 const last=art.scrollTop,py=state.pointer[1]
 if(py<a.top+45||py>a.bottom-45)art.scrollTop+=py<a.top+45?-16:16
 if(art.scrollTop!==last)moveTopic(state,...state.pointer)
 })
}
function dropTopic(state){
 state.ghost.remove();state.extension.remove()
 if(!state.target||state.validMove?.page!==state.target)return false
 const [o]=state.items[0],dest=state.target,src=parent(o)
 if(src!==dest){
 src.boxes.splice(src.boxes.indexOf(o),1);dest.boxes.push(o)
 }
 o.x=state.validMove.dest.x;o.y=state.validMove.dest.y
 applyPush(state.validMove.plan)
 if(src!==dest)reveal(o)
 return true
}
function cancelMove(){
 if(!drag)return
 drag.ghost?.remove();drag.extension?.remove()
 if(drag.old)doc=drag.old
 drag=null;refresh()
}
document.addEventListener('pointercancel',cancelMove)
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&drag){e.stopImmediatePropagation();cancelMove()}},true)
function cram(){
 const original=doc,target=targetCount(),count=boxes().flatMap(b=>b.elements).length
 check(count,'Add content before cramming.')
 const overflow=doc.pages.slice(target)
 check(!overflow.some(p=>p.ink?.length||p.locked||p.boxes.some(b=>locked(b)||fixedGeometry(b)||b.elements.some(e=>e.locked||fixedGeometry(e)))),'Move drawings or unlock content on overflow pages before cramming.')
 const first=layoutOf().columns||automaticColumns[doc.mode]||2
 const columns=[...new Set([first,3,2,4])]
 if(doc.pages.length<=target&&!validate().length)return
 measurements=new Map()
 try{
 for(const scale of [1,.95,.9,.85,.8,.75,.7,.6,.5,.4,.3]){
 for(const cols of (scale===1?columns:[3,2,4])){
 doc=copy(original)
 setAdjust(shiftType((scale-1)*Math.min(doc.style.body,doc.style.formula)))
 const extra=doc.pages.splice(target)
 const firstPage=doc.pages.find(p=>!p.locked)
 check(firstPage,'Unlock a target page before cramming.')
 firstPage.boxes.push(...extra.flatMap(p=>p.boxes))
 delete doc.targetPages
 doc.mode='Balanced'
 doc.layout={...layoutOf(),columns:cols,columnGap:0,behavior:'Flexible',span:true,inside:0,balance:'Sequential',order:'Auto',density:'Maximum'}
 const list=boxes().filter(b=>!locked(b)&&!fixedGeometry(b)&&!b.elements.some(e=>e.locked||fixedGeometry(e)))
 for(const p of doc.pages)if(!p.locked){delete p.layout;p.style.gap=0}
 for(const b of list){
 delete b.layout;delete b.fitted
 const s=style(b)
 Object.assign(b.style,{spacing:0,padding:Math.min(1,s.padding)})
 for(const e of b.elements){
 delete e.fitted
 const t=style(e)
 Object.assign(e.style,{paragraph:0,line:Math.min(t.line,1.08),cell:Math.min(t.cell,1)})
 }
 }
 try{if(boxes().some(b=>b.groupId))organizeTopics(boxes(),list);else pack(list,doc.pages)}catch(e){if(e.message.includes('Cannot fit')||e.message.includes('too narrow'))continue;throw e}
 draw()
 if(boxes().flatMap(b=>b.elements).length!==count)throw Error('Content count changed.')
 const issues=validate().filter(([,m])=>!['Below minimum font','Small heading','Empty topic'].includes(m))
 if(!issues.length){
 return {scale,cols}
 }
 }
 }
 throw Error('No clean fit found. Check locked topics, wide tables or equations, and increase the target if needed. No changes applied.')
 }finally{measurements=null}
}
actions['Auto-Cram']=()=>{
 let result
 propose(()=>{result=cram()})
 if(!modal.open||!$('#delta'))return
 if(result?.scale<1)$('[data-cmd="Apply layout"]',modal).textContent='Apply smaller type and layout'
 const info=document.createElement('p')
 info.className='cramNote'
 info.textContent=result?'Auto-Cram · '+result.cols+' columns · '+typeSummary(proposal)+'. Check readability before printing. '+(result.scale<1?'Applying accepts smaller type, including any below-minimum warnings.':''):'Already within the page target.'
 $('#delta').parentElement.after(info)
}

// Plan from the original positions on every pointer frame. Only commit on release.
function pushPlan(page,anchors){
 const bounds=safe(page),active=new Set(anchors.map(b=>b.id))
 const neighbors=page.boxes.filter(b=>!active.has(b.id)&&!b.overlap)
 const immovable=obstacles(page,neighbors.filter(b=>b.locked||b.positionLock||b.manual))
 const mobile=neighbors.filter(b=>!immovable.includes(b))
 const fixed=anchors.filter(b=>!b.overlap)
 if(fixed.some(b=>outside(b,bounds)||immovable.some(t=>hit(t,b))))return null
 let budget=180
 function solve(front,placed,remaining,plan){
 if(--budget<0)return null
 const b=remaining.find(o=>front.some(a=>hit(o,a)))
 if(!b)return plan
 if(plan.size>90)return null
 const rest=remaining.filter(t=>t!==b)
 const options=[]
 for(const a of front.filter(t=>hit(t,b))){
 for(const [k,size] of [['x','w'],['y','h']]){
 for(const edge of [a[k]+a[size],a[k]-b[size]]){
 const next={...b,[k]:edge}
 if(outside(next,bounds)||placed.some(t=>hit(t,next)))continue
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
 let best,dist=Infinity
 for(const x of nearest(xs,b.x))for(const y of nearest(ys,b.y)){
 const d=Math.hypot(x-b.x,y-b.y)
 if(d>=dist)continue
 const r={...b,x,y}
 if(!outside(r,bounds)&&!occupied.some(t=>hit(t,r))){best=r;dist=d}
 }
 return best?attempt(best):null
 }
 return solve(fixed,[...fixed,...immovable],mobile,new Map())
}
function applyPush(plan){
 for(const [box,xy] of plan)Object.assign(box,xy)
}
function previewPush(state,plan){
 for(const b of state.previewed||[])node(b).style.removeProperty('transform')
 state.previewed=[]
 if(!plan)return
 for(const [b,xy] of plan){
 node(b).style.transform='translate('+(xy.x-b.x)+'px,'+(xy.y-b.y)+'px)'
 state.previewed.push(b)
 }
}
function planMove(state){
 const [b,start]=state.items[0],page=state.target
 if(!page){previewPush(state,null);return}
 const a=safe(page),dest={...state.location}
 for(const [key,size] of [['x','w'],['y','h']]){
 if(snap&&!state.alt){
 if(grid)dest[key]=Math.round(dest[key]/8)*8
 if(page===parent(b))dest[key]=alignGuide(b,key,dest[key])?.v??dest[key]
 }
 dest[key]=Math.max(a[key],Math.min(a[key]+a[size]-b[size],dest[key]))
 }
 const plan=pushPlan(page,[dest])
 if(plan)state.validMove={page,dest,plan}
 else if(page===parent(b)){
 const from=state.validMove?.page===page?state.validMove.dest:start
 let lo=0,hi=1
 for(let i=0;i<10;i++){
 const mid=(lo+hi)/2,trial={...dest,x:from.x+(dest.x-from.x)*mid,y:from.y+(dest.y-from.y)*mid}
 const partial=pushPlan(page,[trial])
 if(partial){lo=mid;state.validMove={page,dest:trial,plan:partial}}else hi=mid
 }
 }
 const best=state.validMove?.page===page?state.validMove:null
 previewPush(state,best?.plan)
 if(!plan)state.ghost.classList.add('beyond')
 if(best){
 const rect=node(page).getBoundingClientRect()
 state.ghost.style.left=rect.left+best.dest.x*zoom+'px'
 state.ghost.style.top=rect.top+best.dest.y*zoom+'px'
 }
}
function resizeWithPush(state,dx,dy){
 const [b,start]=state.items[0],page=parent(b)
 const trySize=f=>{
 constrainTopic(b,start,start.w+dx*f,start.h+dy*f)
 const plan=pushPlan(page,[b])
 if(!plan)return false
 state.validSize={box:copy(b),plan};return true
 }
 if(!trySize(1)){
 let lo=0,hi=1
 for(let i=0;i<8;i++){
 const mid=(lo+hi)/2
 if(trySize(mid))lo=mid;else hi=mid
 }
 }
 Object.assign(b,state.validSize?.box||copy(start))
 node(b).outerHTML=boxMarkup(b);node(b).classList.add('sel')
 previewPush(state,state.validSize?.plan)
}
