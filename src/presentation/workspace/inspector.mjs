// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createInspector({appPort,dialogsPort,interactionsPort,layoutPort,modelPort,renderPort,settingsPort,surfacesPort}){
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
function shapeImage(o,w,h,mode,project=modelPort.currentProject()){
 if(!o.originalSize){const n=naturalSize(o);o.originalSize=[n.w,n.h]}
 o.w=w;o.data.ratio=w/h;o.imageMode=mode;o.data.crop=mode==='Crop'
 o.h=layoutPort.measure(o,modelPort.style(o,project),project).h
}
function dragImage(o,start,dx,dy){
 const project=appPort.drag.draft,dir=appPort.drag.edge,a=layoutPort.area(o,project),west=dir.includes('w'),north=dir.includes('n')
 const startH=start.w/start.data.ratio,extra=Math.max(0,start.h-startH)
 const maxW=west?start.x+start.w:a.w-start.x,maxH=Math.max(1,(north?start.y+start.h:a.h-start.y)-extra)
 let w=Math.min(maxW,Math.max(1,start.w+(west?-dx:dir.includes('e')?dx:0)))
 let h=Math.min(maxH,Math.max(1,startH+(north?-dy:dir.includes('s')?dy:0)))
 const ratio=appPort.drag.ratio
 if(dir.length===2){
 w=Math.min(maxW,maxH*ratio,Math.abs(dx)>=Math.abs(dy)?w:h*ratio);h=w/ratio
 }else if(start.aspectLocked){
 w=Math.min(maxW,maxH*ratio,dir==='w'||dir==='e'?w:h*ratio);h=w/ratio
 }
 h=Math.max(w/30,Math.min(w/.1,h))
 shapeImage(o,w,h,dir.length===2||start.aspectLocked?'Contain':'Stretch',project)
 if(west)o.x=start.x+start.w-o.w
 if(north)o.y=Math.max(0,start.y+start.h-o.h)
 const n=renderPort.node(o);n.style.cssText=renderPort.pos(o);modelPort.$('.content',n).outerHTML=renderPort.content(o,modelPort.style(o,project),project)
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
function bindInspector(o){
 if(!o)return
 const root=modelPort.$('#formatPanel'),bar=modelPort.$('#pendingBar'),apply=modelPort.$('[data-cmd="Apply selection"]',bar),reset=modelPort.$('[data-cmd="Reset selection"]',bar)
 apply.disabled=reset.disabled=true
 settingsPort.bindColumns(root)
 const fields=modelPort.all('[data-key]',root),get=k=>fields.find(n=>n.dataset.key===k)
 const initial=new Map(fields.map(n=>[n,appPort.val(n)]))
 const pending=new Map(),original=isImage(o)?naturalSize(o):null
 if(modelPort.$('#originalRatio'))modelPort.$('#originalRatio').textContent='Original ratio '+original.ratio.toFixed(3)+' : 1'
 function run(project){
 const {find,locked,style,parent}=modelPort.projectQueries(project)
 const objects=modelPort.selection.map(find).filter(t=>!locked(t))
 modelPort.check(objects.length,'Selection is locked.')
 for(const t of objects){
 for(const [k,v] of pending){
 if(k==='clear'){t.style={};delete t.layout}
 if(k.startsWith('style.')){
 const key=k.slice(6)
 modelPort.check(typeof v!=='string'||/^[#\w ,.-]+$/.test(v),'Invalid style')
 if(typeof v==='number')modelPort.check(v>=0&&(!['scale','line','body','heading','formula'].includes(key)||v>0),'Check size and spacing.')
 t.style[key]=v
 }
 if(['manual','positionLock','sizeLock','vertical','role','x','y','w','h','resize','overlap','aspectLocked'].includes(k))t[k]=v
 if(k==='inside')t.layout={...t.layout,inside:Number(v)||0}
 if(k==='pageLayout')t.layout={...t.layout,...v}
 if(k.startsWith('frame.'))t.frame[k.slice(6)]=v
 }
 if(isImage(t)&&pending.has('image')){
 const [w,h,mode]=pending.get('image')
 modelPort.check(w>0&&h>0&&w/h>=.1&&w/h<=30,'Check image size and ratio.')
 shapeImage(t,w,h,mode,project)
 }else if(t.data&&!t.sizeLock&&!pending.has('h')&&[...pending.keys()].some(k=>k.startsWith('style.')||k.startsWith('frame.')||k==='clear'||k==='w'))t.h=layoutPort.measure(t,style(t),project).h
 if(!t.boxes&&['w','h','x','y'].some(k=>pending.has(k)))appPort.resize(t,findBefore(t),project)
 if(t.elements&&pending.has('inside'))layoutPort.fit(t,undefined,false,undefined,undefined,project)
 if(t.elements&&pending.has('style.spacing')&&!pending.has('inside'))layoutPort.fit(t,undefined,false,undefined,undefined,project)
 if(t.boxes&&pending.has('pageLayout'))layoutPort.pack(t.boxes,[t],true,false,true,project)
 }
 if(objects[0]?.elements&&['w','h','x','y'].some(k=>pending.has(k))){
 const plan=interactionsPort.pushPlan(parent(objects[0]),objects,project)
 modelPort.check(plan,'No room at this position or size. Check locked boxes and margins.')
 interactionsPort.applyPush(plan)
 }
 }
 let baseline,review
 function findBefore(t){return baseline.get(t.id)}
 function preview(){
 review??=modelPort.projectSession.begin("inspector")
 apply.disabled=true;reset.disabled=false
 try{
 modelPort.check(modelPort.projectSession.isCurrent(review.token),"The document changed. Reopen these settings.")
 const draft=modelPort.copy(review.source),{find}=modelPort.projectQueries(draft)
 baseline=new Map(modelPort.selection.map(id=>[id,modelPort.copy(find(id))]))
 run(draft);modelPort.checkProject(draft)
 if(!modelPort.projectSession.stage(review.token,draft)){review=null;renderPort.draw();appPort.audit();modelPort.$("small",bar).textContent="No changes to apply";return}
 renderPort.draw(draft)
 const issues=layoutPort.validate(draft)
 modelPort.$('small',bar).textContent='Preview · '+issues.length+' layout issues'
 apply.disabled=false
 if(isImage(o))updateImagePreview(find(o.id))
 }catch(e){modelPort.$('small',bar).textContent=e.message}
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
 appPort.actions['Restore proportions']=()=>{get('imageMode').value='Contain';imageChange('restore')}
 appPort.actions['Reset image size']=()=>{get('imageWidth').value=original.w;appPort.actions['Restore proportions']()}
 appPort.actions['Reset overrides']=()=>{pending.set('clear',true);for(const n of fields)if(n.dataset.key.startsWith('style.')){pending.delete(n.dataset.key);const v=modelPort.style(modelPort.parent(o))[n.dataset.key.slice(6)];if(n.type==='checkbox')n.checked=v;else n.value=v}preview()}
 appPort.actions['Reset selection']=()=>{if(review)modelPort.projectSession.cancel(review.token);if(modelPort.$('#imageEdit'))dialogsPort.modal.close();appPort.refresh()}
 appPort.actions['Apply selection']=()=>{if(apply.disabled||!review)return;appPort.finish();try{modelPort.projectSession.apply(review.token);if(modelPort.$('#imageEdit'))dialogsPort.modal.close();appPort.refresh()}catch(error){modelPort.$('small',bar).textContent=error.message}}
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
 if(!pending.size){if(review)modelPort.projectSession.cancel(review.token);review=null;renderPort.draw();appPort.audit();apply.disabled=reset.disabled=true;modelPort.$('small',bar).textContent='';return}
 preview();return
 }
 if(o.boxes&&['columns','customColumns','behavior','order','span','columnGap','inside'].includes(k)){
 try{pending.set('pageLayout',settingsPort.readColumns(Object.fromEntries(fields.map(f=>[f.dataset.key,appPort.val(f)]))))}
 catch(err){modelPort.$('small',bar).textContent=err.message;apply.disabled=true;reset.disabled=false;return}
 }else pending.set(frame?'frame.'+k:k,appPort.val(n))
 preview()
 }
 }
}
 return Object.freeze({
  bindInspector,
  dragImage,
  expandImage,
  fieldNames,
  imageHandles,
  isImage,
  localLayout,
  localStyles,
  naturalSize
 })
}
