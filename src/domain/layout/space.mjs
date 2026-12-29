import {safe,targetCount} from '../document/queries.mjs'
import {layoutUnionArea,layoutLargestFree} from '../geometry/rectangles.mjs'
import {sum} from './policy.mjs'

export function folio(project,p){
 let v=project.numbers,i=project.pages.indexOf(p)
 if(!v?.enabled||v.skip&&!i||v.omit&&i>=targetCount(project))return null
 let n=i+v.start-Number(v.skip),total=(v.omit?targetCount(project):project.pages.length)+v.start-1-Number(v.skip)
 let text=({'1':String(n),'1/4':n+'/'+total,'Page 1':'Page '+n,'Page 1 of 4':'Page '+n+' of '+total})[v.format]
 let a=safe(project,p),right=v.corner.includes('right')!==!!(v.alternate&&i%2),bottom=v.corner.includes('Bottom')
 let w=Math.ceil(text.length*v.size*.9)+3,h=Math.ceil(v.size*1.65),gap=v.offset
 let x=right?a.x+a.w-w-gap:a.x+gap,y=bottom?a.y+a.h-h-gap:a.y+gap
 if(v.reserved)y=bottom?a.y+a.h+gap:a.y-h-gap
 return {x,y,w,h,text,right}
}
export function layoutDrawingObstacles(page,measureLabel){
 const result=[]
 for(const d of page.ink||[]){
   if(d.behind||!d.points?.length)continue
   const pad=Math.max(.5,Math.abs(d.weight||0)/2),points=d.points
   function add(list,extra=pad){
     const x=Math.min(...list.map(p=>p[0]))-extra,y=Math.min(...list.map(p=>p[1]))-extra
     result.push({x,y,w:Math.max(...list.map(p=>p[0]))+extra-x,h:Math.max(...list.map(p=>p[1]))+extra-y,kind:'drawing',drawingId:d.id})
   }
   if(d.kind==='Label'){
     const [x,y]=points[0],size=(d.weight||0)+11,m=measureLabel(d.label||'',size)
     const left=Math.max(0,m.actualBoundingBoxLeft||0)
     result.push({x:x-left-pad,y:y-size-pad,w:left+Math.max(m.width,m.actualBoundingBoxRight||0)+2*pad,h:size*1.3+2*pad,kind:'drawing',drawingId:d.id})
   }else if(d.kind==='Rectangle')add([points[0],points.at(-1)])
   else {
     if(points.length===1)add(points)
     for(let i=1;i<points.length;i++)add([points[i-1],points[i]])
     if(d.kind==='Arrow')add([points.at(-1)],pad+13)
   }
 }
 return result
}
export function layoutPageObstacles(project,page,items=[],measureLabel){
 const f=folio(project,page)
 return [...items,...layoutDrawingObstacles(page,measureLabel),...(f&&!project.numbers.reserved?[{...f,kind:'folio'}]:[])]
}
export function layoutPageSpace(project,page,{largest=false,rendered=false}={},measureLabel,renderRects){
 const area=safe(project,page),blocked=layoutPageObstacles(project,page,page.boxes,measureLabel),usable=area.w*area.h
 const boxed=layoutUnionArea(page.boxes,area),occupied=layoutUnionArea(blocked,area)
 const result={area,usable,boxed,occupied,free:Math.max(0,usable-occupied)}
 if(largest)result.largestFree=layoutLargestFree(area,blocked)
 if(rendered)result.content=layoutUnionArea(renderRects(page),area)
 return result
}
export function layoutDocumentSpace(project,pages=project.pages,options={},measureLabel,renderRects){
 const byPage=pages.map(p=>({id:p.id,...layoutPageSpace(project,p,options,measureLabel,renderRects)}))
 const result={byPage,allocated:pages.length,used:pages.filter(p=>p.boxes.length||p.ink?.length).length}
 for(const k of ['usable','boxed','occupied','free',...(options.rendered?['content']:[])])result[k]=sum(byPage.map(p=>p[k]))
 return result
}

