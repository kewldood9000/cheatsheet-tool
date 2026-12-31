import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,box,element} from '../../src/domain/document/defaults.mjs'
import {find} from '../../src/domain/document/queries.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createEditCommands} from '../../src/application/document/edit-commands.mjs'
import {matrixColumns,editMatrix} from '../../src/domain/document/matrix.mjs'

function fixture(){
 let n=0;const uid=()=>`matrix${++n}`,doc=fresh(uid),b=box(uid),table=element(uid,'table'),graph=element(uid,'graph'),formula=element(uid,'formula')
 b.elements.push(table,graph,formula);doc.pages[0].boxes.push(b)
 const writes=[],calls=[],session=createDocumentStore({initial:doc,persist:doc=>writes.push(doc)})
 const commands=createEditCommands({session,uid,geometry:{measure:o=>{calls.push(['measure',o.id]);return {h:41}},remeasure:o=>{calls.push(['remeasure',o.id]);o.h=51}}})
 return {session,commands,table,graph,formula,writes,calls,read:id=>find(session.snapshot(),id)}
}
test('matrix column add/remove preserves headers rows and proportionally adjusts configured percentages',()=>{
 const f=fixture(),source={...f.table.data,widths:[50,50]},next=editMatrix(source,{type:'add-column'})
 assert.equal(matrixColumns(next),3);assert.deepEqual(next.widths,[33.333,33.333]);assert.deepEqual(next.rows[0],['$V$','Volt',''])
 assert.deepEqual(source.widths,[50,50]);assert.equal(matrixColumns(source),2)
 const removed=editMatrix(next,{type:'remove-column',index:0})
 assert.deepEqual(removed.rows[0],['Volt','']);assert.deepEqual(removed.headers,['Unit',''])
})
test('discrete matrix commands commit validated data once, locked and invalid commands do not mutate',()=>{
 const f=fixture(),before=f.session.snapshot()
 f.commands.updateMatrix(f.table.id,{type:'add-row'});assert.deepEqual(f.read(f.table.id).data.rows[1],['',''])
 assert.equal(f.read(f.table.id).h,51);assert.equal(f.writes.length,1)
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
 assert.throws(()=>f.commands.updateMatrix(f.table.id,{type:'remove-column',index:3}),/Invalid column/)
 const {token,draft}=f.session.begin();find(draft,f.table.id).locked=true;f.session.commit(token,draft)
 assert.throws(()=>f.commands.updateMatrix(f.table.id,{type:'add-row'}),/unlocked/)
})
test('live table cell edits isolate values and validate invalid input without corrupting the candidate',()=>{
 const f=fixture(),before=f.session.snapshot()
 const {project}=f.commands.updateLiveMatrix(f.table.id,{type:'cell',row:0,column:1,value:'voltage'})
 f.commands.updateLiveMatrix(f.table.id,{type:'header',column:0,value:'Quantity'})
 assert.throws(()=>f.commands.updateLiveMatrix(f.table.id,{type:'cell',row:0,column:1,value:42}),/Invalid rows/)
 assert.equal(find(project,f.table.id).data.rows[0][1],'voltage');assert.equal(f.session.snapshot(),before)
 f.commands.finishLive();assert.equal(f.read(f.table.id).data.headers[0],'Quantity');assert.equal(f.session.history().undo,1)
})
test('live width changes use measure-only behavior including size lock; cancel and stale requests do not persist',()=>{
 const f=fixture(),before=f.session.snapshot()
 const {project}=f.commands.updateLiveMatrix(f.table.id,{type:'width',column:0,value:80})
 assert.equal(find(project,f.table.id).h,41);assert.equal(f.calls[0][0],'measure')
 f.commands.cancelLive();assert.equal(f.session.snapshot(),before)
 const {token,draft}=f.session.begin();find(draft,f.table.id).sizeLock=true;f.session.commit(token,draft)
 const locked=f.commands.updateLiveMatrix(f.table.id,{type:'width',column:0,value:30});assert.equal(locked.object.h,f.table.h)
 f.commands.updateMatrix(f.graph.id,{type:'add-row'})
 assert.throws(()=>f.commands.finishLive(),/document changed/i)
 assert.deepEqual(f.read(f.table.id).data.widths,[])
})
test('graph commands preserve valid coordinate and curve sets, reject deleting last data source',()=>{
 const f=fixture(),before=f.session.snapshot()
 assert.throws(()=>f.commands.updateMatrix(f.graph.id,{type:'remove-curve',index:0}),/Supply curves or points/)
 assert.equal(f.session.snapshot(),before)
 f.commands.updateMatrix(f.graph.id,{type:'add-row'});f.commands.updateMatrix(f.graph.id,{type:'remove-curve',index:0})
 f.commands.updateLiveMatrix(f.graph.id,{type:'cell',row:0,column:1,value:4});f.commands.finishLive()
 assert.deepEqual(f.read(f.graph.id).data.points,[[0,4]])
 assert.throws(()=>f.commands.updateMatrix(f.graph.id,{type:'remove-row',index:0}),/Supply curves or points/)
})
test('equation box and frame operations measure, preserve content, support live styling and exact undo',()=>{
 const f=fixture(),before=f.session.snapshot()
 f.commands.frame(f.formula.id,'toggle-frame');assert.equal(f.read(f.formula.id).frame.side,'all');assert.equal(f.read(f.formula.id).h,41)
 const candidate=f.commands.updateLiveFrame(f.formula.id,'fill','#000000');assert.equal(candidate.object.frame.fill,'#000000');assert.equal(f.read(f.formula.id).frame.fill,undefined)
 f.commands.finishLive();f.commands.frame(f.formula.id,'clear-fill');assert.equal(f.read(f.formula.id).frame.fill,undefined)
 f.commands.frame(f.formula.id,'toggle-boxed');assert.equal(f.read(f.formula.id).boxed,true)
 assert.deepEqual(f.read(f.formula.id).data,f.formula.data)
 for(let i=0;i<4;i++)f.session.step('undo')
 assert.deepEqual(f.session.snapshot(),before)
})
