// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createTypography({appPort,controlsPort,dialogsPort,layoutPort,modelPort,renderPort,writingPort}){
const tenth=n=>Math.round(n*10)/10
const signed=n=>(n>=0?'+':'')+n.toFixed(1)
function typeSummary(d=modelPort.currentProject()){
 const a=layoutPort.adjustment(d)
 return 'Text '+signed(a.text)+' pt · Math '+signed(a.formula)+' pt'
}
function shiftType(delta,text=true,formula=true){
 const a=layoutPort.adjustment()
 return {text:tenth(a.text+(text?delta:0)),formula:tenth(a.formula+(formula?delta:0))}
}
function setAdjust(a,includeLocked=false,project=modelPort.currentProject()){
 const {boxes,parent}=modelPort.projectQueries(project)
 for(const b of boxes())for(const o of [b,...b.elements]){
 if(!includeLocked&&(b.locked||parent(b).locked||o.locked))o.frozenType??={...layoutPort.adjustment(project)}
 else delete o.frozenType
 }
 project.adjustments={...a}
}
// The stored project style is always the baseline. Apply point offsets once at render time.
function smallestType(e,project=modelPort.currentProject()){
 return Math.min(Infinity,...layoutPort.layoutTypeChannels({o:e,s:modelPort.style(e,project),kind:'element'},project).map(ch=>ch.points))
}
function remeasureAll(project=modelPort.currentProject()){
 const {boxes,locked}=modelPort.projectQueries(project)
 for(const b of boxes())if(!locked(b)){
 for(const e of b.elements)if(!e.locked)writingPort.remeasure(e,project)
 const r=layoutPort.room(b,project)
 b.h=Math.max(b.h,r.extra+Math.max(0,...b.elements.map(e=>e.y+e.h)))
 }
}
appPort.actions['Text and formula sizes']=()=>{
 const current=layoutPort.adjustment(),keys=['text','formula'],review=modelPort.projectSession.begin('type-adjustment')
 dialogsPort.show('Text and formula sizes','<p>Adjustments in points from the saved baseline. Headings follow text. Inline equations follow formulas.</p><div id=typeRows></div>'+
 appPort.field('Link adjustments',false,'linked')+appPort.field('Include locked content',false,'includeLocked')+
 '<div id=typePreview></div><p>Arrows change by 0.5 pt. Shift changes by 1 pt and Ctrl by 0.1 pt.</p><p id=sizeMessage role=status></p><div class=row>'+appPort.btn('Apply','Apply sizes','primary')+appPort.btn('Cancel','Close')+'<button id=zeroAll>Reset all</button></div>')
 const inputs={},root=modelPort.$('#typeRows'),include=modelPort.$('[data-key=includeLocked]',dialogsPort.modal),linked=modelPort.$('[data-key=linked]',dialogsPort.modal)
 const read=()=>Object.fromEntries(keys.map(k=>[k,tenth(+inputs[k].value)]))
 let prev={...current},pendingTimer
 function update(key){
 const valid=keys.every(k=>inputs[k].value!==''&&inputs[k].checkValidity())
 modelPort.$('[data-cmd="Apply sizes"]',dialogsPort.modal).disabled=!valid
 if(!valid)return
 const a=read()
 if(key&&linked.checked){
 const other=key==='text'?'formula':'text'
 a[other]=tenth(prev[other]+a[key]-prev[key])
 inputs[other].value=a[other].toFixed(1)
 }
 prev=a
 modelPort.$('#typePreview').innerHTML='<div class=stats>'+[['Body','body'],['Formulas','formula'],['Heading','heading']].map(([label,k])=>'<div>'+label+'<strong>'+modelPort.currentProject().style[k]+' → '+tenth(modelPort.currentProject().style[k]+a[k==='formula'?'formula':'text'])+' pt</strong></div>').join('')+'</div>'
 clearTimeout(pendingTimer)
 pendingTimer=setTimeout(()=>{
 if(!root.isConnected||!dialogsPort.modal.open)return
 if(!modelPort.projectSession.isCurrent(review.token)){renderPort.draw();modelPort.$("#sizeMessage").textContent="Document changed. Reopen sizes.";return}
 const draft=modelPort.copy(review.source)
 try{
 setAdjust(a,include.checked,draft);remeasureAll(draft);renderPort.draw(draft)
 modelPort.$('#sizeMessage').textContent='Preview · '+layoutPort.validate(draft).length+' layout warnings'
 }catch(error){renderPort.draw();modelPort.$("#sizeMessage").textContent=error.message}
 },170)
 }
 for(const key of keys){
 const label=key==='text'?'Text':'Formulas',row=document.createElement('div')
 row.className='row adjustRow';row.innerHTML='<strong>'+label+'</strong>'
 root.append(row)
 const n=document.createElement('input');inputs[key]=n
 n.type='number';n.step='.1';n.value=current[key].toFixed(1);n.setAttribute('aria-label',label+' adjustment')
 function step(dir,e){n.value=tenth(+n.value+dir*(e.ctrlKey?.1:e.shiftKey?1:.5)).toFixed(1);update(key)}
 controlsPort.control(row,'−',e=>step(-1,e),'Decrease '+label)
 row.append(n)
 controlsPort.control(row,'+',e=>step(1,e),'Increase '+label)
 controlsPort.control(row,'Reset',()=>{n.value='0.0';update()},'Reset '+label)
 n.oninput=()=>update(key)
 n.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();step(e.key==='ArrowUp'?1:-1,e)}}
 }
 include.oninput=()=>update()
 modelPort.$('#zeroAll').onclick=()=>{for(const n of Object.values(inputs))n.value='0.0';update()}
 dialogsPort.modal.addEventListener('close',function cancelReview(){if(dialogsPort.modal.open&&root.isConnected)return;clearTimeout(pendingTimer);modelPort.projectSession.cancel(review.token);dialogsPort.modal.removeEventListener('close',cancelReview);renderPort.draw();appPort.audit()})
 appPort.actions['Apply sizes']=()=>{
 const a=read()
 if(modelPort.currentProject().style.body+a.text<=0||modelPort.currentProject().style.formula+a.formula<=0||modelPort.currentProject().style.heading+a.text<=0)return alert('Each effective size must be positive.')
 if((modelPort.currentProject().style.body+a.text<modelPort.currentProject().style.minimum||modelPort.currentProject().style.formula+a.formula<modelPort.currentProject().style.minimum)&&!confirm('This goes below the minimum type size. Apply anyway?'))return
 clearTimeout(pendingTimer)
 try{const draft=modelPort.copy(review.source);setAdjust(a,include.checked,draft);remeasureAll(draft);modelPort.projectSession.commit(review.token,draft);dialogsPort.modal.close();appPort.refresh()}catch(error){modelPort.$("#sizeMessage").textContent=error.message}
 }
 update()
}
document.addEventListener('keydown',e=>{
 const n=e.target
 if(!['ArrowUp','ArrowDown'].includes(e.key)||!['style.body','style.formula','style.heading','style.minimum'].includes(n.dataset?.key))return
 e.preventDefault()
 n.value=Math.max(.1,tenth(+n.value+(e.key==='ArrowUp'?1:-1)*(e.ctrlKey?.1:e.shiftKey?1:.5)))
 n.dispatchEvent(new Event('input',{bubbles:true}))
})
 return Object.freeze({
  remeasureAll,
  setAdjust,
  smallestType,
  tenth,
  typeSummary
 })
}
