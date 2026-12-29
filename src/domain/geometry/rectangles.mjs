// Pure, unzoomed CSS pixel geometry. Keep the established tolerances and
// deterministic tie-breaking: this extraction is not an algorithm change.
export const layoutHit=(a,b,g=0)=>{
 const gx=typeof g==='number'?g:g.x??0,gy=typeof g==='number'?g:g.y??0
 return a.x<b.x+b.w+gx-.01&&b.x<a.x+a.w+gx-.01&&a.y<b.y+b.h+gy-.01&&b.y<a.y+a.h+gy-.01
}
export const layoutOutside=(o,a)=>o.x<a.x-.05||o.y<a.y-.05||o.x+o.w>a.x+a.w+.05||o.y+o.h>a.y+a.h+.05
export const layoutFits=(r,a,obstacles=[],gap=0)=>!layoutOutside(r,a)&&!obstacles.some(t=>layoutHit(r,t,gap))

export function layoutClip(r,a){
 const x=Math.max(r.x,a.x),y=Math.max(r.y,a.y),right=Math.min(r.x+r.w,a.x+a.w),bottom=Math.min(r.y+r.h,a.y+a.h)
 return right>x&&bottom>y?{x,y,w:right-x,h:bottom-y}:null
}

export function layoutUnionArea(rectangles,area){
 const rects=rectangles.map(r=>layoutClip(r,area)).filter(Boolean),events=[]
 rects.forEach((r,i)=>events.push([r.x,i,1],[r.x+r.w,i,-1]))
 events.sort((a,b)=>a[0]-b[0])
 const active=new Set();let total=0,last=area.x
 for(const [x,i,kind] of events){
   if(x>last&&active.size){
     let length=0,end=-Infinity
     for(const r of [...active].map(j=>rects[j]).sort((a,b)=>a.y-b.y)){
       length+=Math.max(0,r.y+r.h-Math.max(end,r.y))
       end=Math.max(end,r.y+r.h)
     }
     total+=(x-last)*length
   }
   kind===1?active.add(i):active.delete(i);last=x
 }
 return Math.min(area.w*area.h,Math.max(0,total))
}

// Largest empty axis-aligned rectangle using compressed rows and a weighted
// histogram. Exact for rectangular obstacles; memory is linear.
export function layoutLargestFree(area,rectangles){
 const rects=rectangles.map(r=>layoutClip(r,area)).filter(Boolean)
 const xs=[...new Set([area.x,area.x+area.w,...rects.flatMap(r=>[r.x,r.x+r.w])])].sort((a,b)=>a-b)
 const ys=[...new Set([area.y,area.y+area.h,...rects.flatMap(r=>[r.y,r.y+r.h])])].sort((a,b)=>a-b)
 const xi=new Map(xs.map((x,i)=>[x,i])),yi=new Map(ys.map((y,i)=>[y,i]))
 const events=ys.map(()=>[])
 for(const r of rects){
   const l=xi.get(r.x),rgt=xi.get(r.x+r.w)
   events[yi.get(r.y)].push([l,rgt,1]);events[yi.get(r.y+r.h)].push([l,rgt,-1])
 }
 const delta=new Int32Array(xs.length),heights=new Float64Array(xs.length-1)
 let best={x:area.x,y:area.y,w:0,h:0}
 for(let row=0;row<ys.length-1;row++){
   for(const [l,r,sign] of events[row]){delta[l]+=sign;delta[r]-=sign}
   let cover=0
   for(let col=0;col<heights.length;col++){cover+=delta[col];heights[col]=cover?0:heights[col]+ys[row+1]-ys[row]}
   const stack=[]
   for(let col=0;col<=heights.length;col++){
     const height=col<heights.length?heights[col]:0
     let start=col
     while(stack.length&&stack.at(-1).height>height){
       const item=stack.pop(),width=xs[col]-xs[item.start];start=item.start
       if(width*item.height>best.w*best.h+.00001)best={x:xs[start],y:ys[row+1]-item.height,w:width,h:item.height}
     }
     if(height>0&&(!stack.length||stack.at(-1).height<height))stack.push({start,height})
   }
 }
 return best
}
