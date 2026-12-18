'use strict'
// One invocation owns all measurements and candidate objects. No live object is
// mutated during search. Yield between batches so large sheets remain cancellable.
const pinned=o=>!!(o.locked||fixedGeometry(o))
const anchored=b=>pinned(b)||b.elements.some(pinned)
const fillDefaults={text:true,formula:true,spacing:true,boost:2,goal:98}
function autoOptions(){
 return {gap:0,minimum:doc.style.minimum,target:targetCount(),...fillDefaults}
}
function autoScope(kind=selectionScope().kind,ids=selection){
 const roots=kind==='document'?doc.pages:ids.map(find)
 check(roots.length&&roots.every(Boolean),'Choose an existing target.')
 const items=roots[0].data?roots:[]
 const topics=items.length?[]:roots.flatMap(o=>o.boxes||[o])
 const pages=roots[0].boxes?roots:doc.pages.filter(p=>roots.some(t=>(t.data?parent(parent(t)):parent(t))===p))
 const mutable=items.length?items.filter(e=>!locked(e)&&!fixedGeometry(e)):topics.filter(b=>!locked(b)&&!anchored(b))
 const idsInScope=new Set([...roots,...topics,...topics.flatMap(b=>b.elements)].map(o=>o.id))
 return {kind,roots,items,topics,pages,mutable,idsInScope,global:kind==='document',container:!!roots[0].boxes}
}
function tableChoices(e){
 const d=e.data
 if(d.type!=='table')return [e]
 const rows=[d.headers,...d.rows],n=Math.max(...rows.map(r=>r.length))
 if(n<2)return [e]
 const weights=Array.from({length:n},(_,i)=>Math.sqrt(Math.max(2,...rows.map(r=>String(r[i]??'').length))))
 const widths=weights.map(x=>Math.floor(1000*x/sum(weights))/10)
 return [e,{...e,data:{...d,widths}}]
}
function* measureBatch(requests){
 const host=$('#measure')
 for(let i=0;i<requests.length;i+=80){
 const chunk=requests.slice(i,i+80)
 host.innerHTML=chunk.map(r=>'<div style="width:'+r.w+'px">'+(r.head?head(r.o,r.s):content(r.o,r.s))+'</div>').join('')
 const nodes=[...host.children]
 for(const [j,r] of chunk.entries()){
 const c=nodes[j].firstElementChild
 r.h=Math.ceil(c.getBoundingClientRect().height)+(r.head?0:1)
 r.wide=!r.head&&($('.bad',c)||c.scrollWidth*r.s.scale>r.w+1||all('td,th',c).some(t=>t.scrollWidth>t.clientWidth+1)||
 all('.katex',c).some(m=>m.getBoundingClientRect().width>r.w+1))
 }
 host.replaceChildren()
 yield
 }
}
function typeChange(o,s,delta,opts,global){
 if(!delta||global)return o
 const style={...o.style},scale=o.data?s.scale:1
 for(const k of ['body','heading','formula']){
 const formula=k==='formula'
 if(formula?!opts.formula:!opts.text)continue
 if(!o.data&&k!=='heading'||o.data&&k==='heading'&&o.data.type!=='subheading')continue
 if(formula&&!sizeTargets([o],'formula').length)continue
 const bonus=formula&&o.role==='main'&&o.style.formula===undefined?1.5:0
 const offset=(o.frozenType||adjustment())[formula?'formula':'text']
 const headroom=(doc.style[k]-s[k])*scale+opts.boost-offset
 const amount=delta>0?Math.min(delta,Math.max(0,headroom)):delta
 if(amount)style[k]=s[k]+bonus+amount/scale
 }
 return {...o,style}
}
function typeFloor(o,s,min){
 const p=printed(o,s)
 if(!o.data)return p.heading>=min-.001
 if(o.data.type==='divider')return true
 const d=o.data
 const text=d.type!=='formula'||d.name&&s.names||d.description||d.variables||d.conditions
 const math=d.type==='formula'||Object.values(d).some(x=>String(x).includes('$'))
 return (!text||p[d.type==='subheading'?'heading':'body']*s.scale>=min-.001)&&(!math||p.formula*s.scale>=min-.001)
}
// A job measures a particular width/column combination. Read all geometry
// together, then place the children without consulting the DOM again.
function shapeJob(b,w,cols,s,requests){
 const gap=s.spacing,inner=w-2*(s.border+s.padding),col=(inner-gap*(cols-1))/cols
 if(col<12)return
 const title={o:b,s,w:w-2*s.border,head:true}
 requests.push(title)
 const rows=b.elements.map(e=>{
 const width=cols>1&&['table','image','diagram','graph'].includes(e.data.type)?inner:col
 const variants=tableChoices(e).map(t=>({o:{...t,w:width},w:width,s:{...s,...t.style}}))
 requests.push(...variants)
 return variants
 })
 return ()=>{
 const elements=[],bottom=Array(cols).fill(0)
 for(const choices of rows){
 const best=choices.filter(c=>!c.wide).sort((a,b)=>a.h-b.h)[0]
 if(!best)return
 const span=best.w===inner
 const i=span?0:bottom.indexOf(Math.min(...bottom)),y=span?Math.max(...bottom):bottom[i]
 elements.push({...best.o,x:i*(col+gap),y,h:best.h})
 bottom[i]=y+best.h+gap
 if(span)bottom.fill(bottom[i])
 }
 const h=title.h+2*(s.padding+s.border)+Math.max(4,Math.max(...bottom)-gap)
 return {...b,elements,w,h}
 }
}
function shapeWidths(b,p,mode,scope,dense,options){
 const a=safe(p),cfg=layoutOf(b),col=columnWidth(b,p)
 if(cfg.behavior==='Strict')return [col]
 const limit=scope.container?a.w:Math.min(a.w,a.x+a.w-b.x,mode==='cram'?b.w:Infinity)
 const widths=[b.w]
 if(!dense||mode==='cram'){
 widths.push(col)
 if(cfg.span)widths.push(a.w/3,a.w/2,a.w/4,a.w)
 if(!scope.container)widths.push(limit,b.w*.75)
 }
 return [...new Set(widths)].filter(w=>w<=limit+.01&&w>24)
}
function* alternatives(scope,mode,opts,delta,compact){
 const jobs=new Map(),requests=[],dense=scope.topics.length>70
 for(const orig of scope.mutable){
 const p=parent(orig),s=style(orig)
 let b=typeChange(orig,s,delta,opts,scope.global)
 const changes={...b.style}
 if(compact){
 changes.padding=Math.min(s.padding,1)
 changes.spacing=opts.gap
 }else if(mode==='fill'&&opts.spacing&&orig.elements.length>1){
 changes.spacing=Math.max(s.spacing,Math.min(doc.style.spacing,3))
 }
 b={...b,style:changes,elements:orig.elements.map(e=>{
 const t=typeChange(e,{...s,...e.style},delta,opts,scope.global)
 if(!compact||mode!=='cram')return t
 return {...t,style:{...t.style,cell:Math.min(1,t.style.cell??s.cell),line:Math.min(1.08,t.style.line??s.line),paragraph:0}}
 })}
 const resolved={...s,...changes}
 if(mode==='cram'&&(!typeFloor(b,resolved,opts.minimum)||b.elements.some(e=>!typeFloor(e,{...resolved,...e.style},opts.minimum))))return null
 const variants=[]
 for(const w of shapeWidths(orig,p,mode,scope,dense,opts)){
 const inside=layoutOf(orig).inside
 for(const n of inside?[inside]:w>=270&&b.elements.length>1&&!dense?[1,2]:[1]){
 const job=shapeJob(b,w,n,resolved,requests)
 if(job)variants.push(job)
 }
 }
 jobs.set(orig,variants)
 }
 yield* measureBatch(requests)
 return new Map([...jobs].map(([b,variants])=>[b,variants.map(f=>f()).filter(Boolean).sort((a,b)=>a.w*a.h-b.w*b.h)]))
}

// Keep the current column structure when possible. Never require a valid
// starting arrangement to fit a different grid just to recover internal space.
function inPlace(scope,choices,mode,opts,partial=false){
 const result=new Map()
 let improved=0
 for(const p of scope.pages){
 const area=safe(p),used=obstacles(p,p.boxes.filter(b=>!choices.has(b)))
 const remaining=p.boxes.filter(b=>choices.has(b)).sort((a,b)=>a.y-b.y||a.x-b.x)
 for(const [i,b] of remaining.entries()){
 const later=remaining.slice(i+1)
 let next
 for(const shape of choices.get(b)){
 if(scope.container&&Math.abs(shape.w-b.w)>.01)continue
 if(mode==='pack'&&shape.w*shape.h>b.w*b.h+.1)continue
 let r={...shape,x:b.x,y:b.y}
 if(scope.container&&mode==='pack'){
 const above=used.filter(t=>t.y<b.y&&t.x<r.x+r.w&&r.x<t.x+t.w)
 r.y=Math.min(b.y,Math.max(area.y,...above.map(t=>t.y+t.h+opts.gap)))
 }
 if(mode==='cram'&&!scope.container&&(r.w>b.w+.01||r.h>b.h+.01))continue
 if(outside(r,area)||used.some(t=>hit(t,r))||later.some(t=>hit(t,r)))continue
 next=r;break
 }
 if(!next&&!partial)return
 used.push(next||b)
 if(next){result.set(b,next);improved++}
 }
 }
 if(!improved)return
 return scope.pages.map(p=>p.boxes.map(b=>result.get(b)||b))
}
function orderedUnits(list){
 const groups=new Map()
 for(const b of list){
 const key=b.groupId?'group:'+b.groupId:b.section?'section:'+b.section:b.id
 if(!groups.has(key))groups.set(key,[])
 groups.get(key).push(b)
 }
 return [...groups.values()].sort((a,b)=>(groupFor(a[0])?.order??Infinity)-(groupFor(b[0])?.order??Infinity))
 .map(unit=>unit.sort((a,b)=>Number(!!b.foundation)-Number(!!a.foundation)))
}
// Sweep candidate column starts. Jump to the lower edge of each blocker
// instead of evaluating the Cartesian product of every x/y coordinate.
function placeShape(shapes,p,used,prev,gap,axis,source){
 const a=safe(p),cfg=layoutOf(source),strict=cfg.behavior==='Strict'
 const step=strict?columnWidth(source,p)+cfg.columnGap:0
 const xs=strict?Array.from({length:Math.round((a.w+cfg.columnGap)/step)},(_,i)=>a.x+i*step):
 [...new Set([a.x,...used.map(t=>t.x+t.w+gap)])].sort((x,y)=>x-y)
 let best,score=Infinity
 for(const shape of shapes)for(const x of xs){
 if(x+shape.w>a.x+a.w+.01)continue
 const r={...shape,x,y:prev?prev.y: a.y}
 if(prev&&x<prev.x-.01)r.y=prev.y+prev.h+gap
 for(const t of used){
 if(hit(t,r,gap))r.y=t.y+t.h+gap
 }
 if(outside(r,a))continue
 const value=axis==='Vertical'?(x-a.x)*a.h+r.y+r.h:
 (r.y-a.y)*a.w+(x-a.x)+r.h*r.w*.65
 if(value<score){best=r;score=value}
 }
 return best
}
function distribute(scope,choices,mode,opts,axis){
 const pages=scope.pages.slice(0,scope.global&&mode!=='pack'?opts.target:scope.pages.length)
 const bins=pages.map(p=>p.boxes.filter(b=>!choices.has(b)))
 const units=orderedUnits(scope.topics)
 for(const group of units){
 const pinnedTo=group.filter(b=>!choices.has(b)).map(parent)
 const members=group.filter(b=>choices.has(b))
 if(!members.length)continue
 const pref=groupFor(group[0])?.preferredPage||group[0].meta?.preferredPage
 const order=pages.map((_,i)=>i).sort((i,j)=>Number(j+1===pref)-Number(i+1===pref)||
 (mode==='fill'?Number(pages[j]===parent(group[0]))-Number(pages[i]===parent(group[0])):0))
 function allocate(unit){
 for(const i of order){
 const p=pages[i]
 if(p.locked||pinnedTo.some(t=>t!==p)||unit.some(b=>parent(b)!==p&&
 (JSON.stringify(style(p))!==JSON.stringify(style(parent(b)))||JSON.stringify(p.layout)!==JSON.stringify(parent(b).layout))))continue
 const placed=[],used=obstacles(p,bins[i]).slice()
 let prev=group.find(b=>b.foundation&&!choices.has(b))
 for(const b of unit){
 used.sort((a,b)=>a.y-b.y)
 const r=placeShape(choices.get(b),p,used,prev,opts.gap,layoutOf(p).order==='Auto'?axis:layoutOf(p).order,b)
 if(!r)break
 placed.push(r);used.push(r);prev=r
 }
 if(placed.length===unit.length){bins[i].push(...placed);return true}
 }
 return false
 }
 if(!allocate(members)){
 if(mode!=='cram'||pinnedTo.length||members.length===1)return
 for(const b of members)if(!allocate([b]))return
 }
 }
 return bins
}
function footprint(bins){
 return sum(bins.map(list=>list.length?sum(list.map(b=>b.h*b.w))+.2*bounds(list).h*bounds(list).w:0))
}
function* solveElements(scope,mode,opts,delta){
 const requests=[],jobs=new Map()
 for(const e of scope.mutable){
 const a=area(e),s=style(e),t=typeChange(e,s,delta,opts,false)
 const st={...s,...t.style}
 if(mode==='cram'&&!typeFloor(t,st,opts.minimum))return
 const limit=mode==='cram'?Math.min(e.w,a.w-e.x):a.w-e.x
 const widths=mode==='cram'?[limit]:[e.w,e.w*.75,e.w*.5,e.w*.33,limit]
 const list=[]
 for(const w of new Set(widths))for(const o of tableChoices(t)){
 if(w<8||w>limit+.01)continue
 const r={o:{...o,w},s:st,w};requests.push(r);list.push(r)
 }
 jobs.set(e,list)
 }
 yield* measureBatch(requests)
 const replacements=new Map()
 for(const [e,variants] of jobs){
 const a=area(e),other=parent(e).elements.filter(t=>t!==e).map(t=>replacements.get(t)||t)
 const result=variants.filter(r=>!r.wide).map(r=>{
 const item={...r.o,h:r.h}
 if(mode==='pack'&&(other.some(t=>hit(item,t))||outside(item,a)))return place(item,a,other,opts.gap)||item
 return item
 }).filter(r=>
 !outside(r,a)&&!other.some(t=>hit(r,t))&&(mode!=='cram'||r.h<=e.h+.01))
 .sort((a,b)=>a.h*a.w-b.h*b.w)[0]
 if(!result||mode==='pack'&&result.w*result.h>e.w*e.h+.1&&!outside(e,a)&&!other.some(t=>hit(t,e)))return
 replacements.set(e,result)
 }
 for(const [e,r] of replacements)Object.assign(e,r)
 return true
}

function problems(scope,warnings){
 return warnings.filter(([id,m])=>scope.idsInScope.has(id)&&!['Small heading','Below minimum font','Empty topic'].includes(m))
}
function* searchLayout(scope,mode,opts,warnings){
 const {global,items,mutable,topics,pages}=scope
 check(mutable.length,'No movable content here. Check locks and manual layout.')
 const dense=topics.length>70,initial=pages.map(p=>p.boxes)
 const target=global?opts.target:pages.length
 const overflow=global?pages.slice(target):[]
 const invalid=problems(scope,warnings)
 for(const t of scope.roots)if(!t.boxes&&siblings(t).some(u=>u!==t&&hit(t,u)))invalid.push([t.id,'Overlap'])
 if(mode==='cram'){
 check(!overflow.some(p=>p.locked||p.ink?.length||p.boxes.some(anchored)),'Locked content or drawings are outside the requested pages. Keep those pages or move the content first.')
 const fixed=topics.filter(b=>!mutable.includes(b))
 check(!fixed.some(b=>!typeFloor(b,style(b),opts.minimum)||b.elements.some(e=>!typeFloor(e,style(e),opts.minimum))),'Locked type is below the chosen minimum.')
 if(!invalid.length&&!overflow.some(p=>p.boxes.length)&&mutable.every(o=>typeFloor(o,style(o),opts.minimum)&&
 (!o.elements||o.elements.every(e=>typeFloor(e,style(e),opts.minimum))))){
 if(global){doc.pages.length=target;delete doc.targetPages}
 return 'Already fits the requested bounds. No compression needed.'
 }
 }
 if(mode==='fill'){
 check(!overflow.some(p=>p.boxes.length||p.ink?.length),'Content is outside the allocation. Run Auto-Cram first.')
 if(scope.container&&sum(topics.map(b=>b.w*b.h))>=opts.goal/100*sum(pages.slice(0,target).map(p=>safe(p).w*safe(p).h))&&!invalid.length)
 return 'The utilization target is already reached.'
 }
 const baselinePresent=!!doc.adjustments,baseline=adjustment(),uniform=global&&mutable.length===topics.length
 const areaBefore=footprint(initial)
 function* attempt(delta,compact,partial=false){
 if(uniform&&delta){
 doc.adjustments={...baseline}
 for(const k of ['text','formula'])if(opts[k]){
 // Each category can grow independently without reducing a manual override.
 const step=delta>0?Math.min(delta,Math.max(0,opts.boost-baseline[k])):delta
 doc.adjustments[k]=tenth(baseline[k]+step)
 }
 }
 if(items.length)return yield* solveElements(scope,mode,opts,delta)
 const shapes=yield* alternatives(scope,mode,opts,delta,compact)
 if(!shapes)return
 let bins
 if(!overflow.some(p=>p.boxes.length)||mode==='pack')bins=inPlace(scope,shapes,mode,opts,partial)
 if((scope.container||opts.group)&&(!bins||mode==='pack'&&!dense)){
 for(const axis of ['Horizontal','Vertical']){
 const candidate=distribute(scope,shapes,mode,opts,axis)
 if(candidate&&(!bins||opts.group||footprint(candidate)<=footprint(bins)))bins=candidate
 if(bins&&mode!=='pack')break
 }
 }
 if(!bins)return
 if(mode==='pack'&&!opts.group&&!invalid.length&&footprint(bins)>areaBefore+.01)return
 bins.forEach((list,i)=>pages[i].boxes=list)
 if(mode==='cram'&&global){doc.pages.length=target;delete doc.targetPages}
 return true
 }
 if(mode==='pack'){
 // Keep already valid shapes that cannot be further tightened.
 if(yield* attempt(0,true,!invalid.length))return 'Packed within the selection. Type sizes preserved.'
 check(!invalid.length,'No collision-free arrangement at the current type size. Check wide equations, column settings and fixed objects.')
 return 'No smaller safe arrangement found at these type sizes.'
 }
 if(mode==='fill'){
 const start=uniform?Math.min(...['text','formula'].filter(k=>opts[k]).map(k=>baseline[k])):0
 const available=tenth(Math.max(0,opts.boost-start))
 if(available>0){
 for(const delta of new Set(dense?[Math.min(.3,available),.1]:[available,tenth(available/2),.1])){
 if(delta>0&&(yield* attempt(delta,false)))return 'Expanded within the current allocation.'
 }
 }
 if(uniform&&available>0){if(baselinePresent)doc.adjustments=baseline;else delete doc.adjustments}
 if(uniform&&!items.length&&!invalid.length&&available>0){
 // Independent boxes can improve even when a single tight box blocks global growth.
 const local={...scope,global:false}
 const variants=yield* alternatives(local,mode,opts,Math.min(available,.5),false)
 const bins=inPlace(scope,variants,mode,opts,true)
 if(bins){bins.forEach((list,i)=>pages[i].boxes=list);return 'Expanded individual topics where space permitted.'}
 }
 check(!invalid.length,'Resolve existing overflow or collisions before expanding.')
 return available?'No safe expansion found within these bounds.':'The selected size limit is already reached.'
 }
 if(yield* attempt(0,false))return 'Fit by rearranging content at the original sizes.'
 if(yield* attempt(0,true))return 'Fit by tightening spacing at the original sizes.'
 const maxReduction=Math.max(0,Math.min(...mutable.flatMap(b=>b.elements?[printed(b,style(b)).heading,...b.elements.map(smallestType)]:[smallestType(b)]))-opts.minimum)
 const limit=Math.floor(Math.min(maxReduction,20)*10+.001)
 if(opts.text||opts.formula){
 const step=Math.max(1,Math.ceil(limit/6))
 for(let i=step;i<limit+step&&limit;i+=step){
 const delta=-Math.min(i,limit)/10
 if(yield* attempt(delta,true))return 'Fit with up to '+(-delta)+' pt reduction. Minimum '+opts.minimum+' pt.'
 }
 }
 throw Error('No safe fit found within '+(global?target+' pages':'this selection')+' at the '+opts.minimum+' pt minimum. '+(overflow.length?overflow.length+' page(s) beyond target. ':'')+' Check wide equations, fixed objects and column restrictions. No changes applied.')
}
function validateAutomatic(scope,mode,opts){
 const warnings=validate()
 const failures=problems(scope,warnings)
 for(const t of scope.roots)if(!t.boxes){
 const moved=find(t.id)
 if(siblings(moved).some(u=>u!==moved&&hit(moved,u)))failures.push([t.id,'Overlap'])
 }
 check(!failures.length,'Cannot apply this layout: '+failures[0]?.[1]+'. Check available space and locked content.')
 if(mode==='cram')check(!warnings.some(([id,w])=>scope.idsInScope.has(id)&&['Small heading','Below minimum font'].includes(w)),'The rendered type would fall below the document minimum.')
 return warnings
}
function runDocumentTool(mode,options={}){
 const before=doc
 try{
 doc=copy(before)
 const opts={...autoOptions(),...options},scope=autoScope('document',[])
 const run=searchLayout(scope,mode,opts,validate())
 while(!run.next().done){}
 draw();validateAutomatic(scope,mode,opts)
 }catch(error){doc=before;draw();throw error}
}
function autoFill(options){runDocumentTool('fill',options)}
function cram(){runDocumentTool('cram',{gap:0})}

let autoPreferences={},lastResult=''
function toolSettings(mode){
 const scope=selectionScope(),config={...autoOptions(),...autoPreferences}
 config.minimum=Math.max(doc.style.minimum,config.minimum)
 config.target=targetCount()
 const fill=mode==='fill',global=scope.kind==='document'
 show(fill?'Auto-Fill':'Packing and fit limits','<p id=autoTarget></p>'+
 (fill?field('Increase text',config.text,'text')+field('Increase formulas',config.formula,'formula')+
 field('Maximum increase over baseline (pt)',config.boost,'boost')+
 (['page','document'].includes(scope.kind)?field('Stop at utilization (%)',config.goal,'goal'):'')+
 (!scope.targets[0]?.data?field('Restore comfortable element spacing',config.spacing,'spacing'):''):
 (!scope.targets[0]?.data?field('Pack and Cram gap (px)',config.gap,'gap'):'')+
 '<h3>Auto-Cram</h3>'+(global?field('Target pages for this preview',config.target,'target'):'<p>Fit inside the selected bounds only.</p>')+
 field('Minimum type (pt)',config.minimum,'minimum')+'<small>Document minimum: '+doc.style.minimum+' pt. Change it under Styles in document mode.</small>'+
 field('Allow smaller type',autoPreferences.shrink??true,'shrink'))+
 '<p id=autoError role=status></p><div class=row>'+(fill?btn('Preview Auto-Fill','Preview fill','primary'):btn('Preview Auto-Cram','Preview cram','primary')+btn('Save spacing and type limits','Save limits'))+btn('Cancel','Close')+'</div>')
 $('#autoTarget').textContent=scope.label+' · '+(global?targetCount()+' allocated pages':'Only this selection will change')
}
function readLimits(mode){
 const v=values()
 const problem=msg=>{$('#autoError').textContent=msg}
 if(all('input[type=number]',modal).some(n=>!n.value||!Number.isFinite(+n.value)))return problem('Enter a number for each limit.')
 if(mode==='fill'){
 if(!v.text&&!v.formula)return problem('Choose text or formulas to expand.')
 if(v.boost<.1||v.boost>12||v.goal<1||v.goal>100)return problem('Use 0.1–12 pt and 1–100% utilization.')
 }else{
 if(v.gap<0||v.gap>24||v.minimum<doc.style.minimum||v.minimum>100)return problem('Use 0–24 px gaps and at least the document minimum.')
 if('target' in v&&(!Number.isInteger(v.target)||v.target<1||v.target>doc.pages.length))return problem('Choose a whole page count within the existing document.')
 }
 const {target,...prefs}=v
 autoPreferences={...autoPreferences,...prefs}
 if(mode==='save'){modal.close();return}
 return previewAutomatic(mode,target)
}
function previewAutomatic(mode,target,group){
 const source=doc,orig=selection.slice(),draft=copy(source)
 const opts={...autoOptions(),...autoPreferences,target:target??targetCount()}
 opts.minimum=Math.max(opts.minimum,source.style.minimum)
 if(mode!=='fill')opts.text=opts.formula=opts.shrink??true
 opts.group=group
 const kind=group?'multiple':selectionScope().kind
 const ids=group?boxes().filter(b=>b.groupId===group).map(b=>b.id):orig
 const key=JSON.stringify([mode,ids,opts,revisionKey()])
 const large=boxes().length>70
 proposal=null
 show('Review layout','<p id=working role=status>Measuring layout…</p>'+btn('Cancel','Close'))
 const marker=$('#working')
 let scope,run
 const beforeWarnings=validate()
 function resume(){
 if(!modal.open||!marker.isConnected||doc!==source)return
 try{
 doc=draft
 scope??=autoScope(kind,ids)
 if(group)scope.pages=doc.pages
 run??=searchLayout(scope,mode,opts,beforeWarnings)
 let outcome
 if(key===lastResult)outcome={value:'This layout already reflects these settings.',done:true}
 else {
 const start=performance.now()
 do{outcome=run.next()}while(!outcome.done&&(!large||performance.now()-start<35))
 }
 if(!outcome.done)return new Promise(resolve=>setTimeout(()=>resolve(resume()),0))
 doc=source
 const changed=JSON.stringify(draft)!==JSON.stringify(source)
 const note=outcome.value
 if(!changed){
 marker.textContent=note+' No changes to apply.'
 marker.className='cramNote'
 return
 }
 propose(()=>{doc=draft},null,{scope,mode,opts})
 if(!proposal)return
 const info=document.createElement('p')
 info.className='cramNote'
 info.textContent=note+' '+(group?'Related topics':selectionScope().label)+(scope.global?' · '+opts.target+' allocated pages':'')
 $('#delta').parentElement.after(info)
 const apply=$('[data-cmd="Apply layout"]',modal)
 apply.onclick=e=>{
 e.stopPropagation()
 if(doc!==source||!proposal)return
 actions['Apply layout']()
 lastResult=JSON.stringify([mode,ids,opts,revisionKey()])
 }
 }catch(error){marker.textContent=error.message}
 finally{doc=source}
 }
 return resume()
}
Object.assign(actions,{
 'Auto-Pack':()=>previewAutomatic('pack'),
 'Auto-Fill':()=>toolSettings('fill'),
 'Preview fill':()=>readLimits('fill'),
 'Auto-Cram':()=>previewAutomatic('cram'),
 'Fit limits':()=>toolSettings('limits'),
 'Save limits':()=>readLimits('save'),
 'Preview cram':()=>readLimits('cram'),
 'Repack group':()=>previewAutomatic('pack',undefined,currentBox().groupId)
})
