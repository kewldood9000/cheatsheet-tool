import {imageDimensions} from '../../domain/document/formatting.mjs'
// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createInspector({appPort,dialogsPort,layoutPort,modelPort,renderPort,settingsPort,surfacesPort,formatCommands}){
const isImage=o=>['image','diagram'].includes(o?.data?.type)
function imageHandles(){
 return ['se','e','ne','n','nw','w','sw','s'].map(dir=>{
 const pos=(a,b)=>dir.includes(a)?0:dir.includes(b)?100:50
 return '<span class="handle imageGrip" data-edge="'+dir+'" style="left:'+pos('w','e')+'%;top:'+pos('n','s')+'%;cursor:'+dir+'-resize"></span>'
 }).join('')
}
function naturalSize(o){
 const img=renderPort.node(o)?.querySelector('img')
 const w=o.originalSize?.[0]||img?.naturalWidth||o.w
 const h=o.originalSize?.[1]||img?.naturalHeight||w/o.data.ratio
 return {w,h,ratio:w/h}
}
function expandImage(o){
 const panel=modelPort.$('#imagePanel'),mark=document.createComment('image')
 panel.before(mark)
 dialogsPort.show('Edit image','<div id=imageEdit></div>')
 const bar=modelPort.$('#pendingBar'),row=modelPort.$('.row',bar)
 modelPort.$('#imageEdit').append(panel)
 modelPort.$('.ui-dialog-foot',dialogsPort.modal).append(bar)
 modelPort.$('[data-cmd="Reset selection"]',row).hidden=true
 row.insertAdjacentHTML('afterbegin',appPort.btn('Cancel','Close'))
 dialogsPort.modal.addEventListener('close',()=>{mark.replaceWith(panel);appPort.refresh()},{once:true})
 updateImagePreview(o)
 surfacesPort.focusSurface(dialogsPort.modal)
}
function updateImagePreview(o){
 const host=modelPort.$('#imageEdit')
 if(!host)return
 host.querySelector('img')?.remove()
 const img=renderPort.node(o).querySelector('img')?.cloneNode()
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
 const s=modelPort.style(o)
 return Object.keys(s).filter(k=>!o.data?!['minimum','gap'].includes(k)||k==='gap'&&o.boxes:keys.includes(k)).map(k=>appPort.field((fieldNames[k]||k)+(Object.hasOwn(o.style,k)?' •':''),s[k],'style.'+k,appPort.styleOpts[k])).join('')
}
function localLayout(o){
 if(!o)return ''
 const l=modelPort.layoutOf(o),multi=modelPort.selection.length>1
 let inside=''
 if(o.boxes)inside=settingsPort.columnFields(l,true)
 else if(o.elements)inside=appPort.field('Internal columns',l.inside||'Auto','inside',['Auto',1,2,3])
 
 if(!multi&&!o.boxes){
 inside+=appPort.field('Manual layout',!!o.manual,'manual')+appPort.field('Lock position',!!o.positionLock,'positionLock')+appPort.field('Lock size',!!o.sizeLock,'sizeLock')
 if(o.data)inside+=appPort.field('Vertical alignment',o.vertical||'top','vertical',['top','middle','bottom'])
 if(o.data?.type==='formula')inside+=appPort.field('Formula role',o.role||'supporting','role',['main','supporting'])
 inside+='<div class=geometry>'+appPort.field('X',+o.x.toFixed(2),'x')+appPort.field('Y',+o.y.toFixed(2),'y')
 if(!isImage(o))inside+=appPort.field('Width',+o.w.toFixed(2),'w')+appPort.field('Height',+o.h.toFixed(2),'h')
 inside+='</div>'
 }
 const image=isImage(o)&&!multi?'<div id=imagePanel><h3>Image size · px</h3>'+appPort.field('Width',+o.w.toFixed(2),'imageWidth')+appPort.field('Height',+(o.w/o.data.ratio).toFixed(2),'imageHeight')+appPort.field('Lock ratio',!!o.aspectLocked,'aspectLocked')+appPort.field('Image fit',o.imageMode||(o.data.crop?'Crop':'Contain'),'imageMode',['Contain','Crop','Stretch'])+'<small id=originalRatio></small><div class=row>'+appPort.buttons('Restore proportions|Reset image size')+'</div></div>':''
 return '<fieldset '+(modelPort.locked(o)&&!multi?'disabled':'')+'>'+image+'<details open><summary>Layout</summary>'+inside+'</details></fieldset><div id=pendingBar><small role=status></small><div class=row>'+appPort.btn('Apply Changes','Apply selection','primary')+appPort.btn('Reset','Reset selection')+'</div></div>'
}
let activeReview=null
function bindInspector(o){
 if(activeReview){formatCommands.cancel(activeReview);activeReview=null}
 if(!o)return
 const root=modelPort.$('#formatPanel'),bar=modelPort.$('#pendingBar'),apply=modelPort.$('[data-cmd="Apply selection"]',bar),reset=modelPort.$('[data-cmd="Reset selection"]',bar)
 apply.disabled=reset.disabled=true
 settingsPort.bindColumns(root)
 const fields=modelPort.all('[data-key]',root),get=k=>fields.find(n=>n.dataset.key===k)
 const initial=new Map(fields.map(n=>[n,appPort.val(n)]))
 const pending=new Map(),original=isImage(o)?naturalSize(o):null
 if(modelPort.$('#originalRatio'))modelPort.$('#originalRatio').textContent='Original ratio '+original.ratio.toFixed(3)+' : 1'
 function preview(){
 activeReview??=formatCommands.beginInspector(modelPort.selection,original)
 apply.disabled=true;reset.disabled=false
 try{
 const draft=formatCommands.previewInspector(activeReview,pending)
 if(!draft){activeReview=null;renderPort.draw();appPort.audit();modelPort.$("small",bar).textContent="No changes to apply";return}
 renderPort.draw(draft)
 const issues=layoutPort.validate(draft)
 modelPort.$('small',bar).textContent='Preview · '+issues.length+' layout issues'
 apply.disabled=false
 if(isImage(o))updateImagePreview(modelPort.projectQueries(draft).find(o.id))
 }catch(e){modelPort.reportFailure(e,'inspector.review');modelPort.$('small',bar).textContent=e.message}
 }
 function imageChange(key){
 const {width:w,height:h,mode}=imageDimensions(+get('imageWidth').value,+get('imageHeight').value,get('imageMode').value,key,get('aspectLocked').checked,original)
 if(get('aspectLocked').checked||key==='restore'){get('imageWidth').value=w;get('imageHeight').value=h}
 get('imageMode').value=mode
 pending.set('image',[w,h,get('imageMode').value]);preview()
 }
 appPort.actions['Restore proportions']=()=>{get('imageMode').value='Contain';imageChange('restore')}
 appPort.actions['Reset image size']=()=>{get('imageWidth').value=original.w;appPort.actions['Restore proportions']()}
 appPort.actions['Reset overrides']=()=>{pending.set('clear',true);for(const n of fields)if(n.dataset.key.startsWith('style.')){pending.delete(n.dataset.key);const v=modelPort.style(modelPort.parent(o))[n.dataset.key.slice(6)];if(n.type==='checkbox')n.checked=v;else n.value=v}preview()}
 appPort.actions['Reset selection']=()=>{if(activeReview)formatCommands.cancel(activeReview);if(modelPort.$('#imageEdit'))dialogsPort.modal.close();appPort.refresh()}
 appPort.actions['Apply selection']=()=>{if(apply.disabled||!activeReview)return;appPort.finish();try{modelPort.reportPersistence(formatCommands.applyInspector(activeReview));activeReview=null;if(modelPort.$('#imageEdit'))dialogsPort.modal.close();appPort.refresh()}catch(error){modelPort.reportFailure(error,'inspector.review');modelPort.$('small',bar).textContent=error.message}}
 for(const n of fields){
 if(o.positionLock&&['x','y'].includes(n.dataset.key)||o.sizeLock&&['w','h','imageWidth','imageHeight'].includes(n.dataset.key))n.disabled=true
 const k=n.dataset.key,frame=n.closest('#frame')
 if(!frame&&!k.startsWith('style.')&&!['manual','positionLock','sizeLock','vertical','role','columns','customColumns','behavior','order','span','columnGap','inside','x','y','w','h','resize','overlap','imageMode','imageWidth','imageHeight','aspectLocked'].includes(k))continue
 n.oninput=e=>{
 e.stopPropagation()
 if(n.type==='number'&&!n.value){apply.disabled=true;reset.disabled=false;return}
 if(k==='aspectLocked')pending.set(k,n.checked)
 if(k.startsWith('image')||k==='aspectLocked')return imageChange(k)
 if(!frame&&!o.boxes&&modelPort.selection.length===1&&appPort.val(n)===initial.get(n)&&!pending.has('clear')){
 pending.delete(k)
 if(!pending.size){if(activeReview)formatCommands.cancel(activeReview);activeReview=null;renderPort.draw();appPort.audit();apply.disabled=reset.disabled=true;modelPort.$('small',bar).textContent='';return}
 preview();return
 }
 if(o.boxes&&['columns','customColumns','behavior','order','span','columnGap','inside'].includes(k)){
 try{pending.set('pageLayout',settingsPort.readColumns(Object.fromEntries(fields.map(f=>[f.dataset.key,appPort.val(f)]))))}
 catch(err){modelPort.reportFailure(err,'inspector.review');modelPort.$('small',bar).textContent=err.message;apply.disabled=true;reset.disabled=false;return}
 }else pending.set(frame?'frame.'+k:k,appPort.val(n))
 preview()
 }
 }
}
 return Object.freeze({
  bindInspector,
  expandImage,
  fieldNames,
  imageHandles,
  isImage,
  localLayout,
  localStyles,
  naturalSize
 })
}
