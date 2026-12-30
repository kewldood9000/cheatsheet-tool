// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createAutomatic({appPort,dialogsPort,layoutPort,modelPort,renderPort,revisionsPort,studioPort,timerPort,resultMemory}){
// Workspace layout orchestration. Search receives an isolated candidate project.
function validateAutomatic(scope,mode,opts,contract,beforeWarnings=[],project=modelPort.currentProject()){
 const {find,siblings}=modelPort.projectQueries(project)
 if(contract)contract.assert(project)
 const warnings=layoutPort.validate(project)
 const known=new Set(beforeWarnings.map(w=>JSON.stringify(w)))
 const failures=mode==='fit'?[]:layoutPort.problems(scope,warnings)
 // A neighbor can own the collision warning even if the selected topic
 // caused it. Do not allow any new warning outside the authorized scope.
 for(const w of warnings)if(!known.has(JSON.stringify(w)))failures.push(w)
 for(const t of scope.roots)if(mode!=='fit'&&!t.boxes){
 const moved=find(t.id)
 if(siblings(moved).some(u=>u!==moved&&layoutPort.hit(moved,u)))failures.push([t.id,'Overlap'])
 }
 modelPort.check(!failures.length,'Cannot apply this layout: '+failures[0]?.[1]+'. Check available space and locked content.')
 if(mode==='cram')modelPort.check([...layoutPort.layoutIndex(project)].every(([id,r])=>!scope.idsInScope.has(id)||layoutPort.layoutTypeChannels(r,project).every(ch=>ch.points>=opts.minimum-.001)),'The rendered type would fall below the selected minimum.')
 return warnings
}
// Build on an explicit project, including revision candidates. A revision
// reflow is part of its enclosing transaction, not an independent undo entry.
function documentLayoutCandidate(project,mode,options={}){
 const warnings=renderPort.withRenderedCandidate(project,()=>layoutPort.validate(project)),draft=modelPort.copy(project)
 const opts={...layoutPort.autoOptions(draft),...options},scope=layoutPort.autoScope('document',[],draft)
 if(mode==='cram'){opts.minimum=Math.max(opts.minimum,draft.style.minimum);if(opts.shrink===false)opts.text=opts.formula=false}
 const contract=layoutPort.layoutContract(project,scope,mode,opts)
 const run=layoutPort.searchLayout(scope,mode,opts,warnings,draft)
 while(!run.next().done){}
 renderPort.withRenderedCandidate(draft,()=>validateAutomatic(scope,mode,opts,contract,warnings,draft))
 return draft
}
function runDocumentTool(mode,options={}){
 const {source,token}=modelPort.projectSession.begin('layout')
 try{modelPort.projectSession.commit(token,documentLayoutCandidate(source,mode,options));renderPort.draw()}
 catch(error){modelPort.projectSession.cancel(token);throw error}
}
function autoFill(options){runDocumentTool('fill',options)}
function cram(){runDocumentTool('cram',{gap:0})}

let autoPreferences={}
function configurePreferences(value){autoPreferences={...value}}
function toolSettings(mode){
 const scope=modelPort.selectionScope(),config={...layoutPort.autoOptions(),...autoPreferences}
 config.minimum=Math.max(modelPort.currentProject().style.minimum,config.minimum)
 config.target=modelPort.targetCount()
 const fill=mode==='fill',global=scope.kind==='document'
 dialogsPort.show(fill?'Auto-Fill':'Packing and fit limits','<p id=autoTarget></p>'+
 (fill?appPort.field('Increase text',config.text,'text')+appPort.field('Increase formulas',config.formula,'formula')+
 appPort.field('Maximum increase over baseline (pt)',config.boost,'boost')+
 (['page','document'].includes(scope.kind)?appPort.field('Stop at printed-content coverage (%)',config.goal,'goal'):'')+
 (!scope.targets[0]?.data?appPort.field('Restore comfortable element spacing',config.spacing,'spacing'):''):
 (!scope.targets[0]?.data?appPort.field('Pack and Cram gap (px)',config.gap,'gap'):'')+
 '<h3>Auto-Cram</h3>'+(global?appPort.field('Target pages for this preview',config.target,'target'):'<p>Fit inside the selected bounds only.</p>')+
 appPort.field('Minimum type (pt)',config.minimum,'minimum')+'<small>Document minimum: '+modelPort.currentProject().style.minimum+' pt. Change it under Styles in document mode.</small>'+
 appPort.field('Allow smaller type',autoPreferences.shrink??true,'shrink')+
 appPort.field('Reduce text and headings',autoPreferences.cramText??true,'cramText')+appPort.field('Reduce formulas',autoPreferences.cramFormula??true,'cramFormula'))+
 '<p id=autoError role=status></p><div class=row>'+(fill?appPort.btn('Preview Auto-Fill','Preview fill','primary'):appPort.btn('Preview Auto-Cram','Preview cram','primary')+appPort.btn('Save spacing and type limits','Save limits'))+appPort.btn('Cancel','Close')+'</div>')
 modelPort.$('#autoTarget').textContent=scope.label+' · '+(global?modelPort.targetCount()+' allocated pages':'Only this selection will change')
 if(!fill){const shrink=modelPort.$('[data-key=shrink]',dialogsPort.modal),sync=()=>{for(const key of ['cramText','cramFormula'])modelPort.$('[data-key='+key+']',dialogsPort.modal).disabled=!shrink.checked};shrink.onchange=sync;sync()}
}
function readLimits(mode){
 const v=dialogsPort.values()
 const problem=msg=>{modelPort.$('#autoError').textContent=msg}
 if(modelPort.all('input[type=number]',dialogsPort.modal).some(n=>!n.value||!Number.isFinite(+n.value)))return problem('Enter a number for each limit.')
 if(mode==='fill'){
 if(!v.text&&!v.formula)return problem('Choose text or formulas to expand.')
 if(v.boost<.1||v.boost>12||v.goal<1||v.goal>100)return problem('Use 0.1–12 pt and 1–100% utilization.')
 }else{
 if(v.gap<0||v.gap>24||v.minimum<modelPort.currentProject().style.minimum||v.minimum>100)return problem('Use 0–24 px gaps and at least the document minimum.')
 if('target' in v&&(!Number.isInteger(v.target)||v.target<1||v.target>modelPort.currentProject().pages.length))return problem('Choose a whole page count within the existing document.')
 }
 const {target,...prefs}=v
 configurePreferences({...autoPreferences,...prefs})
 if(mode==='save'){dialogsPort.modal.close();return}
 return previewAutomatic(mode,target)
}
function previewAutomatic(mode,target,group,resolved){
 const {source,draft,token}=modelPort.projectSession.begin("layout"),orig=modelPort.selection.slice(),sourceSnapshot=JSON.stringify(source)
 const opts={...layoutPort.autoOptions(),...autoPreferences,target:target??modelPort.targetCount()}
 opts.minimum=Math.max(opts.minimum,source.style.minimum)
 if(mode==='cram'){opts.text=(opts.shrink??true)&&(opts.cramText??true);opts.formula=(opts.shrink??true)&&(opts.cramFormula??true)}
 opts.group=group
 const kind=group?'multiple':resolved?.kind||modelPort.selectionScope().kind
 const ids=group?modelPort.boxes().filter(b=>b.groupId===group).map(b=>b.id):resolved?.ids||orig
 const sourceRevision=revisionsPort.revisionKey(),key=JSON.stringify([mode,ids,opts,sourceRevision])
 const roots=kind==='document'?source.pages:ids.map(modelPort.find).filter(Boolean),affected=roots.flatMap(o=>o.boxes||[o]),count=affected.reduce((n,o)=>n+(o.elements?.length||1),0)
 const large=affected.length>70||count>260||(['cram','fill','fit'].includes(mode)&&(affected.length>16||count>100))
 studioPort.proposal=null
 dialogsPort.show('Review layout','<p id=working role=status>Measuring layout…</p>'+appPort.btn('Cancel','Close'))
 const marker=modelPort.$('#working')
 let scope,run,contract
 const beforeWarnings=layoutPort.validate()
 function resume(){
 if(!dialogsPort.modal.open||!marker.isConnected){modelPort.projectSession.cancel(token);run?.return();return}
 if(!modelPort.projectSession.isCurrent(token)){modelPort.projectSession.cancel(token);run?.return();marker.textContent='Layout preview is stale. Run the tool again.';return}
 try{
 scope??=layoutPort.autoScope(kind,ids,draft)
 if(group)scope.pages=draft.pages
 contract??=layoutPort.layoutContract(source,scope,mode,opts)
 run??=layoutPort.searchLayout(scope,mode,opts,beforeWarnings,draft)
 let outcome
 if(resultMemory.matches(key))outcome={value:'This layout already reflects these settings.',done:true}
 else {
 const start=timerPort.now()
 do{outcome=run.next()}while(!outcome.done&&(!large||timerPort.now()-start<35))
 }
 if(!outcome.done)return new Promise(resolve=>setTimeout(()=>resolve(resume()),0))
 const changed=JSON.stringify(draft)!==sourceSnapshot
 const note=outcome.value
 if(!changed){
 marker.textContent=note+' No changes to apply.'
 marker.className='cramNote'
 modelPort.projectSession.cancel(token)
 return
 }
 studioPort.propose(draft,null,{scope,mode,opts,contract,beforeWarnings},token)
 if(!studioPort.proposal)return
 const info=document.createElement('p')
 info.className='cramNote'
 info.textContent=note+' '+(group?'Related topics':resolved?.label||modelPort.selectionScope().label)+(scope.global?' · '+opts.target+' allocated pages':'')
 modelPort.$('#delta').parentElement.after(info)
 const apply=modelPort.$('[data-cmd="Apply layout"]',dialogsPort.modal)
 apply.onclick=e=>{
 e.stopPropagation()
 if(!studioPort.proposal)return
 const before=modelPort.projectSession.history().generation
 appPort.actions['Apply layout']()
 if(modelPort.projectSession.history().generation!==before)resultMemory.remember(JSON.stringify([mode,ids,opts,revisionsPort.revisionKey()]))
 }
 }catch(error){modelPort.projectSession.cancel(token);marker.textContent=error.message}
 }
 return resume()
}
// Context buttons historically apply immediately; keep that interaction but
// use the same draft, contract and rendered checks as the reviewed commands.
function immediateAutomatic(mode,kind,ids){
 const {source:before,draft,token}=modelPort.projectSession.begin("layout"),warnings=layoutPort.validate()
 try{
   const opts={...layoutPort.autoOptions(draft),...autoPreferences},scope=layoutPort.autoScope(kind,ids,draft),contract=layoutPort.layoutContract(before,scope,mode,opts)
   const run=layoutPort.searchLayout(scope,mode,opts,warnings,draft);let outcome;do{outcome=run.next()}while(!outcome.done)
   if(JSON.stringify(draft)===JSON.stringify(before)){modelPort.projectSession.cancel(token);modelPort.notice(outcome.value);return}
   modelPort.checkProject(draft);renderPort.withRenderedCandidate(draft,()=>validateAutomatic(scope,mode,opts,contract,warnings,draft));modelPort.projectSession.commit(token,draft);appPort.refresh();modelPort.notice(outcome.value)
 }catch(error){modelPort.projectSession.cancel(token);modelPort.notice(error.message)}
}
function contextAutomatic(mode,o,immediate=false){
 if(!o){modelPort.notice('Select an existing target first.');return}
 const kind=o.data?'element':o.elements?'topic':'page',ids=[o.id],label=o.data?'Selected element':o.elements?'Selected topic':'Page '+(modelPort.currentProject().pages.indexOf(o)+1)
 return immediate?immediateAutomatic(mode,kind,ids):previewAutomatic(mode,undefined,undefined,{kind,ids,label})
}
Object.assign(appPort.actions,{
 'Auto-Pack':()=>previewAutomatic('pack'),
 'Auto-Fill':()=>toolSettings('fill'),
 'Preview fill':()=>readLimits('fill'),
 'Auto-Cram':()=>previewAutomatic('cram'),
 'Fit limits':()=>toolSettings('limits'),
 'Save limits':()=>readLimits('save'),
 'Preview cram':()=>readLimits('cram'),
 'Auto-Fit':()=>previewAutomatic('fit'),
 'Fit element':()=>contextAutomatic('fit',modelPort.selected()?.data?modelPort.selected():null,true),
 'Fit box':()=>contextAutomatic('fit',modelPort.currentBox(),true),
 'Repack box':()=>contextAutomatic('pack',modelPort.currentBox(),true),
 'Fit page':()=>contextAutomatic('fit',modelPort.currentPage()),
 'Pack page':()=>contextAutomatic('pack',modelPort.currentPage()),
 'Fit selected':()=>modelPort.selection.length?previewAutomatic('fit'):modelPort.notice('Select an existing target first.'),
 'Pack selected':()=>modelPort.selection.length?previewAutomatic('pack'):modelPort.notice('Select an existing target first.'),
 'Repack group':()=>modelPort.currentBox()?.groupId?previewAutomatic('pack',undefined,modelPort.currentBox().groupId):modelPort.notice('Select a topic in a group first.')
})
 return Object.freeze({
  autoFill,
  configurePreferences,
  cram,
  documentLayoutCandidate,
  previewAutomatic,
  validateAutomatic
 })
}
