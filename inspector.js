'use strict'
const isImage=o=>['image','diagram'].includes(o?.data?.type)
function imageHandles(){
 return ['se','e','ne','n','nw','w','sw','s'].map(dir=>{
 const pos=(a,b)=>dir.includes(a)?0:dir.includes(b)?100:50
 return '<span class="handle imageGrip" data-edge="'+dir+'" style="left:'+pos('w','e')+'%;top:'+pos('n','s')+'%;cursor:'+dir+'-resize"></span>'
 }).join('')
}
function naturalSize(o){
 const img=node(o)?.querySelector('img')
 const w=o.originalSize?.[0]||img?.naturalWidth||o.w
 const h=o.originalSize?.[1]||img?.naturalHeight||w/o.data.ratio
 return {w,h,ratio:w/h}
}
function shapeImage(o,w,h,mode){
 if(!o.originalSize){const n=naturalSize(o);o.originalSize=[n.w,n.h]}
 o.w=w;o.data.ratio=w/h;o.imageMode=mode;o.data.crop=mode==='Crop'
 o.h=measure(o,style(o)).h
}
function dragImage(o,start,dx,dy){
 const dir=drag.edge,a=area(o),west=dir.includes('w'),north=dir.includes('n')
 const startH=start.w/start.data.ratio,extra=Math.max(0,start.h-startH)
 const maxW=west?start.x+start.w:a.w-start.x,maxH=Math.max(1,(north?start.y+start.h:a.h-start.y)-extra)
 let w=Math.min(maxW,Math.max(1,start.w+(west?-dx:dir.includes('e')?dx:0)))
 let h=Math.min(maxH,Math.max(1,startH+(north?-dy:dir.includes('s')?dy:0)))
 const ratio=drag.ratio
 if(dir.length===2){
 w=Math.min(maxW,maxH*ratio,Math.abs(dx)>=Math.abs(dy)?w:h*ratio);h=w/ratio
 }else if(start.aspectLocked){
 w=Math.min(maxW,maxH*ratio,dir==='w'||dir==='e'?w:h*ratio);h=w/ratio
 }
 h=Math.max(w/30,Math.min(w/.1,h))
 shapeImage(o,w,h,dir.length===2||start.aspectLocked?'Contain':'Stretch')
 if(west)o.x=start.x+start.w-o.w
 if(north)o.y=Math.max(0,start.y+start.h-o.h)
 const n=node(o);n.style.cssText=pos(o);$('.content',n).outerHTML=content(o,style(o))
}
function expandImage(o){
 const panel=$('#imagePanel'),mark=document.createComment('image')
 panel.before(mark)
 show('Edit image','<div id=imageEdit></div>')
 const bar=$('#pendingBar'),row=$('.row',bar)
 $('#imageEdit').append(panel)
 $('.ui-dialog-foot',modal).append(bar)
 $('[data-cmd="Reset selection"]',row).hidden=true
 row.insertAdjacentHTML('afterbegin',btn('Cancel','Close'))
 modal.addEventListener('close',()=>{mark.replaceWith(panel);refresh()},{once:true})
 updateImagePreview(o)
 focusSurface(modal)
}
function updateImagePreview(o){
 const host=$('#imageEdit')
 if(!host)return
 host.querySelector('img')?.remove()
 const img=node(o).querySelector('img')?.cloneNode()
 if(img){img.style.width=Math.min(o.w,650)+'px';host.prepend(img)}
}
const fieldNames={font:'Font',padding:'Padding (px)',border:'Border (px)',background:'Background',scale:'Scale',body:'Body (pt)',heading:'Heading (pt)',formula:'Formula (pt)',minimum:'Minimum (pt)',line:'Line height',paragraph:'Paragraph gap',spacing:'Element gap',gap:'Topic gap',borderStyle:'Border style',edge:'Border color',header:'Header color',ink:'Text color',cell:'Cell padding',names:'Formula names',graphColor:'Graph color',align:'Alignment'}
function localStyles(o){
 const keys=['font','line','ink','scale','align']
 if(o.data){
 keys.push(o.data.type==='formula'?'formula':o.data.type==='subheading'?'heading':'body')
 if(o.data.type==='formula')keys.push('names','body')
 if(o.data.type==='table')keys.push('cell')
 if(o.data.type==='graph')keys.push('graphColor')
 if(o.data.type==='procedure')keys.push('paragraph')
 }
 const s=style(o)
 return Object.keys(s).filter(k=>!o.data?!['minimum','gap'].includes(k)||k==='gap'&&o.boxes:keys.includes(k)).map(k=>field((fieldNames[k]||k)+(Object.hasOwn(o.style,k)?' •':''),s[k],'style.'+k,styleOpts[k])).join('')
}
function localLayout(o){
 if(!o)return ''
 const l=layoutOf(o),multi=selection.length>1
 let inside=''
 if(o.boxes)inside=columnFields(l,true)
 else if(o.elements)inside=field('Internal columns',l.inside||'Auto','inside',['Auto',1,2,3])
 
 if(!multi&&!o.boxes){
 inside+=field('Manual layout',!!o.manual,'manual')+field('Lock position',!!o.positionLock,'positionLock')+field('Lock size',!!o.sizeLock,'sizeLock')
 if(o.data)inside+=field('Vertical alignment',o.vertical||'top','vertical',['top','middle','bottom'])
 if(o.data?.type==='formula')inside+=field('Formula role',o.role||'supporting','role',['main','supporting'])
 inside+='<div class=geometry>'+field('X',+o.x.toFixed(2),'x')+field('Y',+o.y.toFixed(2),'y')
 if(!isImage(o))inside+=field('Width',+o.w.toFixed(2),'w')+field('Height',+o.h.toFixed(2),'h')
 inside+='</div>'
 }
 const image=isImage(o)&&!multi?'<div id=imagePanel><h3>Image size · px</h3>'+field('Width',+o.w.toFixed(2),'imageWidth')+field('Height',+(o.w/o.data.ratio).toFixed(2),'imageHeight')+field('Lock ratio',!!o.aspectLocked,'aspectLocked')+field('Image fit',o.imageMode||(o.data.crop?'Crop':'Contain'),'imageMode',['Contain','Crop','Stretch'])+'<small id=originalRatio></small><div class=row>'+buttons('Restore proportions|Reset image size')+'</div></div>':''
 return '<fieldset '+(locked(o)&&!multi?'disabled':'')+'>'+image+'<details open><summary>Layout</summary>'+inside+'</details></fieldset><div id=pendingBar><small role=status></small><div class=row>'+btn('Apply Changes','Apply selection','primary')+btn('Reset','Reset selection')+'</div></div>'
}
function bindInspector(o){
 if(!o)return
 const root=$('#formatPanel'),bar=$('#pendingBar'),apply=$('[data-cmd="Apply selection"]',bar),reset=$('[data-cmd="Reset selection"]',bar)
 apply.disabled=reset.disabled=true
 bindColumns(root)
 const fields=all('[data-key]',root),get=k=>fields.find(n=>n.dataset.key===k)
 const initial=new Map(fields.map(n=>[n,val(n)]))
 const pending=new Map(),original=isImage(o)?naturalSize(o):null
 if($('#originalRatio'))$('#originalRatio').textContent='Original ratio '+original.ratio.toFixed(3)+' : 1'
 function run(){
 const objects=selection.map(find).filter(t=>!locked(t))
 check(objects.length,'Selection is locked.')
 for(const t of objects){
 for(const [k,v] of pending){
 if(k==='clear'){t.style={};delete t.layout}
 if(k.startsWith('style.')){
 const key=k.slice(6)
 check(typeof v!=='string'||/^[#\w ,.-]+$/.test(v),'Invalid style')
 if(typeof v==='number')check(v>=0&&(!['scale','line','body','heading','formula'].includes(key)||v>0),'Check size and spacing.')
 t.style[key]=v
 }
 if(['manual','positionLock','sizeLock','vertical','role','x','y','w','h','resize','overlap','aspectLocked'].includes(k))t[k]=v
 if(k==='inside')t.layout={...t.layout,inside:Number(v)||0}
 if(k==='pageLayout')t.layout={...t.layout,...v}
 if(k.startsWith('frame.'))t.frame[k.slice(6)]=v
 }
 if(isImage(t)&&pending.has('image')){
 const [w,h,mode]=pending.get('image')
 check(w>0&&h>0&&w/h>=.1&&w/h<=30,'Check image size and ratio.')
 shapeImage(t,w,h,mode)
 }else if(t.data&&!t.sizeLock&&!pending.has('h')&&[...pending.keys()].some(k=>k.startsWith('style.')||k.startsWith('frame.')||k==='clear'||k==='w'))t.h=measure(t,style(t)).h
 if(!t.boxes&&['w','h','x','y'].some(k=>pending.has(k)))resize(t,findBefore(t))
 if(t.elements&&pending.has('inside'))fit(t)
 if(t.elements&&pending.has('style.spacing')&&!pending.has('inside'))fit(t)
 if(t.boxes&&pending.has('pageLayout'))pack(t.boxes,[t],true,false,true)
 }
 if(objects[0]?.elements&&['w','h','x','y'].some(k=>pending.has(k))){
 const plan=pushPlan(parent(objects[0]),objects)
 check(plan,'No room at this position or size. Check locked boxes and margins.')
 applyPush(plan)
 }
 }
 let baseline
 function findBefore(t){return baseline.get(t.id)}
 function preview(){
 const saved=doc
 apply.disabled=true;reset.disabled=false
 try{
 baseline=new Map(selection.map(id=>[id,copy(find(id))]))
 doc=copy(saved);run();checkProject(doc);draw()
 const issues=validate()
 $('small',bar).textContent='Preview · '+issues.length+' layout issues'
 apply.disabled=false
 if(isImage(o))updateImagePreview(find(o.id))
 }catch(e){$('small',bar).textContent=e.message}
 finally{doc=saved}
 }
 function imageChange(key){
 let w=+get('imageWidth').value,h=+get('imageHeight').value
 if(get('aspectLocked').checked||key==='restore'){
 if(key==='imageHeight')w=h*original.ratio
 else h=w/original.ratio
 get('imageWidth').value=w;get('imageHeight').value=h
 }else if(['imageWidth','imageHeight'].includes(key))get('imageMode').value='Stretch'
 pending.set('image',[w,h,get('imageMode').value]);preview()
 }
 actions['Restore proportions']=()=>{get('imageMode').value='Contain';imageChange('restore')}
 actions['Reset image size']=()=>{get('imageWidth').value=original.w;actions['Restore proportions']()}
 actions['Reset overrides']=()=>{pending.set('clear',true);for(const n of fields)if(n.dataset.key.startsWith('style.')){pending.delete(n.dataset.key);const v=style(parent(o))[n.dataset.key.slice(6)];if(n.type==='checkbox')n.checked=v;else n.value=v}preview()}
 actions['Reset selection']=()=>{if($('#imageEdit'))modal.close();refresh()}
 actions['Apply selection']=()=>{if(apply.disabled)return;finish();if($('#imageEdit'))modal.close();change(run)}
 for(const n of fields){
 if(o.positionLock&&['x','y'].includes(n.dataset.key)||o.sizeLock&&['w','h','imageWidth','imageHeight'].includes(n.dataset.key))n.disabled=true
 const k=n.dataset.key,frame=n.closest('#frame')
 if(!frame&&!k.startsWith('style.')&&!['manual','positionLock','sizeLock','vertical','role','columns','customColumns','behavior','order','span','columnGap','inside','x','y','w','h','resize','overlap','imageMode','imageWidth','imageHeight','aspectLocked'].includes(k))continue
 n.oninput=e=>{
 e.stopPropagation()
 if(n.type==='number'&&!n.value){apply.disabled=true;reset.disabled=false;return}
 if(k==='aspectLocked')pending.set(k,n.checked)
 if(k.startsWith('image')||k==='aspectLocked')return imageChange(k)
 if(!frame&&!o.boxes&&selection.length===1&&val(n)===initial.get(n)&&!pending.has('clear')){
 pending.delete(k)
 if(!pending.size){draw();audit();apply.disabled=reset.disabled=true;$('small',bar).textContent='';return}
 preview();return
 }
 if(o.boxes&&['columns','customColumns','behavior','order','span','columnGap','inside'].includes(k)){
 try{pending.set('pageLayout',readColumns(Object.fromEntries(fields.map(f=>[f.dataset.key,val(f)]))))}
 catch(err){$('small',bar).textContent=err.message;apply.disabled=true;reset.disabled=false;return}
 }else pending.set(frame?'frame.'+k:k,val(n))
 preview()
 }
 }
}
actions['Fit page']=()=>propose(()=>currentPage().boxes.forEach(b=>fit(b,'fit')))
actions['Pack page']=()=>propose(()=>pack(currentPage().boxes,[currentPage()]))
actions['Fit selected']=()=>propose(()=>selection.map(find).forEach(t=>t.data?tighten(t):fit(t,'fit')))
actions['Pack selected']=()=>propose(()=>selected().data?fit(currentBox(),'pack',true):pack(selection.map(find),[currentPage()]))
