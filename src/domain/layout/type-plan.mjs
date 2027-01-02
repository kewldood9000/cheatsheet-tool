import {layoutIndex} from './policy.mjs'
import {layoutPrintedPoints,layoutTypeChannels,proceduralContent,proceduralSpacing} from '../typography/points.mjs'
import {packMedia} from './pack.mjs'
const cramKeys=Object.freeze(['body','formula','heading'])
export function createTypePlan(context){
 const {project,adjustment}=context
function cramSetShift(m,shift){
 if(!shift.text&&!shift.formula){if(m.source.adjustments)project.adjustments={...m.source.adjustments};else delete project.adjustments;return}
 const a=adjustment(m.source),subtract=k=>shift[k]?+((a[k]-shift[k]).toFixed(9)):a[k]
 project.adjustments={text:subtract('text'),formula:subtract('formula')}
}

// Encode a plan against the new document offsets without applying an offset
// twice or changing a main equation's actual size when its bonus is materialized.
function cramObject(m,o,plan,shift,inherited,compact){
 const r=m.index.get(o.id),original=layoutPrintedPoints(r,m.source),active=layoutTypeChannels(r,m.source)
 const channels=new Map((m.byId.get(o.id)||[]).map(ch=>[ch.key,ch]))
 const styles={...o.style},out={...o,style:styles}
 if(compact){
   if(r.kind==='box'){styles.padding=Math.min(r.s.padding,1);styles.spacing=m.opts.gap}
   else if(!packMedia(o)){
     styles.cell=Math.min(r.s.cell,1)
     Object.assign(styles,proceduralContent(o)?proceduralSpacing(m.source,r,true):{line:Math.min(r.s.line,1.08),paragraph:0})
   }
 }
 const scale=r.kind==='element'?r.s.scale:1,offset=o.frozenType||adjustment()
 for(const [i,key] of cramKeys.entries()){
   const category=key==='formula'?'formula':'text',ch=channels.get(key),used=active.some(a=>a.key===key)
   const loss=ch?plan[ch.i]/10:used||o.frozenType?0:shift[category]
   const goal=Math.max(.1*scale+(r.kind==='box'&&o.foundation&&key==='heading'?1.5:0),original[i]-loss)
   const current=layoutPrintedPoints({...r,o:out,s:{...inherited,...styles}},project)[i]
   if(Math.abs(current-goal)<.0005)continue
   // An explicit formula override disables the implicit +1.5pt main bonus.
   // A foundation bonus remains active regardless of its stored heading style.
   const bonus=r.kind==='box'&&o.foundation&&key==='heading'?1.5:0
   styles[key]=Math.max(.0001,(goal-bonus-offset[category])/scale)
 }
 return out
}
function cramTopic(m,b,plan,shift,compact){
 const p=m.index.get(b.id).page,base={...project.style,...p.style}
 const next=cramObject(m,b,plan,shift,base,compact)
 const inherited={...base,...next.style}
 next.elements=b.elements.map(e=>cramObject(m,e,plan,shift,inherited,compact))
 return next
}

function cramPlanMatches(m,result,plan){
 const bins=result.bins&&new Map(m.scope.pages.map((p,i)=>[p.id,result.bins[i]]))
 const candidate={...project,pages:project.pages.map(p=>{
   if(bins?.has(p.id))return {...p,boxes:bins.get(p.id)}
   if(result.elements)return {...p,boxes:p.boxes.map(b=>({...b,elements:b.elements.map(e=>result.elements.get(e.id)||e)}))}
   return p
 })},index=layoutIndex(candidate)
 for(const [id,before] of m.index){
   if(before.kind==='page')continue
   const after=index.get(id);if(!after)return false
   const planned=new Map((m.byId.get(id)||[]).map(ch=>[ch.key,plan[ch.i]/10]))
   const actual=new Map(layoutTypeChannels(after,candidate).map(ch=>[ch.key,ch.points]))
   for(const ch of layoutTypeChannels(before,m.source))if(Math.abs(actual.get(ch.key)-(ch.points-(planned.get(ch.key)||0)))>.001||!actual.has(ch.key))return false
 }
 return true
}


 return Object.freeze({cramSetShift,cramObject,cramTopic,cramPlanMatches})
}
