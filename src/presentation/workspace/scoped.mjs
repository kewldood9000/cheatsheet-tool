import {scopedFields,permittedAI} from '../../domain/document/scoped-policy.mjs'

// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createScoped({appPort,dialogsPort,layoutPort,modelPort,renderPort,studioPort,ticketRegistry,exchangeOperations}){
const {aiSession,rememberAI,issuedAI}=ticketRegistry
function reviewScoped(file){
 const ids=modelPort.selection.slice(),host=modelPort.$('#report')
 const choice=modelPort.$('[data-key=target]',dialogsPort.modal)
 choice.value='Apply Revision';choice.onchange()
 const before=new Set(layoutPort.validate().map(a=>JSON.stringify(a)))
 const review=exchangeOperations.beginScoped(file,before),{ticket:t,draft}=review
 try{
 host.innerHTML='<h3>Review AI update</h3><p>'+modelPort.esc(t.label)+'</p><p>'+modelPort.esc(t.description)+' · '+file.operations.length+' operations · '+review.removedCount+' removed or replaced IDs</p>'+
 (file.notes?'<p>'+modelPort.esc(file.notes)+'</p>':'')+
 '<details><summary>Inspect operations</summary><pre></pre></details><div id=aiPages></div>'+appPort.btn('Apply AI update','Apply AI update','primary')
 modelPort.$('pre',host).textContent=JSON.stringify(file.operations,null,2)
 renderPort.withRenderedCandidate(draft,()=>studioPort.miniatures(modelPort.$('#aiPages'),Math.min(360,innerWidth*.6),false,draft))
 dialogsPort.modal.addEventListener('close',function cancelReview(){if(dialogsPort.modal.open&&host.isConnected)return;review.cancel();dialogsPort.modal.removeEventListener('close',cancelReview)})
 const source=modelPort.$('#raw').value
 appPort.actions['Apply AI update']=()=>{
 try{
 modelPort.check(modelPort.$('#raw')?.value===source&&choice.value==='Apply Revision'&&modelPort.$('#aiPages'),'Preview this response again.')
 modelPort.reportPersistence(review.apply());modelPort.selection=ids.filter(modelPort.find);appPort.refresh()
 dialogsPort.rawSource='';dialogsPort.modal.close();modelPort.notice('AI update applied · Ctrl+Z to undo')
 }catch(e){modelPort.reportFailure(e,'scoped.dialog');host.textContent=e.message}
 }
 }catch(error){review.cancel();throw error}
}
 return Object.freeze({
  aiSession,
  issuedAI,
  permittedAI,
  rememberAI,
  reviewScoped,
  scopedFields
 })
}
