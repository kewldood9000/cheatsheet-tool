// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createInteractions({appPort,layoutPort,modelPort,renderPort,gestures}){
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
 const px=cells.map(n=>n.getBoundingClientRect().width)
 appPort.choose(o)
 modelPort.$('article').setPointerCapture(e.pointerId)
 const state=gestures.begin([o.id],{column:true,handle:true})
 if(!state)return false
 const [target]=state.items[0]
 appPort.drag=Object.assign(state,{x:e.clientX,y:e.clientY})
 state.update=x=>{
 const widths=gestures.column(state,px,index,x-state.x,modelPort.zoom)
 modelPort.$('.content',renderPort.node(target)).outerHTML=renderPort.content(target,modelPort.style(target,state.draft),state.draft)
 modelPort.all('#matrixEditor input[placeholder="Auto"]').forEach((n,i)=>{if(i<widths.length)n.value=+widths[i].toFixed(2)})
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
 const {plan,best}=gestures.moveTopic(state,dest?.id,pos,{snap:modelPort.snap,grid:modelPort.grid,zoom:modelPort.zoom,ids:modelPort.selection,alt:state.alt})
 const beyond=!state.target||layoutPort.outside(pos,limit)
 state.ghost.classList.toggle('beyond',beyond)
 const begin=r.top+limit.y*modelPort.zoom,end=begin+limit.h*modelPort.zoom,bottom=top+old.h*modelPort.zoom
 state.extension.hidden=!beyond||top>=begin&&bottom<=end
 Object.assign(state.extension.style,{left:r.left+'px',width:r.width+'px',top:(top<begin?top:end)+'px',height:Math.max(0,begin-top,bottom-end)+'px'})
 modelPort.all('#pages .dropTarget').forEach(n=>n.classList.remove('dropTarget'))
 if(state.target)renderPort.node(dest).classList.add('dropTarget')
 previewPush(state,best?.plan)
 if(state.target&&!plan)state.ghost.classList.add('beyond')
 if(best){
 const rect=renderPort.node(best.page).getBoundingClientRect()
 state.ghost.style.left=rect.left+best.dest.x*modelPort.zoom+'px'
 state.ghost.style.top=rect.top+best.dest.y*modelPort.zoom+'px'
 }
 const rate=y<a.top+45?-16:y>a.bottom-45?16:0
 if(rate&&!state.raf)state.raf=requestAnimationFrame(()=>{
 state.raf=0
 if(appPort.drag!==state)return
 if(!gestures.current(state)){cancelMove();return}
 const last=art.scrollTop,py=state.pointer[1]
 if(py<a.top+45||py>a.bottom-45)art.scrollTop+=py<a.top+45?-16:16
 if(art.scrollTop!==last)moveTopic(state,...state.pointer)
 })
}
function cancelMove(){
 if(!appPort.drag)return
 appPort.drag.ghost?.remove();appPort.drag.extension?.remove()
 gestures.cancel(appPort.drag)
 appPort.drag=null;appPort.refresh()
}
document.addEventListener('pointercancel',cancelMove)
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&appPort.drag){e.stopImmediatePropagation();cancelMove()}},true)
function previewPush(state,plan){
 for(const b of state.previewed||[])renderPort.node(b).style.removeProperty('transform')
 state.previewed=[]
 if(!plan)return
 for(const [b,xy] of plan){
 renderPort.node(b).style.transform='translate('+(xy.x-b.x)+'px,'+(xy.y-b.y)+'px)'
 state.previewed.push(b)
 }
}
function resizeWithPush(state,dx,dy){
 const plan=gestures.resizeTopic(state,dx,dy),[b]=state.items[0]
 renderPort.node(b).outerHTML=renderPort.boxMarkup(b,state.draft);renderPort.node(b).classList.add('sel')
 previewPush(state,plan)
}
 return Object.freeze({
  cancelMove,
  columnDrag,
  moveTopic,
  previewPush,
  resizeWithPush,
  startTopicMove
 })
}
