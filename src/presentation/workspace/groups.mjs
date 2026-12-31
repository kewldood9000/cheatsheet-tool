import {exportGrouped} from '../../domain/document/grouped-codec.mjs'
import {groupDividerDefaults} from '../../domain/document/defaults.mjs'
// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createGroups({appPort,dialogsPort,layoutPort,modelPort,studioPort}){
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
 return '<div class=groupTools>'+appPort.btn('Box settings')+(g?appPort.btn('Edit group')+appPort.btn('Select group')+appPort.btn('Add sub-box'):'')+'</div>'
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
 appPort.change(project=>{
 const item={id:modelPort.uid()}
 Object.assign(item,{title,reference,order,layout:{...item.layout,inside:+inside},divider})
 ;(project.groups??=[]).push(item)
 appPort.insert({...modelPort.box(),title,groupId:item.id,foundation:true},project)
 })
 dialogsPort.modal.close()
 }
}
appPort.actions['New topic group']=()=>editGroup(true)
appPort.actions['Edit group']=()=>editGroup(false)
appPort.actions['Select group']=()=>{
 const b=modelPort.currentBox();modelPort.selection=modelPort.parent(b).boxes.filter(t=>t.groupId===b.groupId).map(t=>t.id);appPort.refresh()
}
appPort.actions['Add sub-box']=()=>appPort.change(project=>appPort.insert({...modelPort.box(),groupId:modelPort.currentBox(project).groupId,title:'New sub-box'},project))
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
 return Object.freeze({
  engineeringExample,
  groupExport,
  groupPrompt,
  groupTools,
  groupTree
 })
}
