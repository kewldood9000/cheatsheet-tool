import test from 'node:test'
import assert from 'node:assert/strict'
import {builtInLayoutPresets} from '../../src/domain/document/presets.mjs'
import {createPresetOperations} from '../../src/application/session/preset-operations.mjs'
import {createBrowserProjectStorage} from '../../src/infrastructure/storage/browser-project.mjs'

function fixture(){
 const map=new Map(),storage={keys:()=>Array.from(map.keys()),getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}
 const adapter=createBrowserProjectStorage({local:()=>storage})
 return {map,storage,adapter,presets:createPresetOperations({storage,writeDefaultPreset:adapter.writeDefaultPreset})}
}
test('built-in layout presets retain the prior configuration and are detached',()=>{
 const presets=builtInLayoutPresets()
 assert.deepEqual([...presets].map(([n,p])=>[n,p.layout.columns,p.style.body,p.style.formula]),[
  ['Readable Notes',1,10,11],['Standard Reference',2,8,9],['Engineering Cheatsheet',3,6,7],['High Density',4,5.5,6]])
 const dense=presets.get('High Density');assert.equal(dense.layout.columnGap,0);assert.equal(dense.layout.density,'Compact')
 assert.deepEqual([dense.style.spacing,dense.style.gap,dense.style.padding,dense.style.minimum,dense.style.heading],[2,3,2,5.5,8])
 dense.style.body=99;assert.equal(builtInLayoutPresets().get('High Density').style.body,5.5)
})
test('preset storage preserves namespace, order, JSON format and saved layout labels',()=>{
 const f=fixture(),p=f.presets,value={layout:{columns:3},style:{body:8},mode:'Balanced'}
 p.save('layout','My layout',value);p.save('format','My layout',{body:10});p.save('prompt','Test',{text:'Prompt'})
 assert.equal(f.map.get('layout/My layout'),JSON.stringify(value))
 assert.deepEqual(p.list('layout'),[{key:'layout/My layout',name:'My layout'}])
 assert.deepEqual(p.read('format/My layout'),{body:10});assert.deepEqual(p.layoutPresets().get('Saved · My layout'),value)
 assert.deepEqual([...f.map.keys()],['layout/My layout','format/My layout','prompt/Test'])
})
test('malformed saved layout retains built-ins and previously read entries',()=>{
 const f=fixture();f.presets.save('layout','first',{layout:{columns:2}});f.map.set('layout/bad','{bad');f.presets.save('layout','last',{})
 assert.throws(()=>f.presets.read('layout/bad'))
 const visible=f.presets.layoutPresets();assert.equal(visible.size,5);assert.ok(visible.has('Saved · first'));assert.ok(!visible.has('Saved · last'))
})
test('default preset writes the original storage key, without touching project or generation',()=>{
 const f=fixture(),value={layout:{columns:2},mode:'Balanced'}
 f.map.set('sheet-v1','existing');f.presets.saveDefault(value)
 assert.equal(f.map.get('defaultLayout'),JSON.stringify(value));assert.deepEqual(f.adapter.readDefaultPreset(),value)
 assert.equal(f.map.get('sheet-v1'),'existing');assert.equal(f.map.size,2)
})
