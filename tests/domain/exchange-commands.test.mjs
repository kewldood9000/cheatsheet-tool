import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {applyRevisionMutations} from '../../src/domain/document/revision-commands.mjs'
import {applyScopedMutations} from '../../src/domain/document/scoped-commands.mjs'
import {find} from '../../src/domain/document/queries.mjs'

function fixture(){
 let n=0;const uid=()=>`id${++n}`
 const project=fresh(uid),p=project.pages[0],other=page(uid),a=box(uid),b=box(uid),e=element(uid,'formula'),f=element(uid,'text')
 e.data.latex='V=IR';e.data.display=true;a.elements.push(e);b.elements.push(f);p.boxes.push(a,b);project.pages.push(other)
 a.x=12;a.y=12;b.x=400;b.y=12
 const calls=[]
 const geometry={uid,room:(b,d)=>{assert.equal(d,project);return {w:b.w-12}},measure:(e,s,d)=>{assert.equal(d,project);calls.push(['measure',e.id,s.body]);return {h:23}},pageObstacles:(p,items,d)=>{assert.equal(d,project);return items},clamp:(o,d)=>{assert.equal(d,project);calls.push(['clamp',o.id])}}
 return {project,p,other,a,b,e,f,geometry,calls}
}
const envelope=operations=>({fileType:'scoped',schemaVersion:'1.0',documentId:'d',baseRevision:'r',targetIds:[],requestId:'q',operations})

test('revision mutation owns insert, move, format and layout constraints with explicit measurements',()=>{
 const {project,p,other,a,b,e,geometry,calls}=fixture()
 const result=applyRevisionMutations(project,[
  {operation:'updateElement',elementId:e.id,changes:{latex:'I=V/R'}},
  {operation:'addTopic',pageId:other.id,topic:{id:'newTopic',title:'New',elements:[{id:'newElement',type:'text',text:'Example'}]}},
  {operation:'moveElement',elementId:e.id,topicId:'newTopic',index:0},
  {operation:'updateFormatting',targetId:e.id,changes:{formula:8}},
  {operation:'updateLayout',targetId:'newTopic',changes:{x:32,w:320}}
 ],geometry)
 const dest=find(project,'newTopic');assert.deepEqual(dest.elements.map(o=>o.id),[e.id,'newElement'])
 assert.equal(e.data.latex,'I=V/R');assert.equal(e.style.formula,8);assert.equal(dest.w,320)
 assert.equal(dest.elements[1].h,23);assert.equal(dest.elements[1].data.id,'newElement')
 assert.deepEqual(calls,[['measure','newElement',6],['clamp',e.id]])
 assert.deepEqual([...result.touched],[a.id,dest.id]);assert.deepEqual([...result.affected],[p.id,other.id])
 assert.equal(a.elements.length,0);assert.equal(b.elements.length,1)
})
test('revision mutation rejects inherited locks, geometry locks, bad formatting, duplicate IDs and bad insertion indices',()=>{
 const {project,p,a,b,e,geometry}=fixture()
 const apply=op=>applyRevisionMutations(project,[op],geometry)
 p.locked=true;assert.throws(()=>apply({operation:'updateElement',elementId:e.id,changes:{latex:'X'}}),/Locked target/);p.locked=false
 a.positionLock=true;assert.throws(()=>apply({operation:'updateLayout',targetId:a.id,changes:{x:5}}),/Locked geometry/);a.positionLock=false
 e.locked=true;assert.throws(()=>apply({operation:'moveTopic',topicId:a.id,pageId:p.id}),/Topic contains locked elements/);e.locked=false
 assert.throws(()=>apply({operation:'updateFormatting',targetId:a.id,changes:{body:0}}),/Invalid formatting/)
 assert.throws(()=>apply({operation:'addElement',topicId:a.id,element:{id:e.id,type:'text',text:'Duplicate'}}),/duplicate ID/)
 assert.throws(()=>apply({operation:'moveElement',elementId:e.id,topicId:b.id,index:99}),/Invalid insertion index/)
})
test('scoped replacement preserves existing display and rejects unauthorized content and formatting',()=>{
 const {project,a,b,e,f,geometry}=fixture(),t={kind:'topic',targetIds:[a.id],task:'edit',method:'Replace contents',format:false}
 const result=applyScopedMutations(project,envelope([{operation:'replaceContents',topicId:a.id,elements:[{id:e.id,type:'formula',latex:'I=V/R',display:false},{id:'newText',type:'text',text:'Notes'}]}]),t,geometry)
 assert.equal(a.elements[0].data.display,true);assert.equal(a.elements[0].data.latex,'I=V/R');assert.equal(a.elements[1].id,'newText')
 assert.deepEqual([...result.touched],[a.id]);assert.equal(result.removed.size,0);assert.equal(b.elements[0],f)
 const edit={...t,method:'Edit in place'}
 assert.throws(()=>applyScopedMutations(project,envelope([{operation:'updateElement',elementId:f.id,changes:{text:'Outside'}}]),edit,geometry),/Outside the authorized selection/)
 assert.throws(()=>applyScopedMutations(project,envelope([{operation:'updateElement',elementId:e.id,changes:{display:false}}]),edit,geometry),/Enable formatting/)
 assert.throws(()=>applyScopedMutations(project,envelope([{operation:'updateFormatting',targetId:e.id,changes:{align:'invalid'}}]),{...edit,format:true},geometry),/Invalid alignment/)
})
test('new scoped topic is bound to its authorized page and parent group',()=>{
 const {project,p,other,a,geometry}=fixture(),t={kind:'topic',targetIds:[a.id],task:'new',format:true,destination:p.id,parentId:a.id}
 const op={operation:'addTopic',pageId:p.id,topic:{id:'child',title:'Child',elements:[{id:'eq',type:'formula',latex:'x'}]}}
 assert.throws(()=>applyScopedMutations(project,envelope([{...op,pageId:other.id}]),t,geometry),/authorized destination page/)
 const state=applyScopedMutations(project,envelope([op,{operation:'updateFormatting',targetId:'eq',changes:{align:'center'}}]),t,geometry)
 const child=find(project,'child');assert.equal(child.groupId,a.groupId);assert.equal(a.foundation,true);assert.equal(project.groups.length,1)
 assert.equal(child.elements[0].style.align,'center');assert.deepEqual([...state.newBoxes],['child'])
 assert.throws(()=>applyScopedMutations(project,envelope([{...op,topic:{...op.topic,id:'nextChild',elements:[{id:'otherEq',type:'formula',latex:'y'}]}},{operation:'updateFormatting',targetId:a.id,changes:{align:'center'}}]),t,geometry),/Only the newly added box/)
})
