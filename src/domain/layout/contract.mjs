import {layoutIndex,layoutPermissions,layoutKey,layoutWithout,layoutContentRecord} from './policy.mjs'
import {layoutPrintedPoints,layoutTypeChannels,fillCeiling,graphLabelPoints,proceduralContent,proceduralSpacing} from '../typography/points.mjs'
import {guard} from '../shared/diagnostics.mjs'
const check=guard('layout.contract')

export function layoutContract(source,scope,mode,opts,measureOne){
 const original=layoutIndex(source),authorized=new Set(scope.idsInScope),pages=new Set(scope.pages.map(p=>p.id))
 const same=(a,b)=>layoutKey(a)===layoutKey(b)
 const require=(ok,reason,constraint,id)=>check(ok,'UNSAFE_LAYOUT','Unsafe layout proposal: '+reason+'. No changes applied.',{constraint,targetIds:id?[id]:[]})
 return {assert(candidate){
   const next=layoutIndex(candidate),cram=mode==='cram'&&scope.global
   require(same(layoutWithout(source,'pages','adjustments','targetPages'),layoutWithout(candidate,'pages','adjustments','targetPages')),'document settings or group metadata changed','document-metadata')
   require((scope.global&&['cram','fill'].includes(mode))||same(source.adjustments,candidate.adjustments),'document-wide typography changed outside its scope','document-typography')
   require(cram||same(source.targetPages,candidate.targetPages),'page allocation changed','page-allocation')
   require(cram?candidate.pages.length===opts.target:candidate.pages.length===source.pages.length,'unexpected page count','page-count')
   require(candidate.pages.every((p,i)=>p.id===source.pages[i]?.id),'page order or identity changed','page-identity')
   for(const [id,before] of original){
     const after=next.get(id),o=before.o,perms=layoutPermissions(before)
     if(!after){
       require(cram&&before.kind==='page'&&!o.locked&&!o.ink?.length,'content or protected page removed: '+id,'protected-page',id)
       continue
     }
     require(before.kind===after.kind,'object type changed: '+id,'object-kind',id)
     if(before.kind==='page'){
       require(same(layoutWithout(o,'boxes'),layoutWithout(after.o,'boxes')),'page metadata or drawings changed: '+id,'page-metadata',id)
       if(!authorized.has(id)&&!pages.has(id)||perms.locked)require(same(o,after.o),'protected page changed: '+id,'protected-page',id)
       require(same(o.boxes.filter(b=>!authorized.has(b.id)).map(b=>b.id),after.o.boxes.filter(b=>!authorized.has(b.id)).map(b=>b.id)),'unrelated topic order changed: '+id,'topic-order',id)
       continue
     }
     require(same(layoutContentRecord(o),layoutContentRecord(after.o)),'content or metadata changed: '+id,'content-identity',id)
     if(['pack','cram','fill','fit','repair'].includes(mode)&&o.data?.type==='table'&&o.data.widths?.length)require(same(o.data.widths,after.o.data.widths),'authored table widths changed: '+id,'authored-table-widths',id)
     if(['pack','cram','fill','fit','repair'].includes(mode)&&o.data&&['image','diagram','graph'].includes(o.data.type))require(o.w===after.o.w&&after.o.h>=o.h-.001,'protected media dimensions changed: '+id,'protected-media',id)
     if(before.kind==='box')require(same(o.elements.map(e=>e.id),after.o.elements.map(e=>e.id)),'element order changed: '+id,'element-order',id)
     if(o.data?.type==='graph')require(Math.abs(graphLabelPoints(source,o)-graphLabelPoints(candidate,after.o))<.001,'protected graph labels changed: '+id,'graph-label-points',id)
     if(proceduralContent(o)){
       const floor=proceduralSpacing(source,before,mode==='cram')
       require(after.s.line>=floor.line-.001&&after.s.paragraph>=floor.paragraph-.001,'procedure or example spacing reduced below its protected limit: '+id,'procedural-readability',id)
     }
     // An element-scoped operation may change a selected child of an otherwise
     // protected box. Validate the box shell here and every child independently.
     if(!authorized.has(id)||perms.locked||o.manual){
       const shell=t=>before.kind==='box'?layoutWithout(t,'elements'):t
       require(same(shell(o),shell(after.o))&&before.parent.id===after.parent.id,'protected or out-of-scope object changed: '+id,'protected-object',id)
     }
     if(before.kind==='element')require(before.parent.id===after.parent.id,'element changed parent: '+id,'element-parent',id)
     if(before.page.id!==after.page.id)require(authorized.has(id)&&perms.move&&
       (scope.global||!!opts.group)&&pages.has(after.page.id)&&!after.page.locked,'unauthorized page transfer: '+id,'page-transfer',id)
     if(!perms.move)require(o.x===after.o.x&&o.y===after.o.y&&before.page.id===after.page.id,'position lock changed: '+id,'position-lock',id)
     if(!perms.resize)require(o.w===after.o.w&&o.h===after.o.h,'size lock changed: '+id,'size-lock',id)
     if(before.kind==='element'&&(!perms.move||!perms.resize||!authorized.has(id))){
       const parent=next.get(before.parent.id)
       let safeParent=parent&&same(layoutWithout(before.parent,'elements'),layoutWithout(parent.o,'elements'))
       // Overflow repair may grow an unlocked outer frame around a pinned
       // child only if its content origin stays exactly the same. A wider
       // wrapped heading could otherwise move the child on the printed page.
       if(!safeParent&&mode==='repair'&&parent){
         const was=original.get(before.parent.id),a=was.o,b=parent.o
         safeParent=same(layoutWithout(a,'elements','w','h'),layoutWithout(b,'elements','w','h'))&&b.w>=a.w-.001&&b.h>=a.h-.001&&
           (a.w===b.w||measureOne(source,a,was.s,true,a.w-2*was.s.border).h===measureOne(candidate,b,parent.s,true,b.w-2*parent.s.border).h)
       }
       require(safeParent,'protected element container changed: '+id,'protected-container',id)
     }
     if(['pack','fit'].includes(mode)||!authorized.has(id)||perms.locked||o.manual)require(same(layoutPrintedPoints(before,source),layoutPrintedPoints(after,candidate)),'protected typography changed: '+id,'protected-typography',id)
     if(mode==='fit'&&authorized.has(id)){
       require(o.w>=after.o.w-.001&&o.h>=after.o.h-.001,'Auto-Fit enlarged a frame: '+id,'fit-frame',id)
       require(before.page.id===after.page.id,'Auto-Fit moved a topic to another page: '+id,'fit-page',id)
       if(before.kind==='box'||scope.items.length)require(o.x===after.o.x&&o.y===after.o.y,'Auto-Fit changed the selected anchor: '+id,'fit-anchor',id)
     }
     if(mode==='repair'&&authorized.has(id)){
       const previous=layoutTypeChannels(before,source),actual=layoutTypeChannels(after,candidate)
       require(previous.length===actual.length,'printed type channels changed: '+id,'type-channel-count',id)
       previous.forEach((ch,i)=>{
         const value=actual[i].points
         require(value<=ch.points+.001,'Overflow repair increased type: '+id,'repair-type-growth',id)
         require(value>=Math.min(ch.points,source.style.minimum)-.001,'Overflow repair crossed minimum type: '+id,'minimum-points',id)
         if(o.frozenType||!perms.move||!perms.resize||before.kind==='box')require(Math.abs(value-ch.points)<.001,'protected type changed: '+id,'frozen-type',id)
       })
       if(before.kind==='box')require(o.x===after.o.x&&o.y===after.o.y&&before.page.id===after.page.id,'Overflow repair moved a topic: '+id,'repair-anchor',id)
     }
     if(mode==='cram'&&authorized.has(id)){
       const previous=layoutTypeChannels(before,source),actual=layoutTypeChannels(after,candidate)
       require(previous.length===actual.length,'printed type channels changed: '+id,'type-channel-count',id)
       previous.forEach((ch,i)=>{
         const value=actual[i].points
         require(value>=opts.minimum-.001,'type below selected minimum: '+id,'minimum-points',id)
         require(value<=ch.points+.001,'Auto-Cram increased type: '+id,'cram-type-growth',id)
         if(ch.protected||!opts[ch.category]||o.frozenType||!perms.move||!perms.resize)require(Math.abs(value-ch.points)<.001,'protected type category changed: '+id,'frozen-type',id)
       })
     }
     if(mode==='fill'&&authorized.has(id)){
       const previous=layoutTypeChannels(before,source),actual=layoutTypeChannels(after,candidate)
       require(previous.length===actual.length,'printed type channels changed: '+id,'type-channel-count',id)
       previous.forEach((ch,i)=>{
         const value=actual[i].points
         require(value>=ch.points-.001,'Auto-Fill reduced type: '+id,'fill-type-reduction',id)
         require(value<=Math.max(ch.points,fillCeiling(before,source,ch,opts.boost))+.001,'Auto-Fill exceeded the chosen growth cap: '+id,'growth-cap',id)
         if(ch.protected||!opts[ch.category]||o.frozenType||!perms.move||!perms.resize)require(Math.abs(value-ch.points)<.001,'protected type category changed: '+id,'frozen-type',id)
       })
       if(scope.global&&before.kind==='box')require(candidate.pages.indexOf(after.page)<opts.target,'topic outside the requested allocation: '+id,'fill-allocation',id)
     }
   }
   for(const id of next.keys())require(original.has(id),'unexpected new object: '+id,'unexpected-object',id)
   return true
 }}
}
