'use strict'
// Phase 1: shared geometry, renderer measurement, and proposal invariants.
// Coordinates are unzoomed CSS pixels; nothing in this module writes to a project.
const layoutHit=(a,b,g=0)=>{
 const gx=typeof g==='number'?g:g.x??0,gy=typeof g==='number'?g:g.y??0
 return a.x<b.x+b.w+gx-.01&&b.x<a.x+a.w+gx-.01&&a.y<b.y+b.h+gy-.01&&b.y<a.y+a.h+gy-.01
}
const layoutOutside=(o,a)=>o.x<a.x-.05||o.y<a.y-.05||o.x+o.w>a.x+a.w+.05||o.y+o.h>a.y+a.h+.05
const layoutFits=(r,a,obstacles=[],gap=0)=>!layoutOutside(r,a)&&!obstacles.some(t=>layoutHit(r,t,gap))
function layoutClip(r,a){
 const x=Math.max(r.x,a.x),y=Math.max(r.y,a.y),right=Math.min(r.x+r.w,a.x+a.w),bottom=Math.min(r.y+r.h,a.y+a.h)
 return right>x&&bottom>y?{x,y,w:right-x,h:bottom-y}:null
}
function layoutUnionArea(rectangles,area){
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
// Largest empty axis-aligned rectangle using coordinate-compressed rows and a
// weighted histogram. Exact for rectangular obstacles; memory is linear.
function layoutLargestFree(area,rectangles){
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
// Foreground ink reserves its painted region conservatively. Behind-topic
// drawings explicitly allow overlap; never move or resize either kind here.
function layoutDrawingObstacles(page){
 const result=[]
 for(const d of page.ink||[]){
   if(d.behind||!d.points?.length)continue
   const pad=Math.max(.5,Math.abs(d.weight||0)/2),points=d.points
   function add(list,extra=pad){
     const x=Math.min(...list.map(p=>p[0]))-extra,y=Math.min(...list.map(p=>p[1]))-extra
     result.push({x,y,w:Math.max(...list.map(p=>p[0]))+extra-x,h:Math.max(...list.map(p=>p[1]))+extra-y,kind:'drawing',drawingId:d.id})
   }
   if(d.kind==='Label'){
     const [x,y]=points[0],size=(d.weight||0)+11,ctx=document.createElement('canvas').getContext('2d')
     ctx.font=size+'px "Segoe UI", sans-serif'
     const m=ctx.measureText(d.label||'')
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
function layoutPageObstacles(page,items=[]){
 const f=folio(page)
 return [...items,...layoutDrawingObstacles(page),...(f&&!doc.numbers.reserved?[{...f,kind:'folio'}]:[])]
}
function layoutPageSpace(page,{largest=false,rendered=false}={}){
 const area=safe(page),blocked=layoutPageObstacles(page,page.boxes),usable=area.w*area.h
 const boxed=layoutUnionArea(page.boxes,area),occupied=layoutUnionArea(blocked,area)
 const result={area,usable,boxed,occupied,free:Math.max(0,usable-occupied)}
 if(largest)result.largestFree=layoutLargestFree(area,blocked)
 if(rendered)result.content=layoutUnionArea(layoutRenderedRects(page),area)
 return result
}
function layoutRenderedRects(page,root=node(page),scale=zoom){
 if(!root)return []
 const origin=root.getBoundingClientRect(),out=[]
 const rect=r=>({x:(r.left-origin.left)/scale,y:(r.top-origin.top)/scale,w:r.width/scale,h:r.height/scale})
 for(const b of page.boxes){
   const boxNode=$('[data-id="'+b.id+'"]',root);if(!boxNode)continue
   for(const c of all('.head,.content',boxNode)){
     const limit=rect((c.closest('.el')||boxNode).getBoundingClientRect())
     const add=r=>{const clipped=layoutClip(rect(r),limit),inside=clipped&&layoutClip(clipped,rect(boxNode.getBoundingClientRect()));if(inside)out.push(inside)}
     const walker=document.createTreeWalker(c,NodeFilter.SHOW_TEXT),range=document.createRange()
     let t;while(t=walker.nextNode())if(t.textContent.trim()&&!t.parentElement.closest('.katex,svg')){
       range.selectNodeContents(t);for(const r of range.getClientRects())add(r)
     }
     for(const n of all('.katex,img,svg.plot',c))add(n.getBoundingClientRect())
   }
 }
 return out
}
function layoutDocumentSpace(pages=doc.pages,options={}){
 const byPage=pages.map(p=>({id:p.id,...layoutPageSpace(p,options)}))
 const result={byPage,allocated:pages.length,used:pages.filter(p=>p.boxes.length||p.ink?.length).length}
 for(const k of ['usable','boxed','occupied','free',...(options.rendered?['content']:[])])result[k]=sum(byPage.map(p=>p[k]))
 return result
}

// Cache only within one layout search. Keys include content and all renderer
// inputs, not just IDs, so candidate typography and table widths cannot alias.
function layoutStable(value){
 if(Array.isArray(value))return value.map(layoutStable)
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,layoutStable(value[k])]))
 return value
}
const layoutKey=value=>JSON.stringify(layoutStable(value))
function layoutMeasurementKey(r,session){
 const o=r.o
 // Key data independently of the native identity. Only immutable automatic
 // searches may memoize a data object's encoding by reference; direct callers
 // still see in-place edits. Cache keys describe effective renderer inputs,
 // not the way local overrides and document adjustments happen to encode them.
 let dataKey
 if(!r.head){
   const memo=session?.immutableData?session.dataKeys.get(o.data):undefined
   if(memo!==undefined)dataKey=memo
   else{
     dataKey='data:'+layoutKey(layoutWithout(o.data,'id'))
     if(session){if(!session.contentKeys.has(dataKey))session.contentKeys.set(dataKey,session.contentKeys.size);dataKey=session.contentKeys.get(dataKey)}
     if(session?.immutableData)session.dataKeys.set(o.data,dataKey)
   }
 }
 const payload=layoutKey(r.head?
   [groupLabel(o),o.sectionTitle,o.section,o.foundation]:
   [dataKey,o.boxed,o.imageMode,o.frame])
 // Intern large embedded assets only once per search, rather than including
 // their entire data URL in every width/type-size cache key.
 let key=payload
 if(session){if(!session.contentKeys.has(payload))session.contentKeys.set(payload,session.contentKeys.size);key=session.contentKeys.get(payload)}
 const s=printed(o,r.s)
 if(r.head){if(o.foundation)s.heading+=1.5;return layoutKey(['head',r.w,s.font,s.heading,s.header,s.ink,key])}
 if(o.role==='main'&&o.style.formula===undefined)s.formula+=1.5
 return layoutKey(['content',r.w,s.font,s.body,s.heading,s.formula,s.line,s.align,s.scale,s.ink,s.names,s.paragraph,s.cell,s.graphColor,key])
}
function createLayoutMeasurements(immutableData=false){
 return {cache:new Map(),contentKeys:new Map(),dataKeys:new WeakMap(),markup:new Map(),immutableData,requests:0,hits:0,measured:0,batches:0,markupHits:0,rendered:0}
}
function layoutMeasurementMarkup(r,session){
 // KaTeX/typesetting is independent of the proposed CSS width except for
 // graphs, which explicitly generate their SVG from that width. Reuse the
 // identical renderer markup with its measurement width substituted, then
 // still let the browser measure every distinct width.
 if(!session.immutableData||r.o.data?.type==='graph'){session.rendered++;return r.head?head(r.o,r.s):content({...r.o,w:r.w},r.s)}
 const key=layoutMeasurementKey({...r,w:0},session)
 let html=session.markup.get(key)
 if(html!==undefined)session.markupHits++
 else{
   html=r.head?head(r.o,r.s):content({...r.o,w:0},r.s);session.rendered++
   if(html.length<200000){if(session.markup.size>=3000)session.markup.delete(session.markup.keys().next().value);session.markup.set(key,html)}
 }
 return r.head?html:html.replace('width:0px;transform:scale(','width:'+r.w/r.s.scale+'px;transform:scale(')
}
function readLayoutMeasurement(c,r){
 const h=Math.ceil(c.getBoundingClientRect().height)+(r.head?0:1)
 const widthOverflow=!r.head&&(c.scrollWidth*r.s.scale>r.w+1||all('td,th',c).some(t=>t.scrollWidth>t.clientWidth+1))
 const formulaOverflow=!r.head&&all('.katex',c).some(m=>m.getBoundingClientRect().width>r.w+1)
 const invalid=!r.head&&!!($('.bad',c)||all('img',c).some(i=>i.complete&&!i.naturalWidth))
 return {h,widthOverflow,formulaOverflow,invalid,wide:widthOverflow||formulaOverflow||invalid}
}
function* layoutMeasureBatch(requests,session=createLayoutMeasurements(),batchSize=80){
 const host=$('#measure')
 for(let i=0;i<requests.length;i+=batchSize){
   const pending=new Map(),chunk=requests.slice(i,i+batchSize)
   for(const r of chunk){
     session.requests++
     const key=layoutMeasurementKey(r,session),cached=session.cache.get(key)
     if(cached){session.hits++;Object.assign(r,cached);continue}
     if(pending.has(key)){session.hits++;pending.get(key).push(r)}
     else pending.set(key,[r])
   }
   if(pending.size){
     const entries=[...pending],previousWidth=host.style.width
     try{
       host.innerHTML=entries.map(([,list])=>{const r=list[0];return '<div style="width:'+r.w+'px">'+layoutMeasurementMarkup(r,session)+'</div>'}).join('')
       const nodes=[...host.children];session.batches++
       entries.forEach(([key,list],j)=>{
         const result=readLayoutMeasurement(nodes[j].firstElementChild,list[0])
         if(session.cache.size>=12000)session.cache.delete(session.cache.keys().next().value)
         session.cache.set(key,result);session.measured++
         list.forEach(r=>Object.assign(r,result))
       })
     }finally{host.replaceChildren();host.style.width=previousWidth}
   }
   yield
 }
}
function layoutMeasureOne(o,s,head=false,width=o.w){
 const r={o,s,w:width,head}
 for(const _ of layoutMeasureBatch([r])){}
 return r
}

// Index the actual native hierarchy. Logical groups do not grant permission to
// edit unrelated boxes. Capture effective styles independently of global doc.
function layoutIndex(project){
 const records=new Map()
 for(const p of project.pages){
   const ps={...project.style,...p.style}
   records.set(p.id,{o:p,kind:'page',page:p,parent:null,s:ps,locked:!!p.locked})
   for(const b of p.boxes){
     const bs={...ps,...b.style}
     records.set(b.id,{o:b,kind:'box',page:p,parent:p,s:bs,locked:!!(p.locked||b.locked)})
     for(const e of b.elements)records.set(e.id,{o:e,kind:'element',page:p,parent:b,s:{...bs,...e.style},locked:!!(p.locked||b.locked||e.locked)})
   }
 }
 return records
}
function layoutPermissions(record){
 const o=record.o,locked=record.locked
 return {locked,move:!locked&&!o.manual&&!o.positionLock,resize:!locked&&!o.manual&&!o.sizeLock,format:!locked&&!o.manual}
}
function layoutPrintedPoints(record,project){
 const {o,s,kind}=record,a=o.frozenType||project.adjustments||{text:0,formula:0},scale=kind==='element'?s.scale:1
 return [Math.max(.1,s.body+a.text/scale)*scale,Math.max(.1,s.formula+a.formula/scale)*scale+(kind==='element'&&o.role==='main'&&o.style.formula===undefined?1.5*scale:0),Math.max(.1,s.heading+a.text/scale)*scale+(kind==='box'&&o.foundation?1.5:0)]
}
// Physical sizes of fields that actually print. A main equation or foundation
// heading has a renderer bonus; unused style fields are not minimum-size blockers.
function layoutTypeChannels(record,project){
 const {o,s,kind}=record,p=layoutPrintedPoints(record,project)
 const channel=(key,i)=>({key,category:key==='formula'?'formula':'text',points:p[i]})
 if(kind==='box')return [channel('heading',2)]
 if(kind!=='element'||o.data.type==='divider')return []
 const d=o.data,list=[],name=!!d.name&&(d.type!=='formula'||s.names)
 const strings=Object.entries(d).filter(([k])=>!['id','src','latex'].includes(k)).map(([,v])=>String(v))
 const math=d.type==='formula'||strings.some(v=>/\$[^$\n]+\$/.test(v))
 const text=d.type==='formula'?name||d.description||d.variables||d.conditions:
   ['image','diagram'].includes(d.type)?name||d.caption:d.type==='subheading'?name:true
 if(text)list.push(channel('body',0))
 if(d.type==='subheading')list.push(channel('heading',2))
 if(math)list.push(channel('formula',1))
 return list
}
function layoutWithout(o,...keys){return Object.fromEntries(Object.entries(o).filter(([k])=>!keys.includes(k)))}
function layoutContentRecord(o){
 const r=layoutWithout(o,'x','y','w','h','style','elements','fitted')
 if(o.data?.type==='table')r.data=layoutWithout(o.data,'widths')
 return r
}
function layoutContract(source,scope,mode,opts){
 const original=layoutIndex(source),authorized=new Set(scope.idsInScope),pages=new Set(scope.pages.map(p=>p.id))
 const same=(a,b)=>layoutKey(a)===layoutKey(b)
 const require=(ok,reason)=>check(ok,'Unsafe layout proposal: '+reason+'. No changes applied.')
 return {assert(candidate){
   const next=layoutIndex(candidate),cram=mode==='cram'&&scope.global
   require(same(layoutWithout(source,'pages','adjustments','targetPages'),layoutWithout(candidate,'pages','adjustments','targetPages')),'document settings or group metadata changed')
   require((scope.global&&['cram','fill'].includes(mode))||same(source.adjustments,candidate.adjustments),'document-wide typography changed outside its scope')
   require(cram||same(source.targetPages,candidate.targetPages),'page allocation changed')
   require(cram?candidate.pages.length===opts.target:candidate.pages.length===source.pages.length,'unexpected page count')
   require(candidate.pages.every((p,i)=>p.id===source.pages[i]?.id),'page order or identity changed')
   for(const [id,before] of original){
     const after=next.get(id),o=before.o,perms=layoutPermissions(before)
     if(!after){
       require(cram&&before.kind==='page'&&!o.locked&&!o.ink?.length,'content or protected page removed: '+id)
       continue
     }
     require(before.kind===after.kind,'object type changed: '+id)
     if(before.kind==='page'){
       require(same(layoutWithout(o,'boxes'),layoutWithout(after.o,'boxes')),'page metadata or drawings changed: '+id)
       if(!authorized.has(id)&&!pages.has(id)||perms.locked)require(same(o,after.o),'protected page changed: '+id)
       require(same(o.boxes.filter(b=>!authorized.has(b.id)).map(b=>b.id),after.o.boxes.filter(b=>!authorized.has(b.id)).map(b=>b.id)),'unrelated topic order changed: '+id)
       continue
     }
     require(same(layoutContentRecord(o),layoutContentRecord(after.o)),'content or metadata changed: '+id)
     if(['pack','cram','fill','fit','repair'].includes(mode)&&o.data?.type==='table'&&o.data.widths?.length)require(same(o.data.widths,after.o.data.widths),'authored table widths changed: '+id)
     if(['pack','cram','fill','fit','repair'].includes(mode)&&o.data&&['image','diagram','graph'].includes(o.data.type))require(o.w===after.o.w&&after.o.h>=o.h-.001,'protected media dimensions changed: '+id)
     if(before.kind==='box')require(same(o.elements.map(e=>e.id),after.o.elements.map(e=>e.id)),'element order changed: '+id)
     // An element-scoped operation may change a selected child of an otherwise
     // protected box. Validate the box shell here and every child independently.
     if(!authorized.has(id)||perms.locked||o.manual){
       const shell=t=>before.kind==='box'?layoutWithout(t,'elements'):t
       require(same(shell(o),shell(after.o))&&before.parent.id===after.parent.id,'protected or out-of-scope object changed: '+id)
     }
     if(before.kind==='element')require(before.parent.id===after.parent.id,'element changed parent: '+id)
     if(before.page.id!==after.page.id)require(authorized.has(id)&&perms.move&&
       (scope.global||!!opts.group)&&pages.has(after.page.id)&&!after.page.locked,'unauthorized page transfer: '+id)
     if(!perms.move)require(o.x===after.o.x&&o.y===after.o.y&&before.page.id===after.page.id,'position lock changed: '+id)
     if(!perms.resize)require(o.w===after.o.w&&o.h===after.o.h,'size lock changed: '+id)
     if(before.kind==='element'&&(!perms.move||!perms.resize||!authorized.has(id))){
       const parent=next.get(before.parent.id)
       let safeParent=parent&&same(layoutWithout(before.parent,'elements'),layoutWithout(parent.o,'elements'))
       // Overflow repair may grow an unlocked outer frame around a pinned
       // child only if its content origin stays exactly the same. A wider
       // wrapped heading could otherwise move the child on the printed page.
       if(!safeParent&&mode==='repair'&&parent){
         const was=original.get(before.parent.id),a=was.o,b=parent.o
         safeParent=same(layoutWithout(a,'elements','w','h'),layoutWithout(b,'elements','w','h'))&&b.w>=a.w-.001&&b.h>=a.h-.001&&
           (a.w===b.w||layoutMeasureOne(a,was.s,true,a.w-2*was.s.border).h===layoutMeasureOne(b,parent.s,true,b.w-2*parent.s.border).h)
       }
       require(safeParent,'protected element container changed: '+id)
     }
     if(['pack','fit'].includes(mode)||!authorized.has(id)||perms.locked||o.manual)require(same(layoutPrintedPoints(before,source),layoutPrintedPoints(after,candidate)),'protected typography changed: '+id)
     if(mode==='fit'&&authorized.has(id)){
       require(o.w>=after.o.w-.001&&o.h>=after.o.h-.001,'Auto-Fit enlarged a frame: '+id)
       require(before.page.id===after.page.id,'Auto-Fit moved a topic to another page: '+id)
       if(before.kind==='box'||scope.items.length)require(o.x===after.o.x&&o.y===after.o.y,'Auto-Fit changed the selected anchor: '+id)
     }
     if(mode==='repair'&&authorized.has(id)){
       const previous=layoutTypeChannels(before,source),actual=layoutTypeChannels(after,candidate)
       require(previous.length===actual.length,'printed type channels changed: '+id)
       previous.forEach((ch,i)=>{
         const value=actual[i].points
         require(value<=ch.points+.001,'Overflow repair increased type: '+id)
         require(value>=Math.min(ch.points,source.style.minimum)-.001,'Overflow repair crossed minimum type: '+id)
         if(o.frozenType||!perms.move||!perms.resize||before.kind==='box')require(Math.abs(value-ch.points)<.001,'protected type changed: '+id)
       })
       if(before.kind==='box')require(o.x===after.o.x&&o.y===after.o.y&&before.page.id===after.page.id,'Overflow repair moved a topic: '+id)
     }
     if(mode==='cram'&&authorized.has(id)){
       const previous=layoutTypeChannels(before,source),actual=layoutTypeChannels(after,candidate)
       require(previous.length===actual.length,'printed type channels changed: '+id)
       previous.forEach((ch,i)=>{
         const value=actual[i].points
         require(value>=opts.minimum-.001,'type below selected minimum: '+id)
         require(value<=ch.points+.001,'Auto-Cram increased type: '+id)
         if(!opts[ch.category]||o.frozenType||!perms.move||!perms.resize)require(Math.abs(value-ch.points)<.001,'protected type category changed: '+id)
       })
     }
     if(mode==='fill'&&authorized.has(id)){
       const previous=layoutTypeChannels(before,source),actual=layoutTypeChannels(after,candidate)
       require(previous.length===actual.length,'printed type channels changed: '+id)
       previous.forEach((ch,i)=>{
         const value=actual[i].points
         require(value>=ch.points-.001,'Auto-Fill reduced type: '+id)
         require(value<=Math.max(ch.points,fillCeiling(before,source,ch,opts.boost))+.001,'Auto-Fill exceeded the chosen growth cap: '+id)
         if(!opts[ch.category]||o.frozenType||!perms.move||!perms.resize)require(Math.abs(value-ch.points)<.001,'protected type category changed: '+id)
       })
       if(scope.global&&before.kind==='box')require(candidate.pages.indexOf(after.page)<opts.target,'topic outside the requested allocation: '+id)
     }
   }
   for(const id of next.keys())require(original.has(id),'unexpected new object: '+id)
   return true
 }}
}
