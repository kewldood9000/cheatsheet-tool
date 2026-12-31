import {layoutHit as hit,layoutOutside as outside} from '../geometry/rectangles.mjs'
import {automaticColumns,fixedGeometry,place} from './policy.mjs'
import {guard,failure} from '../shared/diagnostics.mjs'
const check=guard('layout.frame')

export function bounds(list){
 const x=Math.min(...list.map(b=>b.x)),y=Math.min(...list.map(b=>b.y))
 return {x,y,w:Math.max(...list.map(b=>b.x+b.w))-x,h:Math.max(...list.map(b=>b.y+b.h))-y}
}

// Frame sizing and legacy import placement use the same explicit context as search.
export function createFrameSizing(context){
 const {project,area,room,style,locked,safe,parent,layoutOf,layoutPageObstacles,measureOne,beginManualTrim,measureHeadingWidth}=context
 const measure=(e,s)=>{const r=measureOne(e,s);return {h:r.h,wide:r.widthOverflow}}
function clamp(o){
 let a=area(o)
 for(let [x,w] of [['x','w'],['y','h']]){
 o[w]=Math.max(1,Math.min(o[w],a[w]))
 o[x]=Math.max(a[x],Math.min(o[x],a[x]+a[w]-o[w]))
 }}
function fit(b,how='pack',ids=null,maxW,exactWidth=false){
 if(locked(b)||fixedGeometry(b))return
 if(how==='fit')return shrinkBox(b)
 let s=style(b),a=safe(parent(b)),g=s.spacing
 let fixed=e=>fixedGeometry(e)||e.locked||ids&&!ids.includes(e.id)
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
 if((e.fitted||['image','diagram'].includes(e.data.type))&&e.w<width){
 const tight=measure(e,st)
 if(!tight.wide&&(['image','diagram'].includes(e.data.type)||tight.h<=m.h)){width=e.w;m=tight}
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
 if(!best)throw failure('LAYOUT_CONSTRAINT','layout.frame','Columns are too narrow. Reduce padding or the column count.')
 b.elements=best.list;b.w=best.w
 if(!ids&&how!=='reflow')b.h=Math.min(best.h,a.h)
 clamp(b)
}
function columnWidth(b,p){
 const cfg=layoutOf(b),n=cfg.columns||automaticColumns[project.mode]||2
 const w=(safe(p).w-(n-1)*cfg.columnGap)/n
 check(w>2*(style(b).padding+style(b).border)+4,'LAYOUT_CONSTRAINT','Columns are too narrow. Reduce the column count or gaps.')
 return w
}
// The manual sizing policy preserves the existing rendered line count.
function tighten(e){
 if(locked(e)||fixedGeometry(e))return
 e.fitted=true
 const s=style(e),probe=beginManualTrim(e,s),baseline=probe.initial.h
 try{
 if(!['graph','image','diagram','table','divider'].includes(e.data.type)&&probe.initial.width<=e.w+1){
  let lo=1,hi=Math.ceil(e.w)
  while(lo<hi){
   const mid=Math.floor((lo+hi)/2),result=probe.at(mid)
   if(result.h<=baseline&&result.width<=mid+.2)hi=mid
   else lo=mid+1
  }
  e.w=Math.min(e.w,hi+2)
  e.h=probe.at(e.w).h
 }else e.h=baseline
 }finally{probe.close()}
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
 const minWidth=measureHeadingWidth(b,s)+2*s.border+2
 const right=Math.max(12,...list.map(e=>e.x+e.w))
 const target=Math.max(Math.min(b.w,minWidth),right+2*(s.padding+s.border))
 if(layoutOf(b).behavior!=='Strict')b.w=Math.min(safe(parent(b)).w,target)
 const inner=room(b)
 b.h=inner.extra+Math.max(4,...list.map(e=>e.y+e.h))
 clamp(b)
}

// Keep the rectangle enclosing a named group clear of unrelated topics.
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
 const a=safe(p),used=layoutPageObstacles(p,[...same,...other]),step=columnWidth(b,p)+cfg.columnGap
 const xs=Array.from({length:cfg.columns||automaticColumns[project.mode]||2},(_,i)=>a.x+i*step)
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
 if(!same.length)return place(b,safe(p),layoutPageObstacles(p,other),g,vertical)
 let used=layoutPageObstacles(p,[...same,...other]),a=safe(p),best,score
 for(let x of new Set([a.x,...used.flatMap(t=>[t.x,t.x+t.w+g])]))
 for(let y of new Set([a.y,...used.flatMap(t=>[t.y,t.y+t.h+g])])){
 const r={...b,x,y}
 if(outside(r,a)||used.some(t=>hit(t,r,g)))continue
 const box=bounds([...same,r])
 if(other.some(t=>hit(t,box,g)))continue
 let cost=box.w*box.h+(vertical?x:y)
 if(!best||cost<score){best=r;score=cost}
 }
 return best
}


 return Object.freeze({clamp,fit,shrinkBox,columnWidth,sectionPlace})
}
