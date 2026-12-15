'use strict'
let fileHandle=null,thumbs=false,proposal,searchTerm=''
function saveLocal(){
 notice('Saving…')
 try{localStorage.setItem('sheet-v1',JSON.stringify(doc));notice('Autosaved locally')}
 catch{notice('Autosave failed · Save a copy')}
}
async function manualSave(as=false){
 const serial=JSON.stringify(doc,null,2),suggestedName=doc.title.replace(/[\\/:*?"<>|]/g,'-')+'.project.json'
 try{
 if(!window.showSaveFilePicker){download(suggestedName,serial);notice('Project downloaded');return}
 const handle=(!as&&fileHandle)||await showSaveFilePicker({suggestedName,types:[{description:'Editable project',accept:{'application/json':['.json']}}]})
 notice('Saving…')
 const w=await handle.createWritable();await w.write(serial);await w.close()
 fileHandle=handle;notice(serial===JSON.stringify(doc,null,2)?'Saved to file':'Unsaved changes')
 }catch(err){if(err.name!=='AbortError'){notice('Save failed');if(confirm('Could not write this file. Download a project copy?'))download(suggestedName,serial)}}
}
const members=b=>b?.section?parent(b).boxes.filter(x=>x.section===b.section):b?[b]:[]
const sectionKey=(p,name)=>'group:'+p.id+':'+name
const sections=p=>[...new Set(p.boxes.map(b=>b.section||''))]
const sectionControls=b=>field('Section',b.section||'','section')+btn('Group topics')+(b.section?field('Section outline',!!b.outline,'outline')+field('Show section title',!!b.sectionTitle,'sectionTitle'):'')
function reveal(o){
 if(!o)return
 let p=currentPage(),b=currentBox()
 for(let id of ['root',p.id,sectionKey(p,b?.groupId||b?.section||''),b?.id])fold.delete(id)
}
function navigate(){
 let row=(o,text)=>btn((alerts.some(x=>x[0]===o.id)?'⚠ ':'')+(locked(o)?'◆ ':'')+(text||o.title||o.data?.name||o.data?.text?.slice(0,26)||o.data?.type||'Untitled'),'select:'+o.id,selection.includes(o.id)?'on':'')
 let branch=(id,title,sub)=>'<details data-tree="'+esc(id)+'" '+(fold.has(id)?'':'open')+'><summary>'+title+'</summary>'+sub+'</details>'
 let tree=doc.pages.map((p,i)=>branch(p.id,row(p,(i+1)+' · '+pageLabel(p)),groupTree(p,branch,row)+sections(p).map(name=>{
 let list=p.boxes.filter(b=>!b.groupId&&(b.section||'')===name);if(!list.length)return ''
 return branch(sectionKey(p,name),btn(name||'Ungrouped','group:'+list[0].id),list.map(b=>branch(b.id,row(b),b.elements.map(e=>row(e)).join(''))).join(''))
 }).join(''))).join('')
 if(searchTerm)tree=objects().filter(o=>searchable(o).toLowerCase().includes(searchTerm.toLowerCase())).map(o=>row(o,(o.title||o.data?.type)+' · '+searchable(o).slice(0,55))).join('')||'No matches'
 else tree=branch('root','<strong>Document</strong>',tree)
 $('#outline').innerHTML=(excess()?'<div class=budget>'+pageSummary()+btn('Remove empty placeholders')+'</div>':'')+tree
 if(thumbs)miniatures($('#thumbs'),170,true)
}
function searchable(o){
 if(!o.data)return [o.title,o.section].filter(Boolean).join(' ')
 return Object.entries(o.data).filter(([k])=>!['id','src'].includes(k)).map(([,v])=>String(v)).join(' ')
}
function treeLevel(level){
 let nodes=all('#outline details'),depth=n=>{let d=0;while(n=n.parentElement.closest('details'))d++;return d}
 if(level==='more')level=Math.min(3,...nodes.filter(n=>!n.open).map(depth))
 if(level==='less')level=Math.max(-1,...nodes.filter(n=>n.open).map(depth))-1
 for(let n of nodes){n.open=depth(n)<=level;if(n.open)fold.delete(n.dataset.tree);else fold.add(n.dataset.tree)}
}
function miniatures(host,width,link=false){
 host.replaceChildren()
 for(let [i,p] of doc.pages.entries()){
 let outer=document.createElement('div'),clone=node(p).cloneNode(true),z=width/(96*doc.width)
 clone.style.transform='scale('+z+')';clone.querySelectorAll('canvas,.safe,.handle,.guide').forEach(n=>n.remove())
 clone.querySelectorAll('.sel,.err').forEach(n=>n.classList.remove('err'))
 outer.className='mini';outer.style.cssText='width:'+width+'px;height:'+width*doc.height/doc.width+'px'
 outer.append(clone);host.append('Page '+(i+1),outer)
 if(link)outer.onclick=()=>choose(p,true)
 }}
function layoutMetrics(warnings){
 const pages=doc.pages.filter(p=>p.boxes.length||p.ink?.length),list=boxes(),items=list.flatMap(b=>b.elements)
 const usable=sum(pages.map(p=>safe(p).w*safe(p).h)),boxed=sum(list.map(b=>b.w*b.h))
 const count=re=>warnings.filter(([,w])=>re.test(w)).length
 const sizes=items.map(smallestType).filter(Number.isFinite)
 return {'Pages used':pages.length,'Boxed area':Math.round(100*boxed/(usable||1))+'%','Estimated free area':Math.max(0,Math.round(100*(1-boxed/(usable||1))))+'%',
 'Overlap':count(/Overlap/),'Clipping risk':count(/overflow|Outside topic/),'Margin issues':count(/margin|outside page/),'Smallest body or math':sizes.length?+Math.min(...sizes).toFixed(2)+' pt':'—','Total issues':warnings.length}
}
function optimize(){
 if(boxes().some(b=>b.groupId)){organizeTopics(boxes());return}
 measurements=new Map()
 try{compareLayouts()}finally{measurements=null}
}
function compareLayouts(){
 const original=doc
 let best,score=Infinity
 const seen=new Set()
 function consider(){
 const signature=JSON.stringify(doc.pages.map(p=>p.boxes.map(b=>[b.id,b.x,b.y,b.w,b.h,b.elements.map(e=>[e.id,e.x,e.y,e.w,e.h,e.style])])))
 if(seen.has(signature+JSON.stringify(doc.adjustments)))return
 seen.add(signature+JSON.stringify(doc.adjustments))
 draw()
 const warnings=validate()
 if(warnings.some(([,w])=>/Overlap|overflow|Outside|collision|Below minimum|Small heading/.test(w)))return
 const list=boxes(),used=doc.pages.filter(p=>p.boxes.length)
 const cost=used.length*1e9+sum(list.map(b=>b.w*b.h))+sum(used.map(p=>Math.max(...p.boxes.map(b=>b.y+b.h))))*10
 if(cost<score){score=cost;best=copy(doc)}
 }
 consider()
 for(const variant of ['fit','pack','fit-pack','reduce']){
 if(variant==='reduce'&&(!layoutOf().reduce||best&&best.pages.filter(p=>p.boxes.length).length<=targetCount()))continue
 doc=copy(original)
 try{
 if(variant==='reduce')setAdjust(shiftType(-.5))
 if(variant.startsWith('fit'))boxes().forEach(b=>fit(b,'fit'))
 if(variant!=='fit')pack(boxes(),doc.pages)
 else arrange(doc.pages,boxes())
 consider()
 boxes().forEach(b=>fit(b,'fit'))
 arrange(doc.pages,boxes())
 consider()
 }catch(e){if(!e.message.includes('Cannot fit'))throw e}
 }
 check(best,'No safe improvement found. Review layout issues or add a page.')
 doc=best
}
function propose(fn,view){
 const metrics=layoutMetrics(alerts)
 const before=doc,orig=selection.slice()
 show('Review layout','<div class=row>'+btn('Apply layout','Apply layout','primary')+btn('Cancel','Close')+'<span id=delta></span></div><div class="split compare"><div>Before<div id=before></div></div><div>Proposed<div id=after></div></div></div>')
 const width=Math.min(340,innerWidth*.4)
 miniatures($('#before'),width)
 try{
 doc=copy(before);fn()
 if(view)doc.view=view
 checkProject(doc);draw();proposal=doc
 const warnings=validate(),after=layoutMetrics(warnings)
 $('#delta').textContent=(warnings.length?warnings.length+' issues · check before applying':'No layout issues')+' · '+pageSummary()
 $('.compare',modal).insertAdjacentHTML('beforebegin','<div class=stats>'+Object.keys(metrics).map(k=>'<div>'+k+'<strong>'+metrics[k]+' → '+after[k]+'</strong></div>').join('')+'</div>')
 miniatures($('#after'),width)
 if(JSON.stringify(before.adjustments)!==JSON.stringify(doc.adjustments))$('#delta').textContent+=' · '+typeSummary()
 }catch(e){modal.close();alert(e.message)}
 finally{doc=before;selection=orig;draw();audit()}
}
function compactSections(list){
 for(let p of doc.pages)for(let name of sections(p)){
 let group=p.boxes.filter(b=>name&&b.section===name&&list.includes(b)&&!locked(b))
 if(!group.length)continue
 let x=Math.min(...group.map(b=>b.x)),y=Math.min(...group.map(b=>b.y)),a=safe(p)
 let used=p.boxes.filter(b=>!group.includes(b))
 for(let b of group){
 let r=place(b,{x,y,w:a.x+a.w-x,h:a.y+a.h-y},used,style(p).gap)
 if(r)Object.assign(b,r);used.push(b)
 }
 }}
function alignGuide(o,k,v){
 const size=k==='x'?'w':'h'
 const edge=area(o);for(const line of [edge[k],edge[k]+edge[size]-o[size]])if(Math.abs(v-line)<4/zoom)return {v:line,line}
 for(let t of siblings(o))if(!selection.includes(t.id))for(let f of [0,.5,1])for(let g of [0,1,.5]){
 let line=t[k]+f*t[size],x=line-g*o[size]
 if(Math.abs(v-x)<4/zoom)return {v:x,line}
 }}
function transfer(e,drag){
 if(drag.handle||drag.items.length!==1)return
 let [o,old]=drag.items[0],target=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n.matches(o.data?'.box':'.page'))
 if(!target)return
 let dest=find(target.dataset.id)
 if(!dest||locked(dest))return
 if(!o.data){
 let hover=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n.matches('.box')&&n.dataset.id!==o.id)
 if(hover){let other=find(hover.dataset.id);if(other&&other.section!==o.section)o.section=other.section||''}
 }
 if(parent(o)===dest)return
 let r=(o.data?$('.inner',target):target).getBoundingClientRect(),list=siblings(o)
 list.splice(list.indexOf(o),1);(dest.elements||dest.boxes).push(o)
 o.x=(e.clientX-r.left)/zoom-8;o.y=(e.clientY-r.top)/zoom-5;clamp(o);reveal(o)
}
function utilization(){
 const count=overflowIds(alerts).size
 const fix=$('#fixOverflow')
 if(fix&&fix.dataset.reportFor!==String(count))$('#fixResult').textContent=''
 if(fix){fix.disabled=!count;fix.textContent='Fix all overflow'+(count?' ('+count+')':'')}
 let viewport=$('article').getBoundingClientRect(),p=currentPage(),largest=0
 for(let t of doc.pages){let r=node(t).getBoundingClientRect(),h=Math.min(r.bottom,viewport.bottom)-Math.max(r.top,viewport.top);if(h>largest){p=t;largest=h}}
 let a=safe(p),used=sum(p.boxes.map(b=>b.w*b.h))
 $('#usage').textContent='Page '+(1+doc.pages.indexOf(p))+' · '+Math.round(100*used/(a.w*a.h))+'% boxed · '+Math.max(0,Math.round(100-100*used/(a.w*a.h)))+'% free'
}
function importOptions(){
 return '<div id="destinations"><label>Destination<select id="where">'+doc.pages.map((p,i)=>'<option value="'+p.id+'" '+(p===currentPage()?'selected':'')+'>Page '+(i+1)+'</option>'+p.boxes.map(b=>'<option value="'+b.id+'">'+(i+1)+' / '+esc(b.title)+'</option>').join('')).join('')+'</select></label><label>Section name<input id="incoming" list="known" placeholder="Optional"></label><datalist id="known">'+[...new Set(boxes().map(b=>b.section).filter(Boolean))].map(v=>'<option>'+esc(v)+'</option>').join('')+'</datalist></div>'
}
function importSettings(){
 let v=values(),where=$('#where').value
 if(v.target==='Selected topic'&&!find(where)?.elements)where=currentBox()?.id
 return {where,preset:presetList().get(v.layoutPreset),section:$('#incoming').value.trim()}
}
function duplicates(a){
 if($('#incoming')&&($('#incoming').value===''&&(a.document?.importMode==='append'||sourceMode===projectMode)))$('#incoming').value=a.document?.title||a.topics[0].title
 const seen=new Set(),matches=[]
 function visit(d,report){
 let value=d.latex||d.text||d.steps?.join(' ')
 if(!value)return
 let key=value.trim().replace(/\s+/g,' ')
 if(report&&seen.has(key))matches.push(value)
 seen.add(key)
 }
 boxes().forEach(b=>b.elements.forEach(e=>visit(e.data,false)))
 a.topics.forEach(t=>t.elements.forEach(d=>visit(d,true)))
 return matches.length?'<details class=budget><summary>'+matches.length+' possible repeats · kept on import</summary>'+matches.map(esc).join('<br>')+'</details>':''
}
function replaceTerms(){
 let from=$('#term').value,to=$('#replacement').value
 if(!from)return
 let replace=x=>Array.isArray(x)?x.map(replace):typeof x==='string'?x.split(from).join(to):x
 change(()=>{for(let o of objects())if(!locked(o)){
 if(o.title)o.title=replace(o.title)
 if(o.data)for(let k of Object.keys(o.data))if(!['src','type','id'].includes(k))o.data[k]=replace(o.data[k])
 }})
 modal.close()
}
async function openProject(){
 if(!window.showOpenFilePicker)return $('#open').click()
 try{
 let [handle]=await showOpenFilePicker({types:[{description:'Cheatsheet project',accept:{'application/json':['.json']}}]})
 let a=checkProject(JSON.parse(await (await handle.getFile()).text()))
 change(()=>{doc=a;selection=[];fileHandle=handle})
 }catch(err){if(err.name!=='AbortError'){if(err.name==='SecurityError')$('#open').click();else alert(err.message)}}
}
function startStudio(){
 actions['Fix all overflow']=fixAllOverflow
 Object.assign(actions,{
 Open:openProject,Save:()=>manualSave(),'Save As':()=>manualSave(true),
 'Apply layout':()=>{modal.close();change(()=>doc=proposal)},
 'Find and replace':()=>show('Find and replace','<p>Exact text across unlocked titles and content, including LaTeX.</p><label>Find<input id=term></label><label>Replace with<input id=replacement></label>'+btn('Replace all')),
 'Replace all':replaceTerms,
 'Group topics':()=>{let a=selection.map(find).filter(b=>b.elements&&!locked(b));if(!a.length&&currentBox()&&!locked(currentBox()))a=[currentBox()]
 if(!a.length)return alert('Ctrl-click the topics to group first.')
 let name=prompt('Section name · blank to ungroup',a[0].section||'')
 if(name!==null)change(()=>a.forEach(b=>b.section=name.trim()))},
 Thumbnails:()=>{thumbs=!thumbs;$('#thumbs').hidden=!thumbs;navigate()},
 'Interface size':()=>{show('Interface size','<label>Controls (%)<input type=range min=80 max=150 step=5 id=uiSize></label><output></output>')
 let s=$('#uiSize');s.value=100*Number(document.body.style.getPropertyValue('--ui')||1)
 s.oninput=()=>{document.body.style.setProperty('--ui',s.value/100);$('output',modal).textContent=s.value+'%';try{localStorage.setItem('ui-size',s.value)}catch{}};s.oninput()}
 })
 for(let [name,to] of [['To front',1],['To back',0]])actions[name]=()=>change(()=>{let o=selected(),a=siblings(o);if(locked(o))return;a.splice(a.indexOf(o),1);if(to)a.push(o);else a.unshift(o)})
 try{document.body.style.setProperty('--ui',Number(localStorage.getItem('ui-size')||100)/100)}catch{}
 $('#treeTools').innerHTML='<input type=search placeholder="Search document" aria-label="Search document"><div class=row>'+['Collapse all','Collapse level','Expand level','Expand all','Focus selection','Thumbnails'].map((k,i)=>'<button title="'+k+'" aria-label="'+k+'">'+['⇈','⌃','⌄','⇊','◎','▥'][i]+'</button>').join('')+'</div><div id=usage></div><div id=thumbs hidden></div>'
 let q=$('#treeTools input')
 q.oninput=()=>{searchTerm=q.value;navigate()}
 all('#treeTools button').forEach((b,i)=>b.onclick=()=>{
 if(i===5)return actions.Thumbnails()
 if(searchTerm){searchTerm=q.value='';navigate()}
 treeLevel([-1,'less','more',3,-1][i])
 if(i===4){reveal(selected());navigate();$('#outline .on')?.scrollIntoView({block:'nearest'})}
 })
 $('#usage').insertAdjacentHTML('afterend','<button id="fixOverflow" data-cmd="Fix all overflow" title="Repair overflowing content on every page. Locked items stay fixed. Undo with Ctrl+Z.">Fix all overflow</button><small id="fixResult" role="status"></small>')
 $('#outline').onclick=e=>{
 let key=e.target.dataset.cmd
 if(key?.startsWith('topicGroup:')){e.preventDefault();choose(find(key.slice(11)));actions['Select group']();return}
 if(!key?.startsWith('group:'))return
 e.preventDefault();let b=find(key.slice(6)),a=b.section?members(b):parent(b).boxes.filter(t=>!t.section)
 selection=a.map(t=>t.id);reveal(b);refresh();node(b).scrollIntoView({block:'nearest'})
 }
 for(let [aside,k,dir] of [[$('aside'),'left',1],[$('#editor'),'right',-1]]){
 let grip=document.createElement('div');grip.className='grip';grip.title='Resize panel'
 if(dir===1)aside.after(grip);else aside.before(grip)
 grip.onpointerdown=e=>{let w=aside.offsetWidth;grip.setPointerCapture(e.pointerId)
 grip.onpointermove=t=>$('main').style.setProperty('--'+k,Math.max(188,Math.min(innerWidth*.39,w+dir*(t.clientX-e.clientX)))+'px')
 grip.onlostpointercapture=()=>grip.onpointermove=null}
 }
 let art=$('article');art.addEventListener('scroll',()=>requestAnimationFrame(utilization))
 art.addEventListener('wheel',e=>{
 if(!e.ctrlKey)return;e.preventDefault()
 let p=e.target.closest('.page')||node(currentPage()),rect=p.getBoundingClientRect(),id=p.dataset.id,old=zoom
 scale(e.deltaY<0?.1:-.1)
 let r=node(find(id)).getBoundingClientRect()
 art.scrollBy(r.left-e.clientX+(e.clientX-rect.left)*zoom/old,r.top-e.clientY+(e.clientY-rect.top)*zoom/old)
 },{passive:false})
 document.addEventListener('keydown',e=>{if(!modal.open&&e.ctrlKey&&e.key.toLowerCase()==='s'){e.preventDefault();e.stopImmediatePropagation();document.activeElement.blur();actions.Save()}},true)
 startPaper()
}
