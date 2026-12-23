'use strict'
// Auto-Fit trims the current arrangement, unlike the redistribution in Pack.
// It never enlarges a frame, changes typography, moves a topic anchor or
// crosses a page boundary. Unsafe individual trims are simply left alone.
function* layoutTrimBatch(elements){
 const values=new Map(),host=$('#measure')
 for(let start=0;start<elements.length;start+=60){
   const rows=elements.slice(start,start+60).map(o=>({o,s:style(o),w:o.w,lo:1,hi:Math.ceil(o.w)})),previous=host.style.width
   try{
     host.innerHTML=rows.map(r=>'<div style="width:'+r.w+'px">'+content(r.o,r.s)+'</div>').join('')
     rows.forEach((r,i)=>{
       r.node=host.children[i].firstElementChild;r.initial=readLayoutMeasurement(r.node,r)
       if(r.initial.wide||r.initial.h>r.o.h+1.5||packMedia(r.o)||['table','divider'].includes(r.o.data.type))r.lo=r.hi
     })
     for(let pass=0;pass<16;pass++){
       const active=rows.filter(r=>r.lo<r.hi);if(!active.length)break
       for(const r of active){r.mid=Math.floor((r.lo+r.hi)/2);r.node.style.width=r.mid/r.s.scale+'px'}
       for(const r of active){const measured=readLayoutMeasurement(r.node,{...r,w:r.mid});if(!measured.wide&&measured.h<=r.initial.h)r.hi=r.mid;else r.lo=r.mid+1}
     }
     for(const r of rows){
       if(r.initial.wide||r.initial.h>r.o.h+1.5)continue
       const w=Math.min(r.o.w,r.hi+2);r.node.style.width=w/r.s.scale+'px'
     }
     for(const r of rows){
       if(r.initial.wide||r.initial.h>r.o.h+1.5)continue
       const w=Math.min(r.o.w,r.hi+2),test=readLayoutMeasurement(r.node,{...r,w})
       if(!test.wide&&test.h<=r.o.h+1.5)values.set(r.o.id,{...r.o,w,h:packMedia(r.o)?r.o.h:Math.min(r.o.h,test.h)})
     }
   }finally{host.replaceChildren();host.style.width=previous}
   yield
 }
 return values
}
function fitSlide(list,region,gap){
 for(const [axis,size,cross,span] of [['x','w','y','h'],['y','h','x','w']]){
   for(const e of list.slice().sort((a,b)=>a[axis]-b[axis])){
     const others=list.filter(t=>t!==e)
     const earlier=others.filter(t=>t[axis]<e[axis]&&t[cross]+t[span]>e[cross]&&t[cross]<e[cross]+e[span])
     const edge=Math.max(0,...earlier.map(t=>t[axis]+t[size]+gap)),r={...e,[axis]:Math.min(e[axis],edge)}
     if(layoutFits(r,region,others,0))e[axis]=r[axis]
   }
 }
}
const fitGeometryChanged=(a,b)=>['x','y','w','h'].some(k=>Math.abs(a[k]-b[k])>.001)
function* optimizeFit(scope,opts,warnings,session){
 if(!scope.mutable.length)return 'No unlocked frames to tighten.'
 const candidates=scope.items.length?scope.mutable:scope.mutable.flatMap(b=>b.elements)
 const trims=yield* layoutTrimBatch(candidates),changes=[]
 if(scope.items.length){
   for(const e of scope.mutable){
     const r=trims.get(e.id),region=area(e),others=siblings(e).filter(t=>t!==e)
     if(r&&fitGeometryChanged(e,r)&&layoutFits(r,region,others,0)){Object.assign(e,r,{fitted:true});changes.push(e.id)}
     yield
   }
 }else{
   const context=packContext(scope,opts,warnings)
   for(const b of scope.mutable){
     const page=parent(b),i=scope.pages.indexOf(page),s=style(b),region=room(b),list=b.elements.map(e=>({...trims.get(e.id)||e}))
     fitSlide(list,region,s.spacing)
     const inset=2*(s.padding+s.border),right=Math.max(12,...list.map(e=>e.x+e.w)),rule=context.rules.get(b.id)[i]
     if(!rule)continue
     const w=rule.strict||rule.manual!==null?b.w:Math.min(b.w,right+inset),widths=[w,b.w],requests=[...new Set(widths)].map(w=>({o:b,s,w:w-2*s.border,head:true}))
     yield* measureBatch(requests,session)
     for(const title of requests){
       const width=title.w+2*s.border,h=title.h+inset+Math.max(4,...list.map(e=>e.y+e.h)),r={...b,w:width,h,elements:list}
       const inner={x:0,y:0,w:width-inset,h:h-title.h-inset}
       if(h>b.h+.001||width>b.w+.001||!list.every((e,j)=>layoutFits(e,inner,list.filter((_,k)=>j!==k),0)))continue
       if(!packFits(context,r,i,layoutPageObstacles(page,page.boxes.filter(t=>t!==b))))continue
       if(!fitGeometryChanged(b,r)&&!list.some((e,j)=>fitGeometryChanged(e,b.elements[j])))break
       r.fitted=true;Object.assign(b,r);changes.push(b.id);break
     }
     yield
   }
 }
 return changes.length?'Tightened '+changes.length+' selected frame'+(changes.length===1?'':'s')+' without changing type sizes or topic anchors.':'No smaller safe frame found. Existing positions and type sizes preserved.'
}
