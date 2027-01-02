import {exportGrouped} from '../../domain/document/grouped-codec.mjs'
import {groupDividerDefaults} from '../../domain/document/defaults.mjs'
// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createGroups({appPort,dialogsPort,layoutPort,modelPort,studioPort,editCommands}){
const groupExport=()=>exportGrouped(modelPort.currentProject(),modelPort.uid)
const engineeringExample={schemaVersion:'2.0',document:{title:'Operational amplifiers',subject:'Circuits',requestedPages:1,importMode:'new',width:8.5,height:11,margins:[.1,.1,.1,.1],layout:{columnGap:0}},
 groups:[{id:'amplifiers',title:'Op-Amps',reference:'A',order:1,preferredPage:1,divider:{visible:true,weight:4,color:'#24566b',outline:true},boxes:[
 {id:'overview',label:'A',title:'Op-Amps',foundation:true,page:1,x:12,y:12,w:440,h:175,style:{border:1,padding:4},elements:[
 {id:'symbols',type:'table',title:'Variables',headers:[],widths:[30,70],rows:[['$V_i$','Input voltage'],['$V_o$','Output voltage'],['$A_v$','Closed-loop gain']],example:'Gain is dimensionless.',x:0,y:0,w:182},
 {id:'method',type:'procedure',x:193,y:0,w:230,steps:['Check negative feedback and linear operation.','For an ideal amplifier set $V_+=V_-$ and both input currents to zero.','Apply KCL and check output limits.']},
 {id:'aim',type:'text',text:'Aim — determine the output voltage and verify linear operation.',x:0,y:107,w:420}]},
 {id:'inv',label:'A1',title:'Inverting',w:330,elements:[{id:'gain',type:'formula',latex:'A_v=-\\frac{R_f}{R_i}',role:'main',style:{formula:10}},{id:'out',type:'formula',latex:'V_o=A_v V_i',role:'supporting',style:{formula:7}},{id:'plot',type:'graph',curves:['-2*x'],xMin:-1,xMax:1,yMin:-2,yMax:2,ratio:4}]},
 {id:'noninv',label:'A2',title:'Non-inverting',w:225,elements:[{id:'plusGain',type:'formula',latex:'A_v=1+R_f/R_g',role:'main'},{id:'note',type:'text',text:'Use the divider from the output to ground to find the feedback voltage.'}]}
 ]}]}
function groupPrompt(){
 return 'Use schemaVersion "2.0". Use complete groups with nested boxes and elements, never a topics array for version 2.0. Legacy 1.0 topics still import. Structure: groups → boxes → elements. All IDs are unique stable strings, independent of visible reference and label. Place the foundation first, followed by related boxes in reading order. Use group.order for topic order and preferredPage as a preference. Omit geometry for flexible Auto-Pack and avoid locks unless placement must stay fixed. Manual overlap is allowed by default. Auto-Pack searches for a collision-free layout without reducing font sizes. Use at most one foundation:true per group. Use document.importMode "new" for this initial sheet. Document width, height and margins [top,right,bottom,left] in inches. Pages are 1-based. Geometry x,y,w,h in CSS px (96/in), top-left relative to paper for boxes and inner padded area for elements. Omit geometry for automatic packing. Use manual:true to preserve a layout in automatic passes, positionLock and sizeLock to protect geometry. Divider weight, inset and vertical offset in px. Style body, formula and heading in pt. style.align: left, center or right. Border, padding, cell and spacing in px. Set layout.inside to 0 for automatic or 1–3 for internal columns. Use columns=0 for automatic page columns. For example, a table and procedure can share a row. Give formulas sufficient width. Table widths are percentages. Images require embedded base64 data URIs. Preserve explicit breaks with LaTeX aligned environments. Use main or supporting role for formula prominence. Equations never auto-wrap. Use intentional aligned LaTeX for multiline equations. Table headers may be omitted, widths are percentages, title and example optional. Graph curves use explicit multiplication and x. Use the exact properties and required lists in this JSON Schema.\n'+JSON.stringify(modelPort.schema2())
}
function groupTools(b){
 const g=modelPort.groupFor(b)
 return '<div class=groupTools>'+appPort.btn('Box settings')+(g?appPort.btn('Edit group')+appPort.btn('Select group')+appPort.btn('Add sub-box') +appPort.btn('Open branch'):'')+appPort.btn('Wrap in branch')+(modelPort.logicalMode()?appPort.btn('Move box to branch'):'')+'</div>'
}
function editGroup(create){
 const b=modelPort.currentBox(),g=create?null:modelPort.groupFor(b),d={...groupDividerDefaults,...g?.divider}
 const selectedBoxes=modelPort.selection.map(modelPort.find).filter(o=>o?.elements&&!modelPort.locked(o))
 dialogsPort.show(create?'New topic group':'Edit topic group',appPort.field('Title',g?.title||b?.title||'New group','title')+appPort.field('Reference',g?.reference||'','reference')+appPort.field('Order',g?.order??(modelPort.currentProject().groups||[]).length+1,'order')+appPort.field('Internal columns',g?.layout?.inside||0,'inside',[0,1,2,3])+
 '<h3>Boundaries</h3>'+appPort.field('Show divider',d.visible,'visible')+appPort.field('Outer border',d.outline,'outline')+appPort.field('Thickness (px)',d.weight,'weight')+appPort.field('Color',d.color,'color')+appPort.field('Vertical offset (px)',d.offset,'offset')+appPort.field('Inset each side (px)',d.inset,'inset')+
 (create?'<p>Selected boxes join this group. With no boxes selected, a foundation is created.</p>':'')+appPort.btn('Apply group','Apply group','primary'))
 appPort.actions['Apply group']=()=>{
 const {title,reference,order,inside,...divider}=dialogsPort.values()
 if(!title.trim()||divider.weight<=0||divider.inset<0||!/^#[0-9a-f]{6}$/i.test(divider.color))return alert('Enter a title, a hex color and valid line dimensions.')
 if(!create||selectedBoxes.length){
  appPort.change({type:'set-group',id:g?.id||modelPort.uid(),create,ids:selectedBoxes.map(t=>t.id),title,reference,order,inside:+inside,divider})
  dialogsPort.modal.close();return
 }
 appPort.runEdit(()=>editCommands.createGroupFoundation({title,reference,order,inside:+inside,divider},modelPort.selection[0]))
 dialogsPort.modal.close()
 }
}
appPort.actions['New topic group']=()=>editGroup(true)
appPort.actions['Edit group']=()=>editGroup(false)
appPort.actions['Select group']=()=>{
 const b=modelPort.currentBox();if(modelPort.logicalMode()){appPort.choose(modelPort.groupFor(b),true);return}modelPort.selection=modelPort.parent(b).boxes.filter(t=>t.groupId===b.groupId).map(t=>t.id);appPort.refresh()
}
 appPort.actions['Add sub-box']=()=>appPort.runEdit(()=>editCommands.addSubBox(modelPort.selection[0]))
appPort.actions['Box settings']=()=>{
 const b=modelPort.currentBox(),groups=modelPort.currentProject().groups||[]
 dialogsPort.show('Box settings',appPort.field('Visible label',b.label||'','label')+'<label>Topic group<select data-key=groupId><option value="">Ungrouped</option>'+groups.map(g=>'<option value="'+modelPort.esc(g.id)+'" '+(b.groupId===g.id?'selected':'')+'>'+modelPort.esc(g.title)+'</option>').join('')+'</select></label>'+appPort.field('Foundation',!!b.foundation,'foundation')+appPort.btn('Apply box','Apply box','primary'))
 appPort.actions['Apply box']=()=>{
 const v=dialogsPort.values()
 appPort.change({type:'set-box-group',id:b.id,values:v});dialogsPort.modal.close()
 }
}
function groupTree(p,branch,row){
 const list=p.boxes.filter(b=>b.groupId)
 return [...(modelPort.currentProject().groups||[])].sort((a,b)=>a.order-b.order).map(g=>{
 const items=list.filter(b=>b.groupId===g.id)
 if(!items.length)return ''
 return branch(studioPort.sectionKey(p,g.id),appPort.btn([g.reference,g.title].filter(Boolean).join(' · '),'topicGroup:'+items[0].id),
 items.map(b=>branch(b.id,row(b,layoutPort.groupLabel(b)),b.elements.map(e=>row(e)).join(''))).join(''))
 }).join('')
}
// Logical navigation is independent of page allocation, even for empty branches.
function branchTree(branch,row){
 if(!modelPort.logicalMode())return ''
 const index=modelPort.logicalIndex()
 const render=r=>{
  const o=r.object
  if(r.kind==='group')return branch(o.id,row(o,o.label?o.label+' · '+o.title:o.title),index.members(o.id).map(render).join(''))
  const page=modelPort.currentProject().pages.findIndex(p=>p.id===r.pageId)+1
  return branch(o.id,row(o,layoutPort.groupLabel(o)+' · P'+page),o.elements.map(e=>row(e)).join(''))
 }
 return index.members(null).filter(r=>r.kind==='group').map(render).join('')
}
function selectedBranch(){return modelPort.isBranch(modelPort.selected())?modelPort.selected():null}
function choices(exclude=[],root=true){
 const index=modelPort.logicalIndex()
 return (root?'<option value="">Document (root)</option>':'')+[...index.records.values()].filter(r=>r.kind==='group'&&!exclude.includes(r.object.id)&&!index.effectiveLock(r.object.id)).map(r=>'<option value="'+modelPort.esc(r.object.id)+'">'+modelPort.esc(modelPort.pathLabel(r.object.id))+'</option>').join('')
}
function branchInspector(g){
 const index=modelPort.logicalIndex(),topics=index.topics(g.id),pages=new Set(topics.map(r=>r.pageId))
 const disabled=modelPort.locked(g)?' disabled':''
 return '<p>'+modelPort.esc(modelPort.pathLabel(g.id))+'</p><p>'+topics.length+' content boxes · '+pages.size+' occupied pages</p>'+
 (modelPort.locked(g)?appPort.btn('Unlock branch'):'<div class=row>'+appPort.buttons('Branch settings|New child branch|Add branch box|Move branch|Promote branch|Demote branch|Branch earlier|Branch later')+'</div>')+
 (topics.length?'<div class=row>'+appPort.buttons('Select branch contents|Repack branch')+(modelPort.locked(g)?'':appPort.btn('Move / resize branch'))+'</div>':'<p>Planned branch - no printed space until content is added.</p>')+
 academicTools(g)+'<div class=remove><button data-cmd="Remove branch"'+disabled+'>Delete branch</button></div>'
}
function academicTools(o){
 if(!o||o.boxes)return ''
 const refs=o.helperRefs||[]
 return '<details'+(o.methodIds?.length||refs.length?' open':'')+'><summary>Academic references</summary>'+
 (o.methodIds?.length?'<p>'+o.methodIds.map(modelPort.esc).join(', ')+'</p>':'')+
 refs.map(r=>r.unresolved?'<p>Unresolved: '+modelPort.esc(r.label||r.targetId)+'</p>':appPort.btn('See '+(r.label||modelPort.pathLabel(r.targetId)||r.targetId),'select:'+r.targetId)).join('')+
 (!modelPort.locked(o)?appPort.btn('Edit academic references'):'')+'</details>'
}
function createBranch(parentId=null,wrapId=null){
 dialogsPort.show(wrapId?'Wrap box in branch':'New academic branch',appPort.field('Name','New branch','title')+
 (!wrapId?'<label>Parent branch<select data-key=parentId>'+choices()+'</select></label>':'')+
 appPort.btn('Create branch','Apply new branch','primary'))
 if(!wrapId)modelPort.$('[data-key=parentId]',dialogsPort.modal).value=parentId||''
 appPort.actions['Apply new branch']=()=>{
  const v=dialogsPort.values(),cmd={type:wrapId?'wrap-topic':'create-branch',id:modelPort.uid(),title:v.title.trim(),presentation:{},...(wrapId?{topicId:wrapId}:{parentId:v.parentId||null})}
  if(appPort.change(cmd))dialogsPort.modal.close()
 }
}
appPort.actions['New academic branch']=()=>createBranch()
appPort.actions['New child branch']=()=>createBranch(selectedBranch()?.id)
appPort.actions['Wrap in branch']=()=>createBranch(null,modelPort.currentBox()?.id)
appPort.actions['Move box to branch']=()=>{
 const b=modelPort.currentBox();if(!b)return
 dialogsPort.show('Move content box to branch','<label>Parent branch<select data-key=parentId>'+choices()+'</select></label><p>Only the logical relationship changes. Paper position is preserved.</p>'+appPort.btn('Apply box parent','Apply box parent','primary'))
 modelPort.$('[data-key=parentId]',dialogsPort.modal).value=b.groupId||''
 appPort.actions['Apply box parent']=()=>{if(appPort.change({type:'reparent-topic',id:b.id,parentId:dialogsPort.values().parentId||null}))dialogsPort.modal.close()}
}
appPort.actions['Open branch']=()=>{const g=modelPort.groupFor(modelPort.currentBox());if(g)appPort.choose(g,true)}
appPort.actions['Branch settings']=()=>{
 const g=selectedBranch();if(!g)return
 const p=g.presentation||{}
 dialogsPort.show('Branch settings',appPort.field('Name',g.title,'title')+appPort.field('Visible label',g.label||'','label')+
 appPort.field('Show branch heading',p.headingVisible!==false,'headingVisible')+appPort.field('Show branch boundary',p.borderVisible!==false,'borderVisible')+appPort.field('Compact presentation',!!p.compact,'compact')+appPort.field('Lock branch',!!g.locked,'locked')+appPort.btn('Apply branch settings','Apply branch settings','primary'))
 appPort.actions['Apply branch settings']=()=>{const {title,label,locked,...presentation}=dialogsPort.values();if(appPort.change({type:'set-branch',id:g.id,values:{title,label,locked,presentation}}))dialogsPort.modal.close()}
}
appPort.actions['Unlock branch']=()=>{const g=selectedBranch();if(g)appPort.change({type:'set-branch',id:g.id,values:{locked:false}})}
function branchMove(demote=false){
 const g=selectedBranch();if(!g)return
 const idx=modelPort.logicalIndex(),r=idx.records.get(g.id),excluded=idx.descendants(g.id).map(r=>r.object.id)
 const available=demote?idx.members(r.parentId).filter(r=>r.kind==='group'&&!excluded.includes(r.object.id)&&!idx.effectiveLock(r.object.id)).map(r=>'<option value="'+modelPort.esc(r.object.id)+'">'+modelPort.esc(modelPort.pathLabel(r.object.id))+'</option>').join(''):choices(excluded)
 if(!available){modelPort.notice('No unlocked sibling destination.');return}
 dialogsPort.show(demote?'Demote branch':'Move branch','<p>'+modelPort.esc(modelPort.pathLabel(g.id))+'</p><label>New parent<select data-key=parentId>'+available+'</select></label><p>Append after the existing children. Contents and their paper geometry stay unchanged.</p>'+appPort.btn('Apply branch move','Apply branch move','primary'))
 if(!demote)modelPort.$('[data-key=parentId]',dialogsPort.modal).value=r.parentId||''
 appPort.actions['Apply branch move']=()=>{if(appPort.change({type:demote?'demote-branch':'reparent-branch',id:g.id,parentId:dialogsPort.values().parentId||null}))dialogsPort.modal.close()}
}
appPort.actions['Move branch']=()=>branchMove()
appPort.actions['Demote branch']=()=>branchMove(true)
appPort.actions['Promote branch']=()=>{const g=selectedBranch();if(g)appPort.change({type:'promote-branch',id:g.id})}
for(const [cmd,delta] of [['Branch earlier',-1],['Branch later',1]])appPort.actions[cmd]=()=>{
 const g=selectedBranch();if(!g)return
 const idx=modelPort.logicalIndex(),r=idx.records.get(g.id),list=idx.members(r.parentId),i=list.indexOf(r),next=i+delta
 if(next>=0&&next<list.length)appPort.change({type:'reorder-branch',id:g.id,index:next})
}
appPort.actions['Remove branch']=()=>{const g=selectedBranch();if(g&&confirm('Delete this entire branch, including its content boxes?'))appPort.change({type:'remove-branch',id:g.id})}
appPort.actions['Select branch contents']=()=>{
 const g=selectedBranch();if(!g)return
 modelPort.selection=modelPort.branchTopics(g.id).map(b=>b.id);appPort.refresh()
}
appPort.actions['Move / resize branch']=()=>{
 const g=selectedBranch();if(!g)return
 dialogsPort.show('Move / resize branch','<p>Transform each page-local branch region around its top-left corner. Other content is not moved. Protected geometry and collisions reject the whole change.</p>'+appPort.field('Horizontal offset (px)',0,'dx')+appPort.field('Vertical offset (px)',0,'dy')+appPort.field('Width (%)',100,'sx')+appPort.field('Height (%)',100,'sy')+appPort.btn('Apply branch transform','Apply branch transform','primary'))
 appPort.actions['Apply branch transform']=()=>{
  const v=dialogsPort.values()
  if(appPort.runEdit(()=>editCommands.transformBranch(g.id,{dx:Number(v.dx),dy:Number(v.dy),sx:Number(v.sx)/100,sy:Number(v.sy)/100})))dialogsPort.modal.close()
 }
}
appPort.actions['Add branch box']=()=>{
 const g=selectedBranch();if(!g)return
 const pages=modelPort.currentProject().pages.filter(p=>!modelPort.locked(p))
 dialogsPort.show('Add content box',appPort.field('Title','New content box','title')+'<label>Page<select data-key=pageId>'+pages.map(p=>'<option value="'+modelPort.esc(p.id)+'">Page '+(modelPort.currentProject().pages.indexOf(p)+1)+'</option>').join('')+'</select></label>'+appPort.btn('Create content box','Apply branch box','primary'))
 appPort.actions['Apply branch box']=()=>{const v=dialogsPort.values();appPort.runEdit(()=>editCommands.addBranchTopic(g.id,v.pageId,v.title));dialogsPort.modal.close()}
}
appPort.actions['Edit academic references']=()=>{
 const o=modelPort.selected();if(!o)return
 const index=modelPort.logicalIndex(),items=[...index.records.values()].map(r=>r.object)
 const refs=(o.helperRefs||[]).map(r=>r.targetId+' | '+(r.label||'')).join('\n')
 dialogsPort.show('Academic references','<label>External method IDs (one per line)<textarea id=academicMethods>'+modelPort.esc((o.methodIds||[]).join('\n'))+'</textarea></label><label>Helper references (target ID | optional printed label)<textarea id=academicHelpers>'+modelPort.esc(refs)+'</textarea></label><label>Find helper target<select id=helperChoice>'+items.map(t=>'<option value="'+modelPort.esc(t.id)+'">'+modelPort.esc(modelPort.pathLabel(t.id))+'</option>').join('')+'</select></label>'+appPort.btn('Add helper target')+appPort.btn('Apply academic references','Apply academic references','primary'))
 appPort.actions['Add helper target']=()=>{const box=modelPort.$('#academicHelpers');box.value+=(box.value?'\n':'')+modelPort.$('#helperChoice').value+' | '}
 appPort.actions['Apply academic references']=()=>{
  const lines=id=>modelPort.$(id).value.split('\n').map(s=>s.trim()).filter(Boolean)
  const methodIds=lines('#academicMethods'),helperRefs=lines('#academicHelpers').map(line=>{const [targetId,...tail]=line.split('|').map(s=>s.trim()),label=tail.join('|').trim(),old=o.helperRefs?.find(r=>r.targetId===targetId);return {targetId,...(label?{label}:{}),...(old?.unresolved&&!index.records.has(targetId)?{unresolved:true}:{})}})
  if(appPort.change({type:'set-academic-links',id:o.id,values:{methodIds,helperRefs}}))dialogsPort.modal.close()
 }
}
 return Object.freeze({
  engineeringExample,
  groupExport,
  groupPrompt,
  groupTools,
  groupTree,branchTree,branchInspector,academicTools
 })
}
