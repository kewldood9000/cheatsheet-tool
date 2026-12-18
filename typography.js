'use strict'
const tenth=n=>Math.round(n*10)/10
const signed=n=>(n>=0?'+':'')+n.toFixed(1)
const adjustment=(d=doc)=>d.adjustments||{text:0,formula:0}
function typeSummary(d=doc){
 const a=adjustment(d)
 return 'Text '+signed(a.text)+' pt · Math '+signed(a.formula)+' pt'
}
function shiftType(delta,text=true,formula=true){
 const a=adjustment()
 return {text:tenth(a.text+(text?delta:0)),formula:tenth(a.formula+(formula?delta:0))}
}
function setAdjust(a,includeLocked=false){
 for(const b of boxes())for(const o of [b,...b.elements]){
 if(!includeLocked&&(b.locked||parent(b).locked||o.locked))o.frozenType??={...adjustment()}
 else delete o.frozenType
 }
 doc.adjustments={...a}
}
// The stored project style is always the baseline. Apply point offsets once at render time.
function printed(o,s){
 const a=o.frozenType||adjustment(),scale=o.data?s.scale:1
 return {...s,body:Math.max(.1,s.body+a.text/scale),heading:Math.max(.1,s.heading+a.text/scale),formula:Math.max(.1,s.formula+a.formula/scale)}
}
function smallestType(e){
 const s=printed(e,style(e)),d=e.data
 let n=d.type==='subheading'?s.heading:d.type==='formula'?s.formula:s.body
 if(d.type==='formula'&&(d.name&&s.names||d.description||d.variables||d.conditions))n=Math.min(n,s.body)
 if(d.type!=='formula'&&Object.entries(d).some(([k,x])=>k!=='src'&&String(x).includes('$')))n=Math.min(n,s.formula)
 return d.type==='divider'?Infinity:n*s.scale
}
function remeasureAll(){
 for(const b of boxes())if(!locked(b)){
 for(const e of b.elements)if(!e.locked)remeasure(e)
 const r=room(b)
 b.h=Math.max(b.h,r.extra+Math.max(0,...b.elements.map(e=>e.y+e.h)))
 }
}
actions['Text and formula sizes']=()=>{
 const current=adjustment(),keys=['text','formula']
 show('Text and formula sizes','<p>Adjustments in points from the saved baseline. Headings follow text. Inline equations follow formulas.</p><div id=typeRows></div>'+
 field('Link adjustments',false,'linked')+field('Include locked content',false,'includeLocked')+
 '<div id=typePreview></div><p>Arrows change by 0.5 pt. Shift changes by 1 pt and Ctrl by 0.1 pt.</p><p id=sizeMessage role=status></p><div class=row>'+btn('Apply','Apply sizes','primary')+btn('Cancel','Close')+'<button id=zeroAll>Reset all</button></div>')
 const inputs={},root=$('#typeRows'),include=$('[data-key=includeLocked]',modal),linked=$('[data-key=linked]',modal)
 const read=()=>Object.fromEntries(keys.map(k=>[k,tenth(+inputs[k].value)]))
 let prev={...current},pendingTimer
 function update(key){
 const valid=keys.every(k=>inputs[k].value!==''&&inputs[k].checkValidity())
 $('[data-cmd="Apply sizes"]',modal).disabled=!valid
 if(!valid)return
 const a=read()
 if(key&&linked.checked){
 const other=key==='text'?'formula':'text'
 a[other]=tenth(prev[other]+a[key]-prev[key])
 inputs[other].value=a[other].toFixed(1)
 }
 prev=a
 $('#typePreview').innerHTML='<div class=stats>'+[['Body','body'],['Formulas','formula'],['Heading','heading']].map(([label,k])=>'<div>'+label+'<strong>'+doc.style[k]+' → '+tenth(doc.style[k]+a[k==='formula'?'formula':'text'])+' pt</strong></div>').join('')+'</div>'
 clearTimeout(pendingTimer)
 pendingTimer=setTimeout(()=>{
 if(!root.isConnected||!modal.open)return
 const before=doc
 try{
 doc=copy(before);setAdjust(a,include.checked);remeasureAll();draw()
 $('#sizeMessage').textContent='Preview · '+validate().length+' layout warnings'
 }finally{doc=before}
 },170)
 }
 for(const key of keys){
 const label=key==='text'?'Text':'Formulas',row=document.createElement('div')
 row.className='row adjustRow';row.innerHTML='<strong>'+label+'</strong>'
 root.append(row)
 const n=document.createElement('input');inputs[key]=n
 n.type='number';n.step='.1';n.value=current[key].toFixed(1);n.setAttribute('aria-label',label+' adjustment')
 function step(dir,e){n.value=tenth(+n.value+dir*(e.ctrlKey?.1:e.shiftKey?1:.5)).toFixed(1);update(key)}
 control(row,'−',e=>step(-1,e),'Decrease '+label)
 row.append(n)
 control(row,'+',e=>step(1,e),'Increase '+label)
 control(row,'Reset',()=>{n.value='0.0';update()},'Reset '+label)
 n.oninput=()=>update(key)
 n.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();step(e.key==='ArrowUp'?1:-1,e)}}
 }
 include.oninput=()=>update()
 $('#zeroAll').onclick=()=>{for(const n of Object.values(inputs))n.value='0.0';update()}
 modal.addEventListener('close',()=>{clearTimeout(pendingTimer);draw();audit()},{once:true})
 actions['Apply sizes']=()=>{
 const a=read()
 if(doc.style.body+a.text<=0||doc.style.formula+a.formula<=0||doc.style.heading+a.text<=0)return alert('Each effective size must be positive.')
 if((doc.style.body+a.text<doc.style.minimum||doc.style.formula+a.formula<doc.style.minimum)&&!confirm('This goes below the minimum type size. Apply anyway?'))return
 clearTimeout(pendingTimer);modal.close()
 change(()=>{setAdjust(a,include.checked);remeasureAll()})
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
