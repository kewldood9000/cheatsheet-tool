'use strict'
// Legacy orchestration only. Search receives an isolated candidate project.
function validateAutomatic(scope,mode,opts,contract,beforeWarnings=[]){
 if(contract)contract.assert(doc)
 const warnings=validate()
 const known=new Set(beforeWarnings.map(w=>JSON.stringify(w)))
 const failures=mode==='fit'?[]:problems(scope,warnings)
 // A neighbor can own the collision warning even if the selected topic
 // caused it. Do not allow any new warning outside the authorized scope.
 for(const w of warnings)if(!known.has(JSON.stringify(w)))failures.push(w)
 for(const t of scope.roots)if(mode!=='fit'&&!t.boxes){
 const moved=find(t.id)
 if(siblings(moved).some(u=>u!==moved&&hit(moved,u)))failures.push([t.id,'Overlap'])
 }
 check(!failures.length,'Cannot apply this layout: '+failures[0]?.[1]+'. Check available space and locked content.')
 if(mode==='cram')check([...layoutIndex(doc)].every(([id,r])=>!scope.idsInScope.has(id)||layoutTypeChannels(r,doc).every(ch=>ch.points>=opts.minimum-.001)),'The rendered type would fall below the selected minimum.')
 return warnings
}
function runDocumentTool(mode,options={}){
 const before=doc,warnings=validate(),draft=copy(before)
 try{
 const opts={...autoOptions(draft),...options},scope=autoScope('document',[],draft)
 if(mode==='cram'){opts.minimum=Math.max(opts.minimum,draft.style.minimum);if(opts.shrink===false)opts.text=opts.formula=false}
 const contract=layoutContract(before,scope,mode,opts)
 const run=searchLayout(scope,mode,opts,warnings,draft)
 while(!run.next().done){}
 doc=draft;draw();validateAutomatic(scope,mode,opts,contract,warnings)
 }catch(error){doc=before;draw();throw error}
}
function autoFill(options){runDocumentTool('fill',options)}
function cram(){runDocumentTool('cram',{gap:0})}

let autoPreferences={},lastResult=''
function toolSettings(mode){
 const scope=selectionScope(),config={...autoOptions(),...autoPreferences}
 config.minimum=Math.max(doc.style.minimum,config.minimum)
 config.target=targetCount()
 const fill=mode==='fill',global=scope.kind==='document'
 show(fill?'Auto-Fill':'Packing and fit limits','<p id=autoTarget></p>'+
 (fill?field('Increase text',config.text,'text')+field('Increase formulas',config.formula,'formula')+
 field('Maximum increase over baseline (pt)',config.boost,'boost')+
 (['page','document'].includes(scope.kind)?field('Stop at printed-content coverage (%)',config.goal,'goal'):'')+
 (!scope.targets[0]?.data?field('Restore comfortable element spacing',config.spacing,'spacing'):''):
 (!scope.targets[0]?.data?field('Pack and Cram gap (px)',config.gap,'gap'):'')+
 '<h3>Auto-Cram</h3>'+(global?field('Target pages for this preview',config.target,'target'):'<p>Fit inside the selected bounds only.</p>')+
 field('Minimum type (pt)',config.minimum,'minimum')+'<small>Document minimum: '+doc.style.minimum+' pt. Change it under Styles in document mode.</small>'+
 field('Allow smaller type',autoPreferences.shrink??true,'shrink')+
 field('Reduce text and headings',autoPreferences.cramText??true,'cramText')+field('Reduce formulas',autoPreferences.cramFormula??true,'cramFormula'))+
 '<p id=autoError role=status></p><div class=row>'+(fill?btn('Preview Auto-Fill','Preview fill','primary'):btn('Preview Auto-Cram','Preview cram','primary')+btn('Save spacing and type limits','Save limits'))+btn('Cancel','Close')+'</div>')
 $('#autoTarget').textContent=scope.label+' · '+(global?targetCount()+' allocated pages':'Only this selection will change')
 if(!fill){const shrink=$('[data-key=shrink]',modal),sync=()=>{for(const key of ['cramText','cramFormula'])$('[data-key='+key+']',modal).disabled=!shrink.checked};shrink.onchange=sync;sync()}
}
function readLimits(mode){
 const v=values()
 const problem=msg=>{$('#autoError').textContent=msg}
 if(all('input[type=number]',modal).some(n=>!n.value||!Number.isFinite(+n.value)))return problem('Enter a number for each limit.')
 if(mode==='fill'){
 if(!v.text&&!v.formula)return problem('Choose text or formulas to expand.')
 if(v.boost<.1||v.boost>12||v.goal<1||v.goal>100)return problem('Use 0.1–12 pt and 1–100% utilization.')
 }else{
 if(v.gap<0||v.gap>24||v.minimum<doc.style.minimum||v.minimum>100)return problem('Use 0–24 px gaps and at least the document minimum.')
 if('target' in v&&(!Number.isInteger(v.target)||v.target<1||v.target>doc.pages.length))return problem('Choose a whole page count within the existing document.')
 }
 const {target,...prefs}=v
 autoPreferences={...autoPreferences,...prefs}
 if(mode==='save'){modal.close();return}
 return previewAutomatic(mode,target)
}
function previewAutomatic(mode,target,group,resolved){
 const source=doc,orig=selection.slice(),draft=copy(source),sourceSnapshot=JSON.stringify(source)
 const opts={...autoOptions(),...autoPreferences,target:target??targetCount()}
 opts.minimum=Math.max(opts.minimum,source.style.minimum)
 if(mode==='cram'){opts.text=(opts.shrink??true)&&(opts.cramText??true);opts.formula=(opts.shrink??true)&&(opts.cramFormula??true)}
 opts.group=group
 const kind=group?'multiple':resolved?.kind||selectionScope().kind
 const ids=group?boxes().filter(b=>b.groupId===group).map(b=>b.id):resolved?.ids||orig
 const sourceRevision=revisionKey(),key=JSON.stringify([mode,ids,opts,sourceRevision])
 const roots=kind==='document'?source.pages:ids.map(find).filter(Boolean),affected=roots.flatMap(o=>o.boxes||[o]),count=affected.reduce((n,o)=>n+(o.elements?.length||1),0)
 const large=affected.length>70||count>260||(['cram','fill','fit'].includes(mode)&&(affected.length>16||count>100))
 proposal=null
 show('Review layout','<p id=working role=status>Measuring layout…</p>'+btn('Cancel','Close'))
 const marker=$('#working')
 let scope,run,contract
 const beforeWarnings=validate()
 function resume(){
 if(!modal.open||!marker.isConnected||doc!==source)return
 if(JSON.stringify(source)!==sourceSnapshot){marker.textContent='Layout preview is stale. Run the tool again.';return}
 try{
 scope??=autoScope(kind,ids,draft)
 if(group)scope.pages=draft.pages
 contract??=layoutContract(source,scope,mode,opts)
 run??=searchLayout(scope,mode,opts,beforeWarnings,draft)
 let outcome
 if(key===lastResult)outcome={value:'This layout already reflects these settings.',done:true}
 else {
 const start=performance.now()
 do{outcome=run.next()}while(!outcome.done&&(!large||performance.now()-start<35))
 }
 if(!outcome.done)return new Promise(resolve=>setTimeout(()=>resolve(resume()),0))
 const changed=JSON.stringify(draft)!==sourceSnapshot
 const note=outcome.value
 if(!changed){
 marker.textContent=note+' No changes to apply.'
 marker.className='cramNote'
 return
 }
 propose(()=>{doc=draft},null,{scope,mode,opts,contract,beforeWarnings,guard:()=>doc===source&&JSON.stringify(source)===sourceSnapshot})
 if(!proposal)return
 const info=document.createElement('p')
 info.className='cramNote'
 info.textContent=note+' '+(group?'Related topics':resolved?.label||selectionScope().label)+(scope.global?' · '+opts.target+' allocated pages':'')
 $('#delta').parentElement.after(info)
 const apply=$('[data-cmd="Apply layout"]',modal)
 apply.onclick=e=>{
 e.stopPropagation()
 if(doc!==source||!proposal)return
 actions['Apply layout']()
 if(doc!==source)lastResult=JSON.stringify([mode,ids,opts,revisionKey()])
 }
 }catch(error){marker.textContent=error.message}
 }
 return resume()
}
// Context buttons historically apply immediately; keep that interaction but
// use the same draft, contract and rendered checks as the reviewed commands.
function immediateAutomatic(mode,kind,ids){
 const before=doc,warnings=validate(),draft=copy(before)
 try{
   const opts={...autoOptions(draft),...autoPreferences},scope=autoScope(kind,ids,draft),contract=layoutContract(before,scope,mode,opts)
   const run=searchLayout(scope,mode,opts,warnings,draft);let outcome;do{outcome=run.next()}while(!outcome.done)
   if(JSON.stringify(draft)===JSON.stringify(before)){notice(outcome.value);return}
   checkProject(draft);doc=draft;draw();validateAutomatic(scope,mode,opts,contract,warnings);remember(before);refresh();notice(outcome.value)
 }catch(error){doc=before;refresh();notice(error.message)}
}
function contextAutomatic(mode,o,immediate=false){
 if(!o){notice('Select an existing target first.');return}
 const kind=o.data?'element':o.elements?'topic':'page',ids=[o.id],label=o.data?'Selected element':o.elements?'Selected topic':'Page '+(doc.pages.indexOf(o)+1)
 return immediate?immediateAutomatic(mode,kind,ids):previewAutomatic(mode,undefined,undefined,{kind,ids,label})
}
Object.assign(actions,{
 'Auto-Pack':()=>previewAutomatic('pack'),
 'Auto-Fill':()=>toolSettings('fill'),
 'Preview fill':()=>readLimits('fill'),
 'Auto-Cram':()=>previewAutomatic('cram'),
 'Fit limits':()=>toolSettings('limits'),
 'Save limits':()=>readLimits('save'),
 'Preview cram':()=>readLimits('cram'),
 'Auto-Fit':()=>previewAutomatic('fit'),
 'Fit element':()=>contextAutomatic('fit',selected()?.data?selected():null,true),
 'Fit box':()=>contextAutomatic('fit',currentBox(),true),
 'Repack box':()=>contextAutomatic('pack',currentBox(),true),
 'Fit page':()=>contextAutomatic('fit',currentPage()),
 'Pack page':()=>contextAutomatic('pack',currentPage()),
 'Fit selected':()=>selection.length?previewAutomatic('fit'):notice('Select an existing target first.'),
 'Pack selected':()=>selection.length?previewAutomatic('pack'):notice('Select an existing target first.'),
 'Repack group':()=>currentBox()?.groupId?previewAutomatic('pack',undefined,currentBox().groupId):notice('Select a topic in a group first.')
})
