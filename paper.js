'use strict'
const defaults={enabled:true,corner:'Bottom right',format:'1/4',size:6,font:'Regular',color:'#222222',offset:3,start:1,skip:false,alternate:false,omit:true,reserved:false}
function folio(p){
 let v=doc.numbers,i=doc.pages.indexOf(p)
 if(!v?.enabled||v.skip&&!i||v.omit&&i>=targetCount())return null
 let n=i+v.start-Number(v.skip),total=(v.omit?targetCount():doc.pages.length)+v.start-1-Number(v.skip)
 let text=({'1':String(n),'1/4':n+'/'+total,'Page 1':'Page '+n,'Page 1 of 4':'Page '+n+' of '+total})[v.format]
 let a=safe(p),right=v.corner.includes('right')!==!!(v.alternate&&i%2),bottom=v.corner.includes('Bottom')
 let w=Math.ceil(text.length*v.size*.9)+3,h=Math.ceil(v.size*1.65),gap=v.offset
 let x=right?a.x+a.w-w-gap:a.x+gap,y=bottom?a.y+a.h-h-gap:a.y+gap
 if(v.reserved)y=bottom?a.y+a.h+gap:a.y-h-gap
 return {x,y,w,h,text,right}
}
function obstacles(p,items){
 let f=folio(p);return f&&!doc.numbers.reserved?[...items,f]:items
}
actions['Page numbers']=()=>{
 let v=doc.numbers||defaults
 show('Page numbers',field('Show page numbers',v.enabled,'enabled')+'<div class=split><div id=corners>'+['Top left','Top right','Bottom left','Bottom right'].map(k=>btn(k,'corner '+k,k===v.corner?'on':'')).join('')+'</div><div>'+field('Format',v.format,'format',['1','1/4','Page 1','Page 1 of 4'])+field('Font size (pt)',v.size,'size')+field('Style',v.font,'font',['Regular','Bold','Italic'])+'<label>Color<input type=color data-key=color value="'+esc(v.color)+'"></label>'+field('Inset (px)',v.offset,'offset')+field('Start at',v.start,'start')+field('Skip first page',v.skip,'skip')+field('Mirror even pages',v.alternate,'alternate')+field('Omit placeholders',v.omit,'omit')+field('Use reserved margin',v.reserved,'reserved')+'</div></div><p>Reserved margins may be clipped by your printer. Otherwise Auto-Pack reserves the selected corner.</p>'+btn('Apply numbering'))
 for(const b of all('#corners button')){
   b.setAttribute('aria-pressed',String(b.classList.contains('on')))
   b.onclick=()=>all('#corners button').forEach(n=>{
     n.classList.toggle('on',n===b)
     n.setAttribute('aria-pressed',String(n===b))
   })
 }
}
actions['Apply numbering']=()=>{
 let v=values();v.corner=$('#corners .on').textContent
 if(v.size<1||v.offset<0||!Number.isInteger(v.start))return alert('Check size, offset and starting number.')
 change(()=>doc.numbers=v);modal.close()
}
function decoratePages(){
 for(let p of doc.pages){
 let root=node(p),f=folio(p),v=doc.numbers
 if(f){let n=document.createElement('div');n.className='number';n.style.cssText=pos(f)
 Object.assign(n.style,{color:v.color,fontSize:v.size+'pt',fontStyle:v.font==='Italic'?'italic':'normal',fontWeight:v.font==='Bold'?'bold':'normal',textAlign:f.right?'right':'left'})
 n.textContent=f.text;root.append(n)}
 for(let a of p.ink||[])root.insertAdjacentHTML('beforeend',inkSVG(a))
 for(let name of sections(p).filter(Boolean)){
 let group=p.boxes.filter(b=>b.section===name)
 if(!group.some(b=>b.outline))continue
 let x=Math.min(...group.map(b=>b.x)),y=Math.min(...group.map(b=>b.y))
 let n=document.createElement('div');n.className='boundary';n.style.cssText=pos({x,y,w:Math.max(...group.map(b=>b.x+b.w))-x,h:Math.max(...group.map(b=>b.y+b.h))-y})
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
 if(a.kind==='Label')shape='<text x="'+x+'" y="'+y+'" font-size="'+(a.weight+11)+'" stroke="none" fill="'+a.color+'">'+esc(a.label)+'</text>'
 let dash={Dotted:'1 5',Dashed:'9 5'}[a.line]||'none'
 return '<svg class="ink" data-ink="'+a.id+'" style="z-index:'+(a.behind?0:4)+'" width="100%" height="100%"><g stroke="'+a.color+'" stroke-width="'+a.weight+'" stroke-linecap="round" stroke-dasharray="'+dash+'" fill="'+(a.fill&&a.kind==='Rectangle'?a.color:'none')+'">'+shape+(a.line==='Double'?'<g stroke="white" stroke-width="'+a.weight/3+'">'+shape+'</g>':'')+'</g></svg>'
}
function inkDialog(a){
 let v=a||inkDefaults
 show(a?'Edit drawing':'Draw on page',field('Tool',v.kind,'kind',['Line','Horizontal','Vertical','Arrow','Rectangle','Pen','Label'])+field('Label',v.label,'label')+field('Stroke width',v.weight,'weight')+field('Style',v.line,'line',['Solid','Dashed','Dotted','Double'])+'<label>Color<input type=color data-key=color value="'+esc(v.color)+'"></label>'+field('Fill rectangle',v.fill,'fill')+field('Behind topics',v.behind,'behind')+field('Lock position',v.locked,'locked')+'<p>Drag to draw. Hold Shift for a straight axis. Drag a drawing or its endpoints to adjust it. Double-click to edit.</p>'+btn(a?'Apply drawing':'Start drawing','Ink apply','primary')+(a?buttons('Duplicate drawing|Delete drawing'):''))
 const tool=$('[data-key=kind]',modal)
 tool.onchange=()=>{
   $('[data-key=label]',modal).parentElement.hidden=tool.value!=='Label'
   $('[data-key=fill]',modal).parentElement.hidden=tool.value!=='Rectangle'
   $('[data-key=line]',modal).parentElement.hidden=tool.value==='Label'
 }
 tool.onchange()
 actions['Ink apply']=()=>{
 let opts=values();if(opts.weight<.5||opts.weight>80)return alert('Choose 0.5–80 px')
 modal.close()
 if(a)change(()=>Object.assign(a,opts))
 else{pendingInk=opts;$('#pages').classList.add('drawing');notice('Drag to draw · Esc cancels')}
 }
 if(a){
 let list=doc.pages.find(p=>p.ink?.includes(a)).ink
 actions['Delete drawing']=()=>{change(()=>list.splice(list.indexOf(a),1));modal.close()}
 actions['Duplicate drawing']=()=>{change(()=>list.push({...copy(a),id:uid(),points:a.points.map(([x,y])=>[x+6,y+6])}));modal.close()}
 }}
actions.Drawing=()=>inkDialog()
function startPaper(){
 $('#pages').addEventListener('pointerdown',e=>{
 let svg=e.target.closest('[data-ink]'),root=e.target.closest('.page')
 if(!root||!svg&&!pendingInk)return
 e.stopPropagation();e.preventDefault()
 const p=find(root.dataset.id),r=root.getBoundingClientRect(),s=safe(p),start=copy(doc)
 const xy=t=>[Math.max(s.x,Math.min(s.x+s.w,(t.clientX-r.left)/zoom)),Math.max(s.y,Math.min(s.y+s.h,(t.clientY-r.top)/zoom))]
 let first=xy(e),a
 if(pendingInk){a={...pendingInk,id:uid(),points:[first,first]};(p.ink??=[]).push(a);pendingInk=null;svg=null;root.insertAdjacentHTML('beforeend',inkSVG(a))}
 else{a=p.ink.find(t=>t.id===svg.dataset.ink);if(doublePress(a.id,e))return inkDialog(a);if(a.locked)return}
 let before=a.points,edge=before.findIndex(([x,y],i)=>(!i||i===before.length-1)&&Math.hypot(first[0]-x,first[1]-y)<7)
 let move=t=>{
 let q=xy(t)
 if(snap&&!t.altKey)for(let b of p.boxes)for(let [i,k,w] of [[0,'x','w'],[1,'y','h']])for(let v of [b[k],b[k]+b[w]])if(Math.abs(v-q[i])<4)q[i]=v
 if(svg){a.points=before.map(([x,y],i)=>edge<0||a.kind==='Label'?[x+q[0]-first[0],y+q[1]-first[1]]:i===edge?q:[x,y])}
 else if(a.kind==='Pen')a.points.push(q)
 else{
 if(t.shiftKey)q[Math.abs(q[0]-first[0])>Math.abs(q[1]-first[1])?1:0]=Math.abs(q[0]-first[0])>Math.abs(q[1]-first[1])?first[1]:first[0]
 if(a.kind==='Horizontal')q[1]=first[1]
 if(a.kind==='Vertical')q[0]=first[0]
 a.points=[first,q]
 }
 $('[data-ink="'+a.id+'"]',root).outerHTML=inkSVG(a)
 }
 document.addEventListener('pointermove',move)
 document.addEventListener('pointerup',()=>{document.removeEventListener('pointermove',move);remember(start);refresh()},{once:true})
 },true)
 document.addEventListener('keydown',e=>{if(e.key==='Escape')pendingInk=null})
}
function suggestions(p){
 let matches=[]
 for(let b of boxes())if(parent(b)!==p&&!locked(b)&&place(b,safe(p),obstacles(p,p.boxes),style(p).gap))matches.push(btn(b.title,'select:'+b.id))
 let elements=[]
 const local=p.boxes.map(b=>[b,room(b)])
 for(let src of boxes())for(let e of src.elements){
 if(locked(e)||elements.length>=5)continue
 let pair=local.find(([b,a])=>b!==src&&!locked(b)&&place(e,a,b.elements,style(b).spacing))
 if(pair)elements.push(btn((e.data.name||e.data.type)+' → '+pair[0].title,'select:'+e.id))
 }
 return (matches.length?'<details><summary>Topics that fit here</summary>'+matches.slice(0,8).join('')+'</details>':'')+(elements.length?'<details><summary>Element moves that fit</summary>'+elements.join('')+'</details>':'')
}
