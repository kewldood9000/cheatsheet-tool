// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createSurfaces({appPort,dialogsPort,modelPort,workspacePort}){
// Share presentation without replacing controls that own draft values or selection ranges.
const dialogActions={
 'New project':'Create','Page setup':'Apply page setup','Page numbers':'Apply numbering',
 'Global formatting':'Apply style','Layout settings':'Review settings',
 'Text and formula sizes':'Apply sizes','Packing and fit limits':'Preview cram',
 'Auto-Fill':'Preview fill','Find and replace':'Replace all','Draw on page':'Ink apply',
 'Edit drawing':'Ink apply','Import content':'Preview import','Export Content':'Download export',
 'New topic group':'Apply group','Edit topic group':'Apply group','Box settings':'Apply box',
 'Review layout':'Apply layout'
}
function dialogFrame(d,title,html,kind='standard'){
 if(d===dialogsPort.modal)pageObserver.disconnect()
 d.className='ui-dialog surface'
 d.dataset.surface=kind
 d.removeAttribute('aria-label')
 d.setAttribute('aria-labelledby',d===dialogsPort.modal?'dialogTitle':'referenceTitle')
 d.innerHTML='<div class="ui-dialog-head"><h2 class="ui-heading" tabindex="-1" id="'+d.getAttribute('aria-labelledby')+'">'+title+'</h2><button type="button" class="dismiss ui-button ui-icon" aria-label="Close" title="Close" '+(d===dialogsPort.modal?'data-cmd="Close"':'')+'>'+workspacePort.chromeIcon('M6 6l12 12M18 6L6 18')+'</button></div><div class="ui-dialog-body">'+html+'</div><div class="ui-dialog-foot"></div>'
 const body=modelPort.$('.ui-dialog-body',d),foot=modelPort.$('.ui-dialog-foot',d)
 const action=dialogActions[title],commit=action&&modelPort.$('[data-cmd="'+action+'"]',body)
 const cancel=modelPort.$('[data-cmd="Close"]',body)
 const alternate=modelPort.$('[data-cmd="Reset paper"],[data-cmd="Save limits"],[data-cmd="Save format"],#zeroAll',body)
 if(alternate)foot.append(alternate)
 if(cancel)foot.append(cancel)
 else if(commit)foot.insertAdjacentHTML('beforeend',appPort.btn('Cancel','Close'))
 if(commit){commit.classList.add('primary');foot.append(commit)}
 if(title==='Layout settings')body.querySelector('[data-cmd="Save Layout Preset"]').parentElement.classList.add('presetTools')
 if(title==='Review layout'&&commit)d.dataset.surface='comparison'
 else if(body.querySelector('.split,.formatGrid,#expanded,#imageEdit'))d.dataset.surface='wide'
 else if(body.querySelector('#raw,#typeRows'))d.dataset.surface='medium'
 if(kind==='reference')modelPort.$('.dismiss',d).onclick=()=>d.close()
 d.scrollTop=0
 return body
}
function focusSurface(d){
 const body=modelPort.$('.ui-dialog-body',d)
 if(!body)return
 const target=modelPort.all('input:not([type=file]),textarea,select,[contenteditable="true"]',body)
   .find(n=>n.getClientRects().length&&!n.disabled&&!n.closest('.mini,.page'))
 const first=target||modelPort.$('.ui-heading',d)
 first.focus({preventScroll:true})
}
function styleControls(root){
 if(root.nodeType!==1||root.closest('.mini,.page,.katex,.visual,#proofPages,.sheet'))return
 const query='label,input,textarea,select,button'
 for(const n of [...(root.matches(query)?[root]:[]),...modelPort.all(query,root)]){
   if(n.closest('.mini,.page,.katex,.visual,#proofPages,.sheet'))continue
   if(n.matches('button')){
     n.classList.add('ui-button')
     if(n.classList.contains('primary'))n.classList.add('ui-primary')
     if(['Delete','Delete drawing'].includes(n.dataset.cmd))n.classList.add('ui-danger')
   }else if(n.matches('label')){
     n.classList.add(n.querySelector('input[type=checkbox]')?'ui-check':'ui-field')
   }else if(!n.matches('[type=checkbox],[type=radio],[type=range]'))n.classList.add('ui-input')
 }
}
function watchSurface(root){
 const observer=new MutationObserver(records=>{
   for(const change of records){
     if(change.target.closest('.page,.mini,.visual,.katex,#proofPages,select'))continue
     for(const node of change.addedNodes)if(node.isConnected)styleControls(node)
   }
 })
 observer.observe(root,{childList:true,subtree:true})
 return observer
}
for(const el of modelPort.all('dialog,#editor,#formatPanel'))watchSurface(el)
// A miniature may outlive the temporary document used to render its proposal.
// Retain its own paper dimensions and resize only the preview wrapper and clone.
const previewSizes=new WeakMap()
const pageObserver=new ResizeObserver(entries=>{
 for(const {target} of entries)sizeDialogPages(target)
})
function sizeDialogPages(host){
 const paper=previewSizes.get(host)
 if(!paper||!host.clientWidth)return
 const width=Math.min(paper.width,host.clientWidth)
 for(const n of host.querySelectorAll(':scope > .mini')){
   n.style.width=width+'px'
   n.style.height=width*paper.ratio+'px'
   n.firstElementChild.style.transform='scale('+width/paper.pixels+')'
 }
}
function fitDialogPages(host,width,project=modelPort.currentProject()){
 previewSizes.set(host,{width,ratio:project.height/project.width,pixels:project.width*96})
 pageObserver.observe(host)
 sizeDialogPages(host)
}
 return Object.freeze({
  dialogFrame,
  fitDialogPages,
  focusSurface,
  styleControls
 })
}
