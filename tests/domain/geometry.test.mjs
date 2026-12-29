import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import {layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree} from '../../src/domain/geometry/rectangles.mjs'

const rect=(x,y,w,h)=>Object.freeze({x,y,w,h})
const region=rect(0,0,8,7)
const freezeRects=a=>Object.freeze(a)
const random=seed=>limit=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/2**32*limit)}
test('intersection respects touching, separate gaps and legacy tolerance',()=>{
 const a=rect(0,0,4,3),b=rect(4,0,3,3)
 assert.equal(layoutHit(a,b),false)
 assert.equal(layoutHit(a,b,0.1),true)
 assert.equal(layoutHit(a,rect(3.995,0,2,3)),false)
 assert.equal(layoutHit(a,rect(3.98,0,2,3)),true)
 assert.equal(layoutHit(a,rect(4,3,2,2),{x:1,y:0}),false)
 assert.equal(layoutHit(a,rect(4,3,2,2),{x:1,y:1}),true)
})
test('fit combines bounds tolerance and obstacles',()=>{
 assert.equal(layoutOutside(rect(-0.04,0,4,3),region),false)
 assert.equal(layoutOutside(rect(-0.06,0,4,3),region),true)
 assert.equal(layoutOutside(rect(4,4,4.04,3.04),region),false)
 assert.equal(layoutOutside(rect(4,4,4.06,3),region),true)
 const obstacles=freezeRects([rect(4,0,2,4)])
 assert.equal(layoutFits(rect(0,0,4,3),region,obstacles),true)
 assert.equal(layoutFits(rect(0,0,4,3),region,obstacles,0.2),false)
 assert.equal(layoutFits(rect(0,0,9,3),region),false)
})
test('clip trims off-page obstacles without changing inputs',()=>{
 assert.deepEqual(layoutClip(rect(-3,2,6,9),region),{x:0,y:2,w:3,h:5})
 assert.equal(layoutClip(rect(8,2,5,2),region),null)
 assert.equal(layoutClip(rect(2,2,0,2),region),null)
 assert.deepEqual(layoutClip(rect(-3.5,-1.75,6.25,4.25),rect(-2,-2,4,3)),{x:-2,y:-1.75,w:4,h:2.75})
})
test('union counts overlapping, duplicate and clipped regions once',()=>{
 const a=rect(-2,1,5,3),b=rect(2,2,4,3),rs=freezeRects([a,b,a,rect(9,9,4,4)])
 assert.equal(layoutUnionArea(rs,region),9+12-2)
 assert.equal(layoutUnionArea([],region),0)
 assert.equal(layoutUnionArea([rect(-3,-3,20,20)],region),56)
})
test('largest free handles empty, full, clipped and ties deterministically',()=>{
 assert.deepEqual(layoutLargestFree(region,[]),region)
 assert.deepEqual(layoutLargestFree(region,[rect(-1,-1,12,12)]),{x:0,y:0,w:0,h:0})
 assert.deepEqual(layoutLargestFree(region,[rect(3,-1,2,10)]),{x:0,y:0,w:3,h:7})
 assert.deepEqual(layoutLargestFree(rect(-3,-2,6,5),[rect(-5,-4,4,10)]),{x:-1,y:-2,w:4,h:5})
})
// Exhaustively enumerate integer cell rectangles; independent of sweep-line
// union and weighted histogram algorithms.
function gridOracle(area,obstacles){
 const occupied=Array.from({length:area.h},(_,y)=>Array.from({length:area.w},(_,x)=>
   obstacles.some(r=>area.x+x>=r.x&&area.x+x<r.x+r.w&&area.y+y>=r.y&&area.y+y<r.y+r.h)))
 let best=0
 for(let y=0;y<area.h;y++)for(let x=0;x<area.w;x++)
 for(let bottom=y+1;bottom<=area.h;bottom++)for(let right=x+1;right<=area.w;right++){
   const size=(bottom-y)*(right-x)
   if(size<=best)continue
   let clear=true
   for(let cy=y;cy<bottom&&clear;cy++)for(let cx=x;cx<right;cx++)if(occupied[cy][cx]){clear=false;break}
   if(clear)best=size
 }
 return {union:occupied.flat().filter(Boolean).length,best}
}
test('240 seeded grid fixtures match an exhaustive independent oracle',()=>{
 const rnd=random(44131)
 for(let i=0;i<240;i++){
   const area=rect(rnd(7)-3,rnd(7)-3,5+rnd(4),4+rnd(4))
   const obstacles=Array.from({length:rnd(13)},()=>rect(area.x+rnd(area.w+6)-3,area.y+rnd(area.h+6)-3,rnd(5)+1,rnd(5)+1))
   if(i%5===0&&obstacles.length)obstacles.push(obstacles[0])
   freezeRects(obstacles)
   const {union,best}=gridOracle(area,obstacles)
   assert.equal(layoutUnionArea(obstacles,area),union,'union fixture '+i)
   const found=layoutLargestFree(area,obstacles)
   assert.equal(found.w*found.h,best,'largest free fixture '+i)
   if(best>0)assert.equal(layoutFits(found,area,obstacles),true,'fit fixture '+i)
 }
})
// Immutable test-only prefix from pre-DDD commit 0d1c0d4. It is deliberately
// outside src and the served runtime manifest; never reuse it in production.
test('all six operations are exactly equal to legacy on 480 seeded fractional cases',()=>{
 const project=fileURLToPath(new URL('../../',import.meta.url))
 const source=fs.readFileSync(path.join(project,'tests/fixtures/legacy-rectangles.cjs'),'utf8')
 if(process.env.DDD_BASE_APP){
   const original=fs.readFileSync(path.join(process.env.DDD_BASE_APP,'layout-core.js'),'utf8')
   const end=original.indexOf('// Foreground ink reserves')
   assert.ok(end>0,'legacy geometry baseline prefix not found')
   assert.equal(source.replaceAll('\r\n','\n'),original.slice(0,end).replaceAll('\r\n','\n'))
 }
 const legacy=vm.runInNewContext(source+'\n;({layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree})')
 const rnd=random(808612)
 for(let i=0;i<480;i++){
   const area=rect((rnd(40)-20)/4,(rnd(40)-20)/4,(rnd(50)+1)/4,(rnd(50)+1)/4)
   const rs=freezeRects(Array.from({length:rnd(12)},()=>rect(area.x+(rnd(80)-15)/4,area.y+(rnd(80)-15)/4,(rnd(30)+1)/4,(rnd(30)+1)/4)))
   const a=rect(area.x+(rnd(70)-15)/4,area.y+(rnd(70)-15)/4,(rnd(30)+1)/4,(rnd(30)+1)/4)
   const b=rs[0]||area
   const gap=i%2?(rnd(20)-5)/100:Object.freeze({x:rnd(25)/100,y:rnd(25)/100})
   assert.equal(layoutHit(a,b,gap),legacy.layoutHit(a,b,gap),'hit '+i)
   assert.equal(layoutOutside(a,area),legacy.layoutOutside(a,area),'outside '+i)
   assert.equal(layoutFits(a,area,rs,gap),legacy.layoutFits(a,area,rs,gap),'fits '+i)
   assert.deepEqual(layoutClip(a,area),structuredClone(legacy.layoutClip(a,area)),'clip '+i)
   assert.equal(layoutUnionArea(rs,area),legacy.layoutUnionArea(rs,area),'union '+i)
   assert.deepEqual(layoutLargestFree(area,rs),structuredClone(legacy.layoutLargestFree(area,rs)),'largest free '+i)
 }
})
