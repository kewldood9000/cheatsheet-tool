import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,page,box,element} from '../../src/domain/document/defaults.mjs'
import {find,objects} from '../../src/domain/document/queries.mjs'
import {createDocumentStore} from '../../src/application/session/document-store.mjs'
import {createEditCommands} from '../../src/application/document/edit-commands.mjs'

const numbers={enabled:true,corner:'Bottom right',format:'1/4',size:6,font:'Regular',color:'#222222',offset:3,start:1,skip:false,alternate:false,omit:true,reserved:false}
function fixture({noSpace=false,locked=false,decodeImage}={}){
 let n=0;const uid=()=>`edit${++n}`,project=fresh(uid)
 const first=project.pages[0],second=page(uid),a=box(uid),b=box(uid),text=element(uid,'text'),table=element(uid,'table'),image=element(uid,'diagram')
 a.elements.push(text,table,image);first.boxes.push(a);second.boxes.push(b);project.pages.push(second);b.locked=locked
 project.groups=[{id:'group',title:'Group'}];a.groupId='group';a.foundation=true
 const writes=[],calls=[],pending=[]
 const session=createDocumentStore({initial:project,persist:doc=>writes.push(doc)})
 const commands=createEditCommands({session,uid,decodeImage:decodeImage||((file)=>new Promise((resolve,reject)=>pending.push({file,resolve,reject}))),geometry:{
  area:()=>({x:30,y:40,w:200,h:300}),measure:(o,s,p)=>{calls.push(['measure',o.id]);return {h:52}},
  place:(o,a,others,gap)=>{calls.push(['place',o.id,others.map(t=>t.id),gap]);return noSpace?null:{x:20,y:30}},
  clamp:o=>calls.push(['clamp',o.id]),fitTopic:o=>calls.push(['fit',o.id]),constrainTopic:(o,old,w,h)=>{calls.push(['constrain',o.id,old.w,w,h])},
  remeasure:o=>{calls.push(['remeasure',o.id]);o.h=61}
 }})
 return {commands,session,uid,first,second,a,b,text,table,image,writes,calls,pending}
}

test('insertion measures detached content, chooses selected topic/page and commits once',()=>{
 const f=fixture(),before=f.session.snapshot(),record=element(f.uid,'formula'),original=structuredClone(record)
 const added=f.commands.add(record,f.text.id),inserted=find(f.session.snapshot(),record.id)
 assert.equal(added.commit.changed,true);assert.deepEqual(added.result,[record.id]);assert.deepEqual(record,original)
 assert.equal(inserted.w,200);assert.equal(inserted.h,52);assert.equal(inserted.x,20)
 assert.equal(f.session.snapshot().pages[0].boxes[0].elements.at(-1).id,record.id)
 assert.equal(f.writes.length,1);assert.equal(f.session.history().undo,1);f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
 const topic=box(f.uid);f.commands.add(topic,f.second.id)
 assert.equal(f.session.snapshot().pages[1].boxes.at(-1).id,topic.id)
})

test('no-space fallback clamps and fits; locked or absent destinations reject atomically',()=>{
 const f=fixture({noSpace:true,locked:true}),record=element(f.uid,'text'),before=f.session.snapshot()
 assert.throws(()=>f.commands.add(record,f.b.id),/unlocked topic/)
 assert.throws(()=>f.commands.add(record,f.first.id),/unlocked topic/)
 assert.equal(f.session.snapshot(),before);assert.deepEqual(f.writes,[])
 f.commands.add(record,f.a.id)
 assert.deepEqual(f.calls.slice(-2),[['clamp',record.id],['fit',f.a.id]])
 assert.equal(find(f.session.snapshot(),record.id).x,30);assert.equal(find(f.session.snapshot(),record.id).y,40)
})

test('copy/paste renews every descendant identity, clears copied foundation and commits one history item',()=>{
 const f=fixture(),before=f.session.snapshot(),source=find(before,f.a.id),{result}=f.commands.paste([source,source],f.second.id),current=f.session.snapshot()
 assert.equal(result.length,2);assert.deepEqual(current.pages[1].boxes.slice(1).map(b=>b.id),result)
 const ids=objects(current).map(o=>o.id);assert.equal(new Set(ids).size,ids.length)
 for(const id of result){const b=find(current,id);assert.equal(b.groupId,'group');assert.equal(b.foundation,false);assert.deepEqual(b.elements.map(e=>e.data),source.elements.map(e=>e.data))}
 assert.deepEqual(find(current,f.a.id),source);assert.equal(f.session.history().undo,1);assert.equal(f.writes.length,1)
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
})

test('destination move keeps identity and data and rejects a locked or incompatible target',()=>{
 const f=fixture(),original=find(f.session.snapshot(),f.text.id)
 assert.throws(()=>f.commands.move(f.text.id,f.second.id),/Invalid destination/);assert.deepEqual(f.writes,[])
 f.commands.move(f.text.id,f.b.id);assert.deepEqual(find(f.session.snapshot(),f.text.id),original)
 assert.equal(f.session.snapshot().pages[1].boxes[0].elements[0].id,f.text.id)
 const locked=fixture({locked:true});assert.throws(()=>locked.commands.move(locked.a.id,locked.b.id),/Destination locked/);assert.deepEqual(locked.writes,[])
})

test('live field changes share an isolated candidate; content validation and geometry ports are explicit',()=>{
 const f=fixture(),before=f.session.snapshot(),first=f.commands.updateLiveField(f.text.id,'data.text','First'),second=f.commands.updateLiveField(f.text.id,'data.text','Second')
 assert.equal(first.project,second.project);assert.equal(f.commands.isLive(first.project),true);assert.equal(find(second.project,f.text.id).data.text,'Second')
 assert.equal(f.session.snapshot(),before);assert.deepEqual(f.writes,[]);assert.deepEqual(f.calls.slice(-2),[['remeasure',f.text.id],['remeasure',f.text.id]])
 f.commands.finishLive();assert.equal(find(f.session.snapshot(),f.text.id).data.text,'Second');assert.equal(f.session.history().undo,1)
 const geometry=f.commands.updateLiveField(f.a.id,'w',150);assert.equal(geometry.kind,'geometry');assert.deepEqual(f.calls.at(-1),['constrain',f.a.id,f.a.w,150,f.a.h])
 f.commands.cancelLive();assert.equal(find(f.session.snapshot(),f.a.id).w,f.a.w)
})

test('invalid live fields do not corrupt candidate; cancellation and stale commit leave latest snapshot intact',()=>{
 const f=fixture(),before=f.session.snapshot()
 assert.throws(()=>f.commands.updateLiveField(f.table.id,'data.rows','not JSON'),SyntaxError)
 assert.deepEqual(f.commands.beginLive(f.table.id),before)
 assert.throws(()=>f.commands.updateLiveField(f.table.id,'style.font','bad < font'),/Invalid style/)
 f.commands.cancelLive();assert.equal(f.session.snapshot(),before)
 const pending=f.commands.updateLiveField(f.text.id,'data.text','Pending')
 f.commands.add(box(f.uid),f.first.id);assert.equal(f.commands.isLive(pending.project),false)
 assert.throws(()=>f.commands.finishLive(),/changed or the request was canceled/);assert.equal(f.session.history().undo,1)
 assert.equal(find(f.session.snapshot(),f.text.id).data.text,f.text.data.text);assert.equal(f.commands.hasLive,false)
})

test('deferred diagram/image decode is isolated, writes original dimensions/ratio, rejects stale and superseded uploads',async()=>{
 const f=fixture(),before=f.session.snapshot(),upload=f.commands.replaceImage(f.image.id,'a')
 assert.equal(f.session.snapshot(),before);assert.deepEqual(f.writes,[])
 const src='data:image/png;base64,AAAA';f.pending.shift().resolve({src,width:320,height:160})
 const result=await upload;assert.equal(result.kind,'committed');const image=find(f.session.snapshot(),f.image.id)
 assert.deepEqual(image.originalSize,[320,160]);assert.equal(image.data.ratio,2);assert.equal(image.data.src,src);assert.equal(image.imageMode,'Contain');assert.equal(image.h,52)
 const old=f.commands.replaceImage(f.image.id,'old'),newer=f.commands.replaceImage(f.image.id,'new');f.pending.shift().resolve({src,width:1,height:1});assert.equal((await old).kind,'stale')
 f.commands.add(box(f.uid),f.first.id);f.pending.shift().resolve({src,width:8,height:4});assert.equal((await newer).kind,'stale')
 assert.deepEqual(find(f.session.snapshot(),f.image.id),image);assert.equal(f.writes.length,2)
 const failed=f.commands.replaceImage(f.image.id,'bad');f.pending.shift().reject(Error('decode'));assert.deepEqual(await failed,{kind:'failed',message:'Cannot decode image',diagnostic:{code:'IMAGE_FAILURE',category:'adapter',severity:'error',operation:'image.decode',targetIds:[f.image.id],message:'The image could not be decoded.'}});assert.equal(f.writes.length,2)
})

test('new group foundation and sub-box share a group and are atomic; locked insertion rolls back group',()=>{
 const f=fixture({locked:true}),config={title:'New group',reference:'A',order:1,inside:2,divider:{color:'#223e56'}}
 const {result:[foundation]}=f.commands.createGroupFoundation(config,f.first.id),topic=find(f.session.snapshot(),foundation),group=f.session.snapshot().groups.find(g=>g.id===topic.groupId)
 assert.equal(topic.foundation,true);assert.equal(group.title,config.title)
 const {result:[sub]}=f.commands.addSubBox(foundation);assert.equal(find(f.session.snapshot(),sub).groupId,group.id);assert.ok(!find(f.session.snapshot(),sub).foundation)
 // A locked topic's parent page is unlocked (legacy insertion rule). Lock the page.
 const {token,draft}=f.session.begin();draft.pages[1].locked=true;f.session.commit(token,draft)
 const before=f.session.snapshot();assert.throws(()=>f.commands.createGroupFoundation(config,f.second.id),/unlocked topic/);assert.equal(f.session.snapshot(),before)
})

test('page setup retains occupied overflow pages, clamps only unlocked topics and supports undo',()=>{
 const f=fixture({locked:true}),before=f.session.snapshot(),input={width:8.5,height:11,margins:[.2,.2,.2,.2],count:1,enabled:true,corner:'Top left'}
 const problem=f.commands.pageSetupProblem({...input,count:0})
 assert.equal(problem.message,'Check margins and choose 1-100 pages.');assert.equal(problem.code,'PAGE_SETUP_LIMITS')
 assert.throws(()=>f.commands.pageSetup({...input,count:0},numbers),/Check margins/);assert.equal(f.session.snapshot(),before)
 f.commands.pageSetup(input,numbers);const after=f.session.snapshot()
 assert.equal(after.pages.length,2);assert.equal(after.targetPages,1);assert.equal(after.numbers.corner,'Top left');assert.deepEqual(f.calls,[['clamp',f.a.id]])
 f.commands.pageSetup({...input,count:3},numbers);assert.equal(f.session.snapshot().pages.length,3);assert.equal(f.session.snapshot().targetPages,undefined)
 f.session.step('undo');assert.deepEqual(f.session.snapshot(),after);f.session.step('undo');assert.deepEqual(f.session.snapshot(),before)
})

test('discrete content and alignment commands protect locked content and preserve native identity',()=>{
 const f=fixture({locked:true}),initial=f.session.snapshot(),t=f.text.id
 f.session.execute({type:'replace-text',from:'Text',to:'Changed'})
 assert.equal(find(f.session.snapshot(),t).data.text,'Changed');assert.equal(find(f.session.snapshot(),f.b.id).title,find(initial,f.b.id).title)
 f.session.execute({type:'assign-section',ids:[f.a.id],name:' Circuit '});assert.equal(find(f.session.snapshot(),f.a.id).section,'Circuit')
 assert.throws(()=>f.session.execute({type:'assign-section',ids:[f.a.id,f.b.id],name:'No'}),/unlocked topics/)
 f.session.execute({type:'align',direction:'Left',ids:[f.a.id,f.b.id]});assert.deepEqual(find(f.session.snapshot(),f.b.id),find(initial,f.b.id))
 f.session.execute({type:'reset-overrides',id:t});assert.deepEqual(find(f.session.snapshot(),t).style,{})
})
