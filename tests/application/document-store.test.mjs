import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'

function setup(prepare=()=>{}){
 let n=0,commits=0;const uid=()=> 'u'+ ++n
 let current=fresh(uid),p=current.pages[0],a=box(uid),b=box(uid),e=element(uid,'text')
 p.boxes.push(a,b);a.elements.push(e)
 prepare({current,p,a,b,e,uid})
 const store=createDocumentStore({initial:current,onGeneration:()=>commits++})
 const edit=operation=>{const {token,draft}=store.begin();operation(draft);store.commit(token,draft)}
 return {store,uid,p,a,b,e,edit,initial:current,current:store.snapshot,commits:()=>commits}
}
test('snapshots are immutable detached reads; commands commit a single detached draft',()=>{
 const f=setup(),before=f.current(),snapshot=f.store.snapshot()
 assert.throws(()=>snapshot.pages[0].boxes[0].title='changed',TypeError)
 assert.notEqual(snapshot.pages[0],f.initial.pages[0])
 assert.equal(snapshot,before)
 const added=page(f.uid)
 const result=f.store.execute({type:'insert-page',activePageId:f.p.id,page:added})
 assert.equal(f.commits(),1);assert.equal(before.pages.length,1);assert.equal(f.current().pages.length,2)
 assert.deepEqual(result.selection,[added.id]);added.title='external'
 assert.equal(f.current().pages[1].title,'Page')
})
test('invalid identity, unknown scope and malformed command never replace committed state',()=>{
 const f=setup(),before=f.current(),raw=JSON.stringify(before)
 for(const cmd of [
  {type:'remove',ids:[f.a.id,'unknown']},
  {type:'insert-page',activePageId:f.p.id,page:{...page(f.uid),id:f.p.id}},
  {type:'reorder',id:f.a.id,direction:'unknown'},
  {type:'remove',ids:[f.a.id,f.e.id]},
  {type:'set-box-group',id:f.a.id,values:{label:'x',groupId:'unknown',foundation:true}},
  {type:'unknown'}
 ]){
  assert.throws(()=>f.store.execute(cmd));assert.equal(f.current(),before);assert.equal(JSON.stringify(f.current()),raw)
 }
 assert.equal(f.commits(),0)
})
test('legacy delete and reorder preserve locked ancestors, selected siblings and the final page',()=>{
 const f=setup(({a})=>{a.locked=true})
 f.store.execute({type:'remove',ids:[f.e.id]})
 assert.equal(f.current().pages[0].boxes[0].elements.length,1)
 f.store.execute({type:'reorder',id:f.a.id,direction:'front'})
 assert.equal(f.current().pages[0].boxes[0].id,f.a.id)
 f.store.execute({type:'reorder',id:f.b.id,direction:'earlier'})
 assert.equal(f.current().pages[0].boxes[0].id,f.b.id)
 f.store.execute({type:'remove',ids:[f.b.id]})
 assert.deepEqual(f.current().pages[0].boxes.map(b=>b.id),[f.a.id])
 f.store.execute({type:'remove',ids:[f.p.id]})
 assert.equal(f.current().pages.length,1)
})
test('placeholder add preserves order; explicit cleanup preserves content and ink',()=>{
 const f=setup(),placeholder=page(f.uid),drawing=page(f.uid),filled=page(f.uid)
 placeholder.locked=true;drawing.ink=[{id:'ink',weight:1,color:'#ffffff',points:[[0,0],[1,1]]}]
 filled.boxes.push(box(f.uid));f.edit(draft=>{draft.pages.push(placeholder,drawing,filled);draft.targetPages=1})
 const added=page(f.uid);f.store.execute({type:'insert-page',activePageId:f.p.id,page:added})
 assert.deepEqual(f.current().pages.map(p=>p.id),[f.p.id,added.id,placeholder.id,drawing.id,filled.id])
 assert.equal(f.current().targetPages,2)
 f.store.execute({type:'remove-empty-placeholders'})
 assert.deepEqual(f.current().pages.map(p=>p.id),[f.p.id,added.id,drawing.id,filled.id])
 assert.equal(f.current().targetPages,2)
})
test('group creation and foundation change preserve membership and legacy lock exception',()=>{
 const f=setup()
 f.store.execute({type:'set-group',create:true,id:'g',ids:[f.a.id,f.b.id],title:'G',reference:'A',order:1,inside:2,divider:{color:'#223e56',weight:1}})
 let [a,b]=f.current().pages[0].boxes
 assert.equal(a.foundation,true);assert.equal(b.foundation,false)
 f.edit(draft=>{draft.pages[0].boxes[0].locked=true})
 f.store.execute({type:'set-box-group',id:b.id,values:{label:'B',groupId:'g',foundation:true}})
 ;[a,b]=f.current().pages[0].boxes
 assert.equal(a.foundation,false);assert.equal(b.foundation,true);assert.equal(a.locked,true)
 assert.throws(()=>f.store.execute({type:'set-group',create:true,id:'g2',ids:[a.id],title:'G2',inside:0}))
})
