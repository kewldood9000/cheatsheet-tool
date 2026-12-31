import {layoutFits,layoutHit as hit,layoutOutside as outside} from '../geometry/rectangles.mjs'
import {createLayoutContext} from './context.mjs'
import {createPackSearch,packMedia} from './pack.mjs'
import {createTypePlan} from './type-plan.mjs'
import {createCramSearch} from './cram.mjs'
import {createFillSearch} from './fill.mjs'
import {createFrameSizing} from './frame-sizing.mjs'
import {createOverflowRepair} from './repair.mjs'
import {createFitSearch} from './fit.mjs'
import {layoutKey,place,problems,tableChoices} from './policy.mjs'
import {guard} from '../shared/diagnostics.mjs'
const check=guard('layout.search')

// Owns one isolated draft; the application alone decides whether to commit it.
export function createLayoutEngine(project,measurement){
 const context=createLayoutContext(project,measurement),pack=createPackSearch(context),typePlan=createTypePlan(context)
 const {area,measureBatch,parent,siblings,style}=context,{optimizePack}=pack
 const optimizeCram=createCramSearch(context,pack,typePlan),optimizeFill=createFillSearch(context,pack,typePlan),optimizeFit=createFitSearch(context,pack)
function* solvePackElements(scope,opts,session,warnings=[]){
 const requests=[],jobs=new Map()
 const invalid=new Set(problems(scope,warnings).map(([id])=>id))
 for(const e of scope.mutable){
 const a=area(e),s=style(e),limit=a.w
 const widths=packMedia(e)?[e.w]:[e.w,e.w*.75,e.w*.5,e.w*.33,limit-e.x,limit]
 const list=[]
 for(const w of new Set(widths))for(const o of tableChoices(e,'pack')){
 if(w<8||w>limit+.01)continue
 const r={o:{...o,w},s,w};requests.push(r);list.push(r)
 }
 jobs.set(e,list)
 }
 yield* measureBatch(requests,session)
 const replacements=new Map()
 for(const [e,variants] of jobs){
 const a=area(e),other=parent(e).elements.filter(t=>t!==e).map(t=>replacements.get(t)||t)
 const result=variants.filter(r=>!r.wide).map(r=>{
 const item={...r.o,h:packMedia(e)?Math.max(e.h,r.h):r.h}
 if(!layoutFits(item,a,other,opts.gap))return place(item,a,other,opts.gap)||item
 return item
 }).filter(r=>layoutFits(r,a,other,opts.gap)).sort((a,b)=>a.h*a.w-b.h*b.w)[0]
 if(!result||result.w*result.h>e.w*e.h+.1&&!invalid.has(e.id)&&!outside(e,a)&&!other.some(t=>hit(t,e)))return
 replacements.set(e,result)
 }
 for(const [e,r] of replacements)Object.assign(e,r)
 return true
}

function* searchLayout(scope,mode,opts,warnings,session){
 const {items,mutable,pages}=scope
 if(mode==='cram')return yield* optimizeCram(scope,opts,warnings,session)
 if(mode==='fill')return yield* optimizeFill(scope,opts,warnings,session)
 if(mode==='fit')return yield* optimizeFit(scope,opts,warnings,session)
 check(mode==='pack','INVALID_OPERATION','Unknown automatic layout mode.')
 check(mutable.length,'LOCKED_TARGET','No movable content here. Check locks and manual layout.')
 const initial=pages.map(p=>p.boxes),invalid=problems(scope,warnings)
 for(const t of scope.roots)if(!t.boxes&&siblings(t).some(u=>u!==t&&hit(t,u)))invalid.push([t.id,'Overlap'])
 if(items.length){
   if(yield* solvePackElements(scope,opts,session,warnings))return 'Packed within the selection. Type sizes preserved.'
 }else{
   const bins=yield* optimizePack(scope,opts,warnings,session)
   if(bins){
     const before=pages.filter(p=>p.boxes.length).length,after=bins.filter(b=>b.length).length
     const changed=bins.some((list,i)=>layoutKey(list)!==layoutKey(initial[i]))
     if(changed){bins.forEach((list,i)=>pages[i].boxes=list);return (after<before?'Consolidated '+before+' occupied pages into '+after+'. ':'Packed within the selection. ')+'Type sizes preserved.'}
   }
 }
 check(!invalid.length,'LAYOUT_CONSTRAINT','No collision-free arrangement at the current type size. Check wide equations, column settings and fixed objects.')
 return 'No smaller safe arrangement found at these type sizes.'
}

 return Object.freeze({searchLayout,solvePackElements,repairTopic:createOverflowRepair(context),...createFrameSizing(context),...pack})
}
