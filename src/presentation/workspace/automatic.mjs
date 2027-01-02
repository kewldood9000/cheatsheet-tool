// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createAutomatic({appPort,dialogsPort,modelPort,renderPort,studioPort,timerPort,candidateLayout,layoutCommands}){
// The presentation schedules preview work and renders results; application
// validation/document candidate orchestration is shared with revisions.
const {documentLayoutCandidate}=candidateLayout
function validateAutomatic(scope,mode,opts,contract,beforeWarnings=[],project=modelPort.currentProject()){
 return candidateLayout.validateAutomatic(scope,mode,opts,contract,beforeWarnings,project)
}
function runDocumentTool(mode,options={}){
 modelPort.reportPersistence(layoutCommands.runDocument(mode,options));renderPort.draw()
}
function autoFill(options){runDocumentTool('fill',options)}
function cram(){runDocumentTool('cram',{gap:0})}

let autoPreferences={}
function configurePreferences(value){autoPreferences={...value}}
function toolSettings(mode){
 const scope=modelPort.selectionScope(),config=layoutCommands.settings(autoPreferences)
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
 const invalid=layoutCommands.limitProblem(mode,v)
 if(invalid){modelPort.reportOutcome({diagnostic:invalid});return problem(invalid.message)}
 const {target,...prefs}=v
 configurePreferences({...autoPreferences,...prefs})
 if(mode==='save'){dialogsPort.modal.close();return}
 return previewAutomatic(mode,target)
}
function previewAutomatic(mode,target,group,resolved){
 studioPort.cancelLayoutProposal()
 const task=layoutCommands.beginPreview({mode,target,group,kind:resolved?.kind||modelPort.selectionScope().kind,ids:resolved?.ids||modelPort.selection,preferences:autoPreferences})
 const {topics,elements}=task.workload
 const large=topics>70||elements>260||(['cram','fill','fit'].includes(mode)&&(topics>16||elements>100))
 dialogsPort.show('Review layout','<p id=working role=status>Measuring layout…</p>'+appPort.btn('Cancel','Close'))
 const marker=modelPort.$('#working')
 function resume(){
 if(!dialogsPort.modal.open||!marker.isConnected){task.cancel();return}
 if(!task.isCurrent()){task.cancel();marker.textContent='Layout preview is stale. Run the tool again.';return}
 try{
 let outcome
 const start=timerPort.now()
 do{outcome=task.step()}while(outcome.kind==='pending'&&(!large||timerPort.now()-start<35))
 if(outcome.kind==='pending')return new Promise(resolve=>setTimeout(()=>resolve(resume()),0))
 modelPort.reportOutcome(outcome)
 if(outcome.kind==='stale'){marker.textContent='Layout preview is stale. Run the tool again.';return}
 if(outcome.kind==='unchanged'){
 marker.textContent=outcome.note+' No changes to apply.'
 marker.className='cramNote'
 return
 }
 const {review,note}=outcome,{scope,opts}=review.info
 studioPort.propose(review)
 if(!studioPort.proposal)return
 const info=document.createElement('p')
 info.className='cramNote'
 info.textContent=note+' '+(group?'Related topics':resolved?.label||modelPort.selectionScope().label)+(scope.global?' · '+opts.target+' allocated pages':'')
 modelPort.$('#delta').parentElement.after(info)
 }catch(error){modelPort.reportFailure(error,'layout.command');task.cancel();marker.textContent=error.message}
 }
 return resume()
}
// Context buttons historically apply immediately; keep that interaction but
// use the same draft, contract and rendered checks as the reviewed commands.
function immediateAutomatic(mode,kind,ids){
 try{
   const {commit,note}=layoutCommands.immediate(mode,kind,ids,autoPreferences)
   if(commit){modelPort.reportPersistence(commit);appPort.refresh()}
   modelPort.notice(note)
 }catch(error){modelPort.reportFailure(error,'layout.command');modelPort.notice(error.message)}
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
 'Repack branch':()=>previewAutomatic('pack'),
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
