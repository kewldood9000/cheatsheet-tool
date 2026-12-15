'use strict';
const hit=(a,b,g=0)=>a.x<b.x+b.w+g-.01&&b.x<a.x+a.w+g-.01&&a.y<b.y+b.h+g-.01&&b.y<a.y+a.h+g-.01
const outside=(o,a)=>o.x<a.x-.05||o.y<a.y-.05||o.x+o.w>a.x+a.w+.05||o.y+o.h>a.y+a.h+.05
function room(b){
 let s=style(b),n=$('#measure'),w=b.w-2*s.border
 n.style.width=w+'px';n.innerHTML=head(b,s)
 let extra=Math.ceil(n.firstChild.getBoundingClientRect().height)+2*(s.padding+s.border)
 return {x:0,y:0,w:w-2*s.padding,h:b.h-extra,extra}
}
const area=o=>o.data?room(parent(o)):safe(parent(o))
function clamp(o){
 let a=area(o)
 for(let [x,w] of [['x','w'],['y','h']]){
 o[w]=Math.max(1,Math.min(o[w],a[w]))
 o[x]=Math.max(a[x],Math.min(o[x],a[x]+a[w]-o[w]))
 }}
// One review can measure the same object many times at identical widths.
let measurements=null
function measure(e,s){
 if(!measurements)return measureContent(e,s)
 const key=JSON.stringify([e.id,e.w,s,doc.adjustments,e.data.widths])
 if(!measurements.has(key))measurements.set(key,measureContent(e,s))
 return measurements.get(key)
}
function measureContent(e,s){
 let n=$('#measure');n.style.width=e.w+'px';n.innerHTML=content(e,s)
 let c=n.firstChild
 return {h:Math.ceil(c.getBoundingClientRect().height)+1,wide:c.scrollWidth*s.scale>e.w+1||all('td,th',c).some(t=>t.scrollWidth>t.clientWidth+1)}
}
function place(o,a,used,g,vertical=false){
 let xs=[a.x,...used.map(u=>u.x+u.w+g)],ys=[a.y,...used.map(u=>u.y+u.h+g)]
 for(let arr of [xs,ys])arr.sort((x,y)=>x-y)
 for(let i of vertical?xs:ys)for(let j of vertical?ys:xs){
 let r={...o,x:vertical?i:j,y:vertical?j:i}
 if(!outside(r,a)&&!used.some(u=>hit(r,u,g)))return r
 }}
function fit(b,how='pack',subset=false,maxW,exactWidth=false){
 if(locked(b)||fixedGeometry(b))return
 if(how==='fit')return shrinkBox(b)
 let s=style(b),a=safe(parent(b)),g=s.spacing
 let fixed=e=>fixedGeometry(e)||e.locked||subset&&!selection.includes(e.id)
 let candidates=[],cfg=layoutOf(b)
 for(let w of new Set(exactWidth?[maxW]:maxW?cfg.behavior==='Strict'||!cfg.span?[maxW]:[maxW,Math.min(a.w,2*maxW+cfg.columnGap),a.w]:[b.w])){
 if(!b.groupId&&candidates.some(c=>c.score<5000))break
 let r=room({...b,w})
 for(let cols of how==='pack'&&cfg.inside?[cfg.inside]:how==='pack'&&r.w>225?[1,2]:[1]){
 if(r.w<=g*(cols-1)+2)continue
 let used=b.elements.filter(fixed),list=[],penalty=0
 for(let e of b.elements){
 if(fixed(e)){list.push(e);continue}
 let width=(r.w-g*(cols-1))/cols,st={...s,...e.style}
 let m=measure({...e,w:width},st)
 if(cols>1&&(m.wide||!b.groupId&&['graph','table','procedure','example','image','diagram'].includes(e.data.type))){width=r.w;m=measure({...e,w:width},st)}
 if((e.fitted||isImage(e))&&e.w<width){
 const tight=measure(e,st)
 if(!tight.wide&&(isImage(e)||tight.h<=m.h)){width=e.w;m=tight}
 }
 let next={...e,w:width,h:m.h}
 if(e.data.type==='table'&&!e.data.widths.length&&e.data.rows[0]?.length===2){
 for(const widths of [[30,70],[45,55],[65,35]]){
 const data={...e.data,widths},test=measure({...next,data},st)
 if(!test.wide&&(m.wide||test.h<m.h)){next.data=data;next.h=test.h;m=test}
 }
 }
 if(m.wide)penalty+=5000
 let loc=place(next,{...r,h:1e6},used,g)
 if(!loc){penalty+=1e5;loc=next}
 used.push(loc);list.push(loc)
 }
 let h=r.extra+Math.max(4,...list.map(e=>e.y+e.h));if(h>a.h)penalty+=5000
 if(list.some(e=>e.x+e.w>r.w+.1))penalty+=1e5
 candidates.push({w,h,list,score:penalty+(b.groupId?h*w/Math.max(1,b.w):h)+cols*2})
 }}
 let best=candidates.sort((a,b)=>a.score-b.score)[0]
 if(!best)throw Error('Columns are too narrow. Reduce padding or the column count.')
 b.elements=best.list;b.w=best.w
 if(!subset&&how!=='reflow')b.h=Math.min(best.h,a.h)
 clamp(b)
}
function arrange(pages,targets,spill=false){
 let pool=pages.flatMap(p=>p.boxes.filter(b=>targets.includes(b)&&!locked(b)&&!fixedGeometry(b)))
 const cfg=layoutOf(pages.length===1?pages[0]:null)
 let init=pages.map(p=>p.boxes.filter(b=>!pool.includes(b))),best
 for(let vertical of cfg.order==='Auto'?[false,true]:[cfg.order==='Vertical'])for(let order of cfg.order==='Auto'?[pool,[...pool].sort((a,b)=>b.h-a.h)]:[pool]){
 let bins=init.map(x=>x.slice()),miss=[],score=0
 for(let b of order){
 let ok=false
 const load=i=>sum(bins[i].map(t=>t.w*t.h))
 for(let i of pages.map((_,i)=>i).sort((i,j)=>cfg.balance==='Even'?load(i)-load(j):Number(doc.pages.indexOf(pages[j])+1===b.meta?.preferredPage)-Number(doc.pages.indexOf(pages[i])+1===b.meta?.preferredPage))){
 if(pages[i].locked||pages[i]!==parent(b)&&(parent(b)?.layout||pages[i].layout))continue
 let p=pages[i],r=sectionPlace(b,p,bins[i],style(p).gap,vertical)
 if(r){bins[i].push(r);ok=true;score+=i*100+r.y/1000;break}
 }
 if(!ok)miss.push(b)
 }
 score+=miss.length*1e7+(order===pool?0:pool.length*50)
 if(!best||best.score>score)best={bins,miss,score}
 }
 if(best.miss.length&&!spill)throw Error('Cannot fit all topics without overlap. Adjust the columns or add a page.')
 pages.forEach((p,i)=>p.boxes=best.bins[i])
 if(spill&&best.miss.length){
  doc.targetPages??=doc.pages.length
  let extra=[]
  for(let b of best.miss){
   let dest,placed
   for(let p of extra){
    placed=sectionPlace(b,p,p.boxes,style(p).gap,false)
    if(placed){dest=p;break}
   }
   if(!dest){
    dest=page();doc.pages.push(dest);extra.push(dest)
    let a=safe(dest)
    dest.boxes.push(b)
    if(b.w>a.w||b.h>a.h)fit(b,'pack',false,Math.min(b.w,a.w))
    Object.assign(b,place(b,a,obstacles(dest,[]),style(dest).gap)||{x:a.x,y:a.y})
   }else dest.boxes.push(placed)
  }
 }else if(best.miss.length)notice(best.miss.length+' topics could not fit. Add pages or adjust widths and pack again.')
}
function columnWidth(b,p){
 const cfg=layoutOf(b),n=cfg.columns||automaticColumns[doc.mode]||2
 const w=(safe(p).w-(n-1)*cfg.columnGap)/n
 check(w>2*(style(b).padding+style(b).border)+4,'Columns are too narrow. Reduce the column count or gaps.')
 return w
}
function pack(targets,pages,auto=true,spill=false,rebuild=false){
 for(let b of targets){
 if(locked(b)||fixedGeometry(b))continue
 const p=parent(b),cfg=layoutOf(b)
 let w=columnWidth(b,p)
 if(!cfg.columns&&cfg.behavior==='Flexible'&&cfg.span&&Number.isFinite(b.meta?.preferredWidth))w=Math.max(80,Math.min(safe(p).w,b.meta.preferredWidth))
 if(!rebuild&&b.fitted&&cfg.behavior==='Flexible')w=Math.min(b.w,w)
 const fixed=b.elements.some(e=>e.locked||fixedGeometry(e))
 fit(b,'pack',false,auto&&doc.mode!=='Manual'&&!fixed?w:undefined)
 if(b.fitted&&!rebuild&&!fixed)shrinkBox(b)
 }
 if(spill)splitLongTopics(targets)
 arrange(pages,targets,spill||rebuild&&pages===doc.pages)
}
function validate(){
 let warnings=[]
 function warn(o,msg){warnings.push([o.id,msg]);node(o)?.classList.add('err')}
 all('.err').forEach(n=>n.classList.remove('err'))
 function group(items,a){
 items.forEach((o,i)=>{
 if(o.elements&&room(o).h<0)warn(o,'Content overflow')
 if(outside(o,a))warn(o,o.data?'Outside topic':'Outside margins')
 if(items.slice(0,i).some(u=>hit(u,o)))warn(o,'Overlap')
 if(o.elements){
 const cfg=layoutOf(o)
 if(cfg.behavior==='Strict'&&doc.mode!=='Manual'){
 const step=(a.w+cfg.columnGap)/(cfg.columns||automaticColumns[doc.mode]||2)
 const offset=(o.x-a.x)/step
 if(Math.abs(o.w+cfg.columnGap-step)>.1||Math.abs(offset-Math.round(offset))>.001)warn(o,'Outside column grid')
 }
 if(!o.elements.length)warn(o,'Empty topic');if(printed(o,style(o)).heading<doc.style.minimum)warn(o,'Small heading')
 group(o.elements,room(o))
 }else{
 let n=node(o),c=$('.content',n),s=style(o)
 if(all('.katex',c).some(m=>m.getBoundingClientRect().width/zoom>o.w+1||m.closest('td,th')&&m.closest('td,th').scrollWidth>m.closest('td,th').clientWidth+1))warn(o,'Formula overflow — widen the box or reduce formula size')
 if(c.scrollWidth*s.scale>o.w+1||c.getBoundingClientRect().height/zoom>o.h+.5)warn(o,'Content overflow')
 if($('.bad',c)||all('img',c).some(i=>i.complete&&!i.naturalWidth))warn(o,'Check math, graph or image')
 if(smallestType(o)<doc.style.minimum-.001)warn(o,'Below minimum font')
 }
 })
 }
 
 doc.pages.forEach(p=>{
 group(p.boxes,safe(p))
 let f=folio(p)
 if(f&&outside(f,{x:0,y:0,w:doc.width*96,h:doc.height*96}))warn(p,'Number outside page')
 if(f)for(let b of p.boxes)if(hit(b,f))warn(b,'Page number collision')
 if(p.ink?.some(a=>a.points.some(([x,y])=>outside({x,y,w:0,h:0},safe(p)))))warn(p,'Drawing outside margins')
 })
 return warnings
}
// Sample usable cells only. Text ranges leave line tails and unused heading space free.
function analyze(p){
 let a=safe(p),root=node(p),origin=root.getBoundingClientRect(),step=sensitivity
 let W=Math.ceil(a.w/step),H=Math.ceil(a.h/step),map=new Uint8Array(W*H)
 function mark(r,v,pad=0){
 let x=(r.left-origin.left)/zoom-a.x,y=(r.top-origin.top)/zoom-a.y
 for(let i=Math.max(0,Math.floor((y-pad)/step));i<Math.min(H,Math.ceil((y+r.height/zoom+pad)/step));i++)
 for(let j=Math.max(0,Math.floor((x-pad)/step));j<Math.min(W,Math.ceil((x+r.width/zoom+pad)/step));j++)map[i*W+j]=Math.max(map[i*W+j],v)
 }
 for(let b of p.boxes){
 let n=node(b),s=style(b)
 mark(n.getBoundingClientRect(),1)
 for(let c of all('.head,.content',n)){
 let walker=document.createTreeWalker(c,NodeFilter.SHOW_TEXT),t,range=document.createRange()
 let ink=r=>{mark(r,2,s.spacing/2);mark(r,3)}
 while(t=walker.nextNode())if(t.textContent.trim()&&!t.parentElement.closest('.katex,svg')){range.selectNodeContents(t);for(let r of range.getClientRects())ink(r)}
 for(let obj of all('.katex,img,svg.plot',c))ink(obj.getBoundingClientRect())
 }}
 let canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;canvas.style.cssText=pos(a);root.append(canvas)
 let ctx=canvas.getContext('2d'),counts=[0,0,0,0]
 map.forEach((v,i)=>{counts[v]++;if(v<2){ctx.fillStyle=v?'#fb990c55':'#2887ed33';ctx.fillRect(i%W,Math.floor(i/W),1,1)}})
 let area=a.w*a.h/9216,ratio=n=>(100*n/map.length).toFixed(1)+'%',ink=area*counts[3]/map.length
 return area.toFixed(2)+' in² usable · '+ink.toFixed(1)+' occupied · '+(area-ink).toFixed(1)+' unused · '+ratio(map.length-counts[0])+' boxed · '+Math.round(100*counts[3]/Math.max(1,map.length-counts[0]))+'% internal use · '+ratio(counts[0]+counts[1])+' potentially recoverable'
}

// Keep the rendered line count while trimming each text frame. Use one DOM
// subtree per element so the width search doesn't re-typeset equations.
function tighten(e){
 if(locked(e)||fixedGeometry(e))return
 e.fitted=true
 const s=style(e),host=$('#measure')
 const key=measurements&&JSON.stringify(['tight',e.id,e.w,s,doc.adjustments])
 if(measurements?.has(key)){Object.assign(e,measurements.get(key));return}
 host.style.width=e.w+'px'
 host.innerHTML=content(e,s)
 const c=host.firstChild, height=()=>Math.ceil(c.getBoundingClientRect().height)+1
 const baseline=height()
 if(!['graph','image','diagram','table','divider'].includes(e.data.type)&&c.scrollWidth*s.scale<=e.w+1){
  let lo=1,hi=Math.ceil(e.w)
  while(lo<hi){
   const mid=Math.floor((lo+hi)/2)
   c.style.width=mid/s.scale+'px'
   if(height()<=baseline&&c.scrollWidth*s.scale<=mid+.2)hi=mid
   else lo=mid+1
  }
  e.w=Math.min(e.w,hi+2)
  c.style.width=e.w/s.scale+'px'
 }
 e.h=height()
 measurements?.set(key,{w:e.w,h:e.h})
}
function shrinkBox(b){
 b.fitted=true
 const s=style(b),gap=s.spacing,list=b.elements
 const old=list.map(e=>({...e}))
 list.forEach(tighten)
 // Slide towards the top left. Leave locked siblings and the relative
 // left-to-right and top-to-bottom sequence of adjacent content intact.
 for(const [k,size,cross,span] of [['x','w','y','h'],['y','h','x','w']]){
  const sorted=list.slice().sort((a,b)=>a[k]-b[k])
  for(const e of sorted){
   if(e.locked||fixedGeometry(e))continue
   const start=old[list.indexOf(e)]
   let edge=0
   for(const other of list){
    if(e===other||other[k]>=start[k])continue
    if(other[cross]+other[span]<=e[cross]||e[cross]+e[span]<=other[cross])continue
    edge=Math.max(edge,other[k]+other[size]+gap)
   }
   e[k]=Math.max(0,Math.min(start[k],edge))
  }
 }
 const host=$('#measure')
 host.innerHTML=head(b,s)
 const title=host.firstChild
 title.style.width='max-content'
 const minWidth=Math.ceil(title.getBoundingClientRect().width)+2*s.border+2
 const right=Math.max(12,...list.map(e=>e.x+e.w))
 const target=Math.max(Math.min(b.w,minWidth),right+2*(s.padding+s.border))
 if(layoutOf(b).behavior!=='Strict')b.w=Math.min(safe(parent(b)).w,target)
 const inner=room(b)
 b.h=inner.extra+Math.max(4,...list.map(e=>e.y+e.h))
 clamp(b)
}

// Only split newly created topics, never existing manual layouts.
function splitLongTopics(targets){
 for(let i=0;i<targets.length;i++){
  const b=targets[i],a=room(b)
  if(b.elements.length<2||b.elements.every(e=>e.y+e.h<=a.h+.01))continue
  const p=parent(b),width=b.w
  const cut=Math.max(1,b.elements.findIndex(e=>e.y+e.h>a.h+.01))
  const next={...b,id:uid(),title:b.title.replace(/ · continued$/,'')+' · continued',elements:b.elements.splice(cut),style:{...b.style}}
  p.boxes.splice(p.boxes.indexOf(b)+1,0,next)
  targets.splice(i+1,0,next)
  fit(b,'pack',false,width)
  fit(next,'pack',false,width)
  if(b.elements.length>1&&b.elements.some(e=>e.y+e.h>room(b).h+.01))i--
 }
}

// Keep the rectangle enclosing a named group clear of unrelated topics.
function bounds(list){
 const x=Math.min(...list.map(b=>b.x)),y=Math.min(...list.map(b=>b.y))
 return {x,y,w:Math.max(...list.map(b=>b.x+b.w))-x,h:Math.max(...list.map(b=>b.y+b.h))-y}
}
function sectionPlace(b,p,items,g,vertical){
 const same=[],other=[],groups=new Map()
 for(let item of items){
 if(b.section&&item.section===b.section)same.push(item)
 else if(!item.section)other.push(item)
 else {if(!groups.has(item.section))groups.set(item.section,[]);groups.get(item.section).push(item)}
 }
 for(let list of groups.values())other.push(bounds(list))
 const cfg=layoutOf(b)
 if((!b.groupId||cfg.behavior==='Strict')&&(cfg.columns||cfg.behavior==='Strict'||cfg.columnGap!==g||cfg.order!=='Auto')){
 const a=safe(p),used=obstacles(p,[...same,...other]),step=columnWidth(b,p)+cfg.columnGap
 const xs=Array.from({length:cfg.columns||automaticColumns[doc.mode]||2},(_,i)=>a.x+i*step)
 if(cfg.behavior==='Flexible'&&!cfg.columns)xs.push(...used.map(t=>t.x+t.w+cfg.columnGap))
 const ys=[a.y,...used.map(t=>t.y+t.h+g)].sort((a,b)=>a-b)
 vertical=cfg.order==='Auto'?vertical:cfg.order==='Vertical'
 for(let i of vertical?xs:ys)for(let j of vertical?ys:xs){
 const r={...b,x:vertical?i:j,y:vertical?j:i}
 const collision=t=>r.x<t.x+t.w+cfg.columnGap-.01&&t.x<r.x+r.w+cfg.columnGap-.01&&r.y<t.y+t.h+g-.01&&t.y<r.y+r.h+g-.01
 if(outside(r,a)||used.some(collision))continue
 if(same.length&&other.some(t=>hit(t,bounds([...same,r]))))continue
 return r
 }
 return
 }
 if(!same.length)return place(b,safe(p),obstacles(p,other),g,vertical)
 let used=obstacles(p,[...same,...other]),a=safe(p),best,score=Infinity
 for(let x of new Set([a.x,...used.flatMap(t=>[t.x,t.x+t.w+g])]))
 for(let y of new Set([a.y,...used.flatMap(t=>[t.y,t.y+t.h+g])])){
 const r={...b,x,y}
 if(outside(r,a)||used.some(t=>hit(t,r,g)))continue
 const box=bounds([...same,r])
 if(other.some(t=>hit(t,box,g)))continue
 let cost=box.w*box.h+(vertical?x:y)
 if(cost<score){best=r;score=cost}
 }
 return best
}

// Count an element once even when both its formula and its frame overflow.
function overflowIds(warnings){
 return new Set(warnings.filter(([,m])=>/^(Content overflow|Formula overflow|Outside topic)/.test(m)).map(([id])=>id))
}
function repairTopic(b,ids){
 const p=parent(b),a=safe(p),start=copy(b),inner=room(b)
 const others=obstacles(p,p.boxes.filter(t=>t!==b))
 const free=(t,items)=>!items.some(u=>hit(t,u))
 const canGrow=(h,w=b.w)=>!fixedGeometry(b)&&!outside({...b,h,w},a)&&free({...b,h,w},others)
 const changed=[]
 for(const e of b.elements){
 if(!ids.has(e.id)||locked(e)||fixedGeometry(e))continue
 const s=style(e),siblings=b.elements.filter(t=>t!==e)
 const floor=Math.min(s.scale,s.scale*doc.style.minimum/Math.max(.1,smallestType(e)))
 const widths=[Math.min(e.w,inner.w),inner.w-e.x,inner.w]
 for(const t of siblings)if(t.x>e.x)widths.push(t.x-e.x)
 const options=[...new Set(widths.filter(w=>w>0&&w<=inner.w))].sort((x,y)=>Math.abs(x-e.w)-Math.abs(y-e.w))
 function attempt(scale){
 const st={...s,scale}
 for(const w of options){
 const m=measure({...e,w},st)
 if(m.wide)continue
 const h=Math.max(m.h,Math.min(e.h,inner.h))
 const next={...e,w,h}
 if(!outside(next,inner)&&free(next,siblings))return next
 const loc=place({...next,h:m.h},inner,siblings,0)
 if(loc)return loc
 const needed=e.y+m.h+inner.extra
 if(e.x+w<=inner.w&&needed>b.h&&canGrow(needed)&&free({...next,h:m.h},siblings))return {...next,h:m.h}
 }
 }
 let scale=s.scale,candidate=attempt(scale)
 if(!candidate&&layoutOf(b).behavior!=='Strict'&&canGrow(b.h)){
 let lo=0,hi=Math.floor(a.x+a.w-b.x)
 while(lo<hi){
 const mid=Math.ceil((lo+hi)/2)
 if(canGrow(b.h,b.w+mid))lo=mid;else hi=mid-1
 }
 const max=inner.w+lo-e.x
 if(max>e.w&&!measure({...e,w:max},s).wide){
 let left=Math.ceil(e.w),right=Math.floor(max)
 while(left<right){
 const mid=Math.floor((left+right)/2)
 if(measure({...e,w:mid},s).wide)left=mid+1;else right=mid
 }
 const w=Math.min(max,right+2),m=measure({...e,w},s)
 const growth=Math.max(0,e.x+w-inner.w)
 if(!m.wide&&free({...e,w,h:m.h},siblings)&&canGrow(Math.max(b.h,inner.extra+e.y+m.h),b.w+growth)){
 b.w+=growth;inner.w+=growth;candidate={...e,w,h:m.h}
 }
 }
 }
 if(!candidate&&floor<s.scale&&!isImage(e)){
 let lo=floor,hi=s.scale
 candidate=attempt(lo)
 if(candidate){
 for(let j=0;j<7;j++){
 const mid=(lo+hi)/2,trial=attempt(mid)
 if(trial){candidate=trial;lo=mid}else hi=mid
 }
 scale=lo
 }
 }
 if(candidate){
 Object.assign(e,candidate)
 if(scale!==s.scale)e.style.scale=scale
 const needed=e.y+e.h+inner.extra
 if(needed>b.h){b.h=needed;inner.h=b.h-inner.extra}
 changed.push(e.id)
 }
 }
 // Try reflowing a crowded box if local repairs still leave content outside.
 if(!fixedGeometry(b)&&!b.elements.some(e=>e.locked||fixedGeometry(e))&&
 (ids.has(b.id)||b.elements.some(e=>ids.has(e.id)&&!changed.includes(e.id)))){
 const local=copy(b)
 try{
 fit(b,'pack')
 b.x=start.x;b.y=start.y
 if(!canGrow(b.h)||b.elements.some(e=>outside(e,room(b))||measure(e,style(e)).wide))Object.assign(b,local)
 }catch{Object.assign(b,local)}
 }
}
async function fixAllOverflow(){
 const button=$('#fixOverflow'),result=$('#fixResult')
 button.disabled=true;result.textContent='Checking all pages…'
 await ready()
 const before=validate(),ids=overflowIds(before),old=copy(doc)
 const known=new Set(before.map(w=>JSON.stringify(w)))
 try{
 const candidates=boxes().filter(b=>!locked(b)&&(ids.has(b.id)||b.elements.some(e=>ids.has(e.id))))
 for(const b of candidates)repairTopic(b,ids)
 checkProject(doc);draw()
 let after=validate()
 // Reject any box whose proposed fix introduces another layout warning.
 const revert=new Set()
 for(const w of after)if(!known.has(JSON.stringify(w))){
 const o=find(w[0]);revert.add(o.data?parent(o).id:o.id)
 }
 for(const p of old.pages)for(const b of p.boxes)if(revert.has(b.id))Object.assign(find(b.id),b)
 draw();after=validate()
 const remaining=overflowIds(after)
 const count=[...ids].filter(id=>!remaining.has(id)).length
 const scales=new Map(boxes().flatMap(b=>b.elements.map(e=>[e.id,e.style.scale])))
 const scaled=old.pages.flatMap(p=>p.boxes).flatMap(b=>b.elements).filter(e=>scales.get(e.id)!==e.style.scale).length
 if(count&&after.every(w=>known.has(JSON.stringify(w))))remember(old)
 else{doc=old;refresh();button.dataset.reportFor=String(ids.size);result.textContent=ids.size?'No safe repair. Check locks, available space and minimum size.':'No content overflow.';return}
 refresh()
 button.dataset.reportFor=String(remaining.size)
 result.textContent='Fixed '+count+' · '+remaining.size+' remaining'+(scaled?' · '+scaled+' locally scaled':'')+' · Ctrl+Z to undo'
 }catch(err){doc=old;refresh();result.textContent=err.message}
}

// Try several box widths and group arrangements before giving up on the page budget.
function organizeTopics(targets,eligible=targets){
 const pages=doc.pages,allBoxes=boxes(),requested=new Set(targets),allowed=new Set(eligible)
 const movable=b=>allowed.has(b)&&!locked(b)&&!fixedGeometry(b)
 const units=new Map()
 for(const b of allBoxes){
 if(!requested.has(b))continue
 const key=b.groupId||b.id
 if(!units.has(key))units.set(key,[])
 units.get(key).push(b)
 }
 const ordered=[...units.values()].sort((a,b)=>(groupFor(a[0])?.order??Infinity)-(groupFor(b[0])?.order??Infinity))
 for(const list of ordered)list.sort((a,b)=>Number(!!b.foundation)-Number(!!a.foundation))
 const variants=new Map()
 function shape(b,w){
 let cache=variants.get(b)
 if(!cache){cache=new Map();variants.set(b,cache)}
 if(cache.has(w))return cache.get(w)
 const baseline=copy(b)
 let result
 try{
 fit(b,'pack',false,w,true)
 const r=room(b)
 if(!b.elements.some((e,i)=>outside(e,r)||measure(e,style(e)).wide||b.elements.slice(0,i).some(t=>hit(e,t))))result=copy(b)
 }catch(e){if(!e.message.includes('too narrow'))throw e}
 finally{Object.assign(b,baseline)}
 cache.set(w,result)
 return result
 }
 const baseBins=pages.map(p=>p.boxes.filter(b=>!movable(b)))
 const logical=(a,b)=>a.y<b.y-.05||Math.abs(a.y-b.y)<=.05&&a.x<=b.x+.05
 const pending=ordered.filter(list=>list.some(movable))
 const previousMeasurements=measurements
 measurements=new Map()
 try{
 for(const strategy of [0,1,2,3,4,5,6,7]){
 const bins=baseBins.map(x=>x.slice())
 const queues=strategy>=6&&targets.length===allBoxes.length?pending.flatMap(list=>{
 const parts=new Map()
 for(const b of list){const p=parent(b);if(!parts.has(p))parts.set(p,[]);parts.get(p).push(b)}
 return [...parts.values()]
 }):pending
 const queue=strategy===5?[...pending].sort((a,b)=>sum(b.map(t=>t.w*t.h))-sum(a.map(t=>t.w*t.h))):queues
 let success=true
 for(const list of queue){
 const ids=new Set(list.map(b=>b.id)),prefs=groupFor(list[0])?.preferredPage||list[0].meta?.preferredPage
 const anchored=list.filter(b=>!movable(b)).map(parent)
 const source=parent(list[0])
 const choices=[...pages].sort((p,q)=>Number(pages.indexOf(q)+1===prefs)-Number(pages.indexOf(p)+1===prefs)||Number(q===source)-Number(p===source))
 let placed=false
 for(const p of choices){
 if(locked(p)||anchored.some(q=>q!==p))continue
 if(list.some(b=>p!==parent(b)&&JSON.stringify(style(p))!==JSON.stringify(style(parent(b)))))continue
 const index=pages.indexOf(p),area=safe(p),used=obstacles(p,bins[index].filter(b=>!ids.has(b.id)))
 const gap=strategy>=3?0:style(p).gap
 const target=[]
 for(const b of list){
 if(!movable(b)){target.push(b);continue}
 const cfg=layoutOf(b),col=columnWidth(b,p)
 const widths=cfg.behavior==='Strict'?[col]:[b.w,col,area.w/3,area.w/4,area.w/5,area.w,area.w/2]
 const candidates=[...new Set(widths)].filter(w=>w<=area.w+.01&&w>=28).map(w=>shape(b,w)).filter(Boolean)
 const inner=room(b)
 if(cfg.behavior!=='Strict'&&!b.elements.some((e,i)=>outside(e,inner)||measure(e,style(e)).h>e.h+1||measure(e,style(e)).wide||b.elements.slice(0,i).some(t=>hit(t,e))))candidates.unshift(b)
 const floor=target.at(-1)
 const xs=[area.x,...[...used,...target].map(o=>o.x+o.w+gap)]
 const ys=[area.y,...[...used,...target].map(o=>o.y+o.h+gap),...target.map(o=>o.y)]
 let best,cost=Infinity
 for(const c of candidates)for(const x of new Set(xs))for(const y of new Set(ys)){
 const r={...c,x,y}
 if(cfg.behavior==='Strict'){
 const offset=(x-area.x)/(col+cfg.columnGap)
 if(Math.abs(offset-Math.round(offset))>.001)continue
 }
 if(outside(r,area)||floor&&!logical(floor,r)||[...used,...target].some(o=>hit(o,r,gap)))continue
 const frame=bounds([...target,r])
 if(list.length>1&&used.some(o=>hit(o,frame)))continue
 const score=(strategy%3===0?frame.w*frame.h:strategy%3===1?frame.h*area.w+frame.w:frame.w*area.h+frame.h)+y*2+x
 if(score<cost){best=r;cost=score}
 }
 if(!best)break
 target.push(best)
 }
 if(target.length!==list.length||target.some((b,i)=>i&&!logical(target[i-1],b)))continue
 if(target.some((b,i)=>target.slice(0,i).some(t=>hit(b,t))))continue
 bins[index]=[...bins[index].filter(b=>!ids.has(b.id)),...target]
 placed=true;break
 }
 if(!placed){success=false;break}
 }
 if(success){pages.forEach((p,i)=>p.boxes=bins[i]);return}
 }
 throw Error('Cannot fit all groups: Auto-Pack could not fit every group on the existing pages at its current font size. Check locked boxes and page space.')
 }finally{measurements=previousMeasurements}
}
