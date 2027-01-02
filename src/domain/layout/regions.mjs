import {hierarchyIndex} from '../document/hierarchy.mjs'
import {layoutClip,layoutFits} from '../geometry/rectangles.mjs'
import {bounds} from './frame-sizing.mjs'

// A transient, measured view of the canonical academic tree, not a second
// hierarchy. Region candidates never own document objects or change parent IDs.
export function createRegionPolicy(project,scope){
 const logical=hierarchyIndex(project),selected=new Set(scope.topics.map(b=>b.id)),movable=new Set(scope.mutable.map(b=>b.id))
 const paths=new Map(),preferences=new Map(),ordered=[],groups=[]
 const inPages=new Set(scope.pages.map(p=>p.id))
 for(const r of logical.records.values())if(r.kind==='topic'&&inPages.has(r.pageId)){
  const path=logical.path(r.object.id);paths.set(r.object.id,path.map(n=>n.object.id))
  preferences.set(r.object.id,path.slice().reverse().find(n=>n.kind==='group'&&n.object.preferredPage)?.object.preferredPage||r.object.meta?.preferredPage||0)
 }
 for(const root of logical.members(null)){
  if(root.kind==='topic'){ordered.push(root.object);continue}
  // Explicit logical ranks take precedence. Older flat groups retain their
  // longstanding foundation-first order.
  const members=logical.topics(root.object.id).map(r=>r.object)
  if(members.every(b=>b.logicalOrder===undefined)&&logical.members(root.object.id).every(r=>r.kind==='topic'))members.sort((a,b)=>Number(!!b.foundation)-Number(!!a.foundation))
  ordered.push(...members)
 }
 for(const r of logical.records.values())if(r.kind==='group'){
  const ids=logical.topics(r.object.id).map(t=>t.object.id).filter(id=>paths.has(id))
  if(ids.length>1&&ids.some(id=>movable.has(id)))groups.push({id:r.object.id,ids,depth:logical.path(r.object.id).length})
 }
 const order=new Map(ordered.map((b,i)=>[b.id,i]))
 for(const g of groups)g.ids.sort((a,b)=>order.get(a)-order.get(b))
 const rootKey=b=>paths.get(b.id)?.length>1?paths.get(b.id)[0]:null
 const preferred=b=>preferences.get(b.id)||0
 function proximity(b,placed){
  const path=paths.get(b.id)||[],related=[]
  for(const t of placed){
   const peer=paths.get(t.id)||[];let depth=0
   while(depth<Math.min(path.length-1,peer.length-1)&&path[depth]===peer[depth])depth++
   if(depth)related.push({t,depth})
  }
  const nearest=Math.max(0,...related.map(r=>r.depth))
  return nearest?Math.min(...related.filter(r=>r.depth===nearest).map(({t})=>Math.hypot(Math.max(0,t.x-b.x-b.w,b.x-t.x-t.w),Math.max(0,t.y-b.y-b.h,b.y-t.y-t.h)))):0
 }
 function units(){
  const byRoot=new Map()
  for(const b of ordered.filter(b=>selected.has(b.id))){
   const key=rootKey(b)|| (b.section?'section:'+scope.pages.find(p=>p.boxes.includes(b))?.id+':'+b.section:b.id)
   if(!byRoot.has(key))byRoot.set(key,[]);byRoot.get(key).push(b)
  }
  return [...byRoot.values()]
 }
 // Split at the first divergent child of a shared ancestor. Unary branches
 // cost no extra split and the traversal is stable in the semantic sequence.
 function parts(items){
  if(items.length<2)return [items]
  const pp=items.map(b=>paths.get(b.id)||[b.id]);let level=0
  while(pp.every(p=>p[level]!==undefined&&p[level]===pp[0][level]))level++
  const result=new Map()
  items.forEach((b,i)=>{const key=pp[i][level]??b.id;if(!result.has(key))result.set(key,[]);result.get(key).push(b)})
  return [...result.values()]
 }
 function pageSets(bins){
  const loc=new Map(bins.flatMap((list,i)=>list.map(b=>[b.id,i])))
  return new Map(groups.map(g=>[g.id,new Set(g.ids.map(id=>loc.get(id)).filter(i=>i!==undefined))]))
 }
 // Score each depth separately, then average depth costs rather than counting
 // the same leaves once for every ancestor. Deeper siblings get greater weight.
 function score(bins){
  const locations=new Map(bins.flatMap((list,i)=>list.map(b=>[b.id,{b,i}])))
  const levels=new Map(),details=[]
  for(const g of groups){
   const loc=g.ids.map(id=>locations.get(id)).filter(Boolean),pages=new Map()
   for(const entry of loc){if(!pages.has(entry.i))pages.set(entry.i,[]);pages.get(entry.i).push(entry.b)}
   if(loc.length<2)continue
   const ids=new Set(g.ids),indices=[...pages.keys()].sort((a,b)=>a-b)
   let compactness=0,elongation=0,interleaving=0,separation=0,reading=0,clusters=0
   for(const [i,items] of pages){
    if(items.length<2)continue
    const r=bounds(items),area=r.w*r.h,weight=items.length/loc.length
    const used=items.reduce((s,b)=>s+b.w*b.h,0)
    compactness+=weight*Math.max(0,1-used/area)
    // Wide individual material is not penalized for an unavoidable aspect.
    elongation+=weight*Math.max(0,Math.log2(Math.max(r.w/r.h,r.h/r.w))-1)
    interleaving+=weight*bins[i].filter(b=>!ids.has(b.id)).reduce((s,b)=>{const h=layoutClip(b,r);return s+(h?h.w*h.h:0)},0)/area
    const gap=(a,b)=>Math.hypot(Math.max(0,a.x-b.x-b.w,b.x-a.x-a.w),Math.max(0,a.y-b.y-b.h,b.y-a.y-a.h))
    const threshold=Math.max(4,Math.sqrt(used/items.length)*.12),seen=new Set();let components=0,nearness=0
    for(const b of items){
     nearness+=Math.min(...items.filter(o=>o!==b).map(o=>gap(b,o)))
     if(seen.has(b))continue
     components++;const stack=[b];seen.add(b)
     while(stack.length){const a=stack.pop();for(const o of items)if(!seen.has(o)&&gap(a,o)<=threshold){seen.add(o);stack.push(o)}}
    }
    clusters+=weight*(components-1)/Math.max(1,items.length-1)
    separation+=weight*nearness/items.length/Math.max(1,Math.sqrt(used/items.length))
    // A region may read by rows or columns. Compare both conventions, using
    // edge tolerance so aligned rows with heterogeneous heights stay ordered.
    const reversed=(a,b,axis)=>axis==='x'?b.x<a.x-.1||Math.abs(b.x-a.x)<.1&&b.y<a.y-.1:b.y<a.y-.1||Math.abs(b.y-a.y)<.1&&b.x<a.x-.1
    const inversions=axis=>items.slice(1).filter((b,j)=>reversed(items[j],b,axis)).length
    reading+=weight*Math.min(inversions('x'),inversions('y'))/(items.length-1)
   }
   const split=Math.max(0,pages.size-1),distance=Math.max(0,(indices.at(-1)??0)-(indices[0]??0)-split)
   reading+=loc.slice(1).filter((v,i)=>v.i<loc[i].i).length/(loc.length-1)
   const cost=1.8*split+.6*distance+2*interleaving+1.2*clusters+.65*compactness+.55*elongation+.35*separation+.5*reading
   const row={id:g.id,depth:g.depth,split,distance,compactness,elongation,interleaving,clusters,separation,reading,cost}
   details.push(row);if(!levels.has(g.depth))levels.set(g.depth,[]);levels.get(g.depth).push(cost)
  }
  let total=0,weight=0
  for(const [depth,values] of levels){const w=1+Math.min(depth-1,3)*.5;total+=w*values.reduce((s,v)=>s+v,0)/values.length;weight+=w}
  return {cost:weight?total/weight:0,details}
 }
 return Object.freeze({active:groups.length>0,units,parts,score,pageSets,rootKey,preferred,proximity})
}

// Local shelf alternatives operate on already measured shapes. Nested sibling
// blocks are laid out together first. They may be split by the outer allocator
// if no whole-region alternative fits; there is no mandatory visible frame.
export function measuredRegion(items,choices,policy,{width,height,gapX=0,gapY=0,axis='Horizontal',fraction=.5}){
 const vertical=axis==='Vertical',main=vertical?'h':'w',cross=vertical?'w':'h',along=vertical?'y':'x',across=vertical?'x':'y',g=vertical?gapY:gapX,cg=vertical?gapX:gapY
 const available=vertical?height:width,other=vertical?width:height
 const valid=new Map(items.map(b=>[b.id,(choices.get(b.id)||[]).filter(s=>s.w<=width+.01&&s.h<=height+.01)]))
 if([...valid.values()].some(v=>!v.length))return null
 const minimum=list=>Math.max(...list.map(b=>Math.min(...valid.get(b.id).map(s=>s[main]))))
 const estimate=list=>list.reduce((s,b)=>s+Math.min(...valid.get(b.id).map(r=>r.w*r.h)),0)
 function build(list,limit,depth=0){
  limit=Math.max(minimum(list),Math.min(available,limit))
  const blocks=[]
  // A single wide item may span the whole shelf; other siblings are free to
  // use narrower alternatives. Recursion is capped only for candidate search.
  for(const chunk of depth<8?policy.parts(list):list.map(b=>[b])){
   if(chunk.length>1&&chunk.length<list.length){
    const block=build(chunk,Math.min(limit,Math.max(minimum(chunk),Math.sqrt(estimate(chunk))*1.25)),depth+1)
    if(!block)return null;blocks.push(block);continue
   }
   for(const b of chunk){
    const shapes=valid.get(b.id).filter(s=>s[main]<=limit+.01).sort((a,b)=>a.w*a.h-b.w*b.h||a[cross]-b[cross]||a[main]-b[main])
    const shape=shapes[0];if(!shape)return null
    blocks.push({[main]:shape[main],[cross]:shape[cross],items:[{...shape,x:0,y:0}]})
   }
  }
  let offset=0,row=0,thickness=0,extent=0;const placed=[]
  for(const b of blocks){
   if(offset&&offset+b[main]>limit+.01){row+=thickness+cg;offset=0;thickness=0}
   for(const item of b.items)placed.push({...item,[along]:item[along]+offset,[across]:item[across]+row})
   extent=Math.max(extent,offset+b[main]);thickness=Math.max(thickness,b[cross]);offset+=b[main]+g
  }
  const block={[main]:extent,[cross]:row+thickness,items:placed}
  return block[main]<=available+.01&&block[cross]<=other+.01?block:null
 }
 return build(items,available*fraction)
}

// Sweep actual obstacle edges in both directions. Testing an entire region
// envelope is a preference for coherent spaces; legacy irregular passes still
// participate when the free region is not a rectangle.
export function seatRegion(region,area,obstacles,gap,axis){
 const sorted=obstacles.slice().sort((a,b)=>a.y-b.y),xs=[...new Set([area.x,area.x+area.w-region.w,...sorted.flatMap(t=>[t.x+t.w+gap.x,t.x-region.w-gap.x])])]
 let best,value=null
 for(const x of xs){
  if(x<area.x-.01||x+region.w>area.x+area.w+.01)continue
  let y=area.y
  for(const t of sorted)if(x<t.x+t.w+gap.x-.01&&t.x<x+region.w+gap.x-.01&&y<t.y+t.h+gap.y-.01&&t.y<y+region.h+gap.y-.01)y=t.y+t.h+gap.y
  const r={x,y,w:region.w,h:region.h}
  if(!layoutFits(r,area,obstacles,gap))continue
  const key=axis==='Vertical'?(x+region.w-area.x)*area.h+y-area.y:(y+region.h-area.y)*area.w+x-area.x
  if(value===null||key<value){value=key;best=r}
 }
 return best&&{bounds:best,items:region.items.map(b=>({...b,x:b.x+best.x,y:b.y+best.y}))}
}
