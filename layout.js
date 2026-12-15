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
function measure(e,s){
 let n=$('#measure');n.style.width=e.w+'px';n.innerHTML=content(e,s)
 let c=n.firstChild
 return {h:Math.ceil(c.getBoundingClientRect().height)+1,wide:c.scrollWidth*s.scale>e.w+1}
}
function place(o,a,used,g,vertical=false){
 let xs=[a.x,...used.map(u=>u.x+u.w+g)],ys=[a.y,...used.map(u=>u.y+u.h+g)]
 for(let arr of [xs,ys])arr.sort((x,y)=>x-y)
 for(let i of vertical?xs:ys)for(let j of vertical?ys:xs){
 let r={...o,x:vertical?i:j,y:vertical?j:i}
 if(!outside(r,a)&&!used.some(u=>hit(r,u,g)))return r
 }}
function fit(b,how='pack',subset=false,maxW){
 if(locked(b))return
 if(how==='fit')return shrinkBox(b)
 let s=style(b),a=safe(parent(b)),g=s.spacing
 let fixed=e=>e.locked||subset&&!selection.includes(e.id)
 let candidates=[]
 for(let w of new Set(maxW?[maxW,Math.min(a.w,2*maxW+s.gap),a.w]:[b.w])){
 if(candidates.some(c=>c.score<5000))break
 let r=room({...b,w})
 for(let cols of how==='pack'&&r.w>225?[1,2]:[1]){
 let used=b.elements.filter(fixed),list=[],penalty=0
 for(let e of b.elements){
 if(fixed(e)){list.push(e);continue}
 let width=(r.w-g*(cols-1))/cols,st={...s,...e.style}
 let m=measure({...e,w:width},st)
 if(cols>1&&(m.wide||['graph','table','procedure','example','image','diagram'].includes(e.data.type))){width=r.w;m=measure({...e,w:width},st)}
 let next={...e,w:width,h:m.h}
 if(m.wide)penalty+=5000
 let loc=place(next,{...r,h:1e6},used,g)
 if(!loc){penalty+=1e5;loc=next}
 used.push(loc);list.push(loc)
 }
 let h=r.extra+Math.max(4,...list.map(e=>e.y+e.h));if(h>a.h)penalty+=5000
 if(list.some(e=>e.x+e.w>r.w+.1))penalty+=1e5
 candidates.push({w,h,list,score:penalty+h+cols*2})
 }}
 let best=candidates.sort((a,b)=>a.score-b.score)[0]
 if(!best)return
 b.elements=best.list;b.w=best.w
 if(!subset&&how!=='reflow')b.h=Math.min(best.h,a.h)
 clamp(b)
}
function arrange(pages,targets,spill=false){
 let pool=pages.flatMap(p=>p.boxes.filter(b=>targets.includes(b)&&!locked(b)))
 let init=pages.map(p=>p.boxes.filter(b=>!pool.includes(b))),best
 for(let vertical of [false,true])for(let order of [pool,[...pool].sort((a,b)=>b.h-a.h)]){
 let bins=init.map(x=>x.slice()),miss=[],score=0
 for(let b of order){
 let ok=false
 for(let i of pages.map((_,i)=>i).sort((i,j)=>Number(doc.pages.indexOf(pages[j])+1===b.meta?.preferredPage)-Number(doc.pages.indexOf(pages[i])+1===b.meta?.preferredPage))){
 let p=pages[i],r=sectionPlace(b,p,bins[i],style(p).gap,vertical)
 if(r){bins[i].push(r);ok=true;score+=i*100+r.y/1000;break}
 }
 if(!ok)miss.push(b)
 }
 score+=miss.length*1e7+(order===pool?0:pool.length*50)
 if(!best||best.score>score)best={bins,miss,score}
 }
 if(best.miss.length&&!spill)throw Error('Cannot fit all topics without overlap. Try a smaller scope or add a page.')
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
function pack(targets,pages,auto=true,spill=false){
 let cols={Readable:1,Balanced:2,Dense:3,'Maximum Density':4,Manual:0}[doc.mode]
 for(let b of targets){
 let p=parent(b),s=style(p),n=cols||2,w=(safe(p).w-(n-1)*s.gap)/n
 if(b.elements.some(e=>e.locked))w=b.w
 else if(Number.isFinite(b.meta?.preferredWidth))w=Math.max(80,Math.min(safe(p).w,b.meta.preferredWidth))
 fit(b,'pack',false,auto&&doc.mode!=='Manual'&&!b.elements.some(e=>e.locked)?w:undefined)
 }
 if(spill)splitLongTopics(targets)
 arrange(pages,targets,spill)
}
function validate(){
 let warnings=[]
 function warn(o,msg){warnings.push([o.id,msg]);node(o)?.classList.add('err')}
 all('.err').forEach(n=>n.classList.remove('err'))
 function group(items,a){
 items.forEach((o,i)=>{
 if(outside(o,a))warn(o,o.data?'Outside topic':'Outside margins')
 if(!o.overlap&&items.slice(0,i).some(u=>!u.overlap&&hit(u,o)))warn(o,'Overlap')
 if(o.elements){
 if(!o.elements.length)warn(o,'Empty topic');if(style(o).heading<doc.style.minimum)warn(o,'Small heading')
 group(o.elements,room(o))
 }else{
 let n=node(o),c=$('.content',n),s=style(o)
 if(c.scrollWidth*s.scale>o.w+1||c.getBoundingClientRect().height/zoom>o.h+.5)warn(o,'Content overflow')
 if($('.bad',c)||all('img',c).some(i=>i.complete&&!i.naturalWidth))warn(o,'Check math, graph or image')
 if((o.data.type==='formula'?s.formula:s.body)*s.scale<doc.style.minimum)warn(o,'Below minimum font')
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
 if(locked(e))return
 const s=style(e),host=$('#measure')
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
}
function shrinkBox(b){
 const s=style(b),gap=s.spacing,list=b.elements
 const old=list.map(e=>({...e}))
 list.forEach(tighten)
 // Slide towards the top left. Leave locked siblings and the relative
 // left-to-right and top-to-bottom sequence of adjacent content intact.
 for(const [k,size,cross,span] of [['x','w','y','h'],['y','h','x','w']]){
  const sorted=list.slice().sort((a,b)=>a[k]-b[k])
  for(const e of sorted){
   if(e.locked)continue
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
 b.w=Math.min(safe(parent(b)).w,target)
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
