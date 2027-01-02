import {isValidId} from './identity.mjs'
import {contentFieldNames,validateData} from './content.mjs'
import {guard} from '../shared/diagnostics.mjs'
const check=guard('scoped.validate')

// The prompt and response validator use this same operation vocabulary.
export const scopedFields=Object.freeze({
 updateElement:Object.freeze(['elementId','changes']),updateTopic:Object.freeze(['topicId','changes']),
 addElement:Object.freeze(['topicId','element','index?']),replaceContents:Object.freeze(['topicId','elements']),
 addTopic:Object.freeze(['pageId','topic']),moveTopic:Object.freeze(['topicId','pageId']),moveElement:Object.freeze(['elementId','topicId','index?']),
 mergeTopic:Object.freeze(['topicId','destinationId']),removeTopic:Object.freeze(['topicId']),removeElement:Object.freeze(['elementId']),
 updateFormatting:Object.freeze(['targetId','changes']),updateLayout:Object.freeze(['targetId','changes']),tableWidths:Object.freeze(['elementId','widths'])
 ,addBranchTopic:Object.freeze(['groupId','pageId','topic']),setAcademicLinks:Object.freeze(['targetId','methodIds?','helperRefs?'])
})
export function permittedAI(t){
 const keys=[]
 if(t.task==='merge')keys.push('mergeTopic')
 if(t.task==='move')keys.push('moveTopic')
 if(t.task==='new')keys.push('addTopic')
 if(t.task==='populate'&&t.kind==='branch')keys.push('addBranchTopic','addElement')
 if(t.task==='organize')keys.push('moveElement',...(t.kind==='document'?['moveTopic','mergeTopic']:[]))
 if(t.task==='edit'&&t.method!=='Append')keys.push(...(t.method==='Replace contents'?['replaceContents']:['updateElement',...(!t.element?['updateTopic']:[])]))
 if(t.task==='edit'&&!t.element&&t.method!=='Replace contents')keys.push('addElement')
 if(t.remove&&(!t.method||t.method==='Edit in place'))keys.push('removeElement',...(['document','page'].includes(t.kind)?['removeTopic']:[]))
 if(t.format)keys.push('updateFormatting','updateLayout',...(!t.element||t.element==='table'?['tableWidths']:[]))
 if(t.academic&&t.task==='edit')keys.push('setAcademicLinks')
 return keys
}
export function exactFields(v,names,where){
 check(v&&typeof v==='object'&&!Array.isArray(v),'INVALID_SCHEMA','Expected object for '+where)
 const fields=names.map(n=>n.replace(/\?$/,''))
 for(const k of Object.keys(v))check(fields.includes(k),'INVALID_SCHEMA','Unsupported '+where+' field '+k)
 for(const k of names)if(!k.endsWith('?'))check(Object.hasOwn(v,k),'INVALID_SCHEMA','Missing '+where+' field '+k)
}
export function nativeData(d){
 validateData(d)
 if(d.type==='table'){
  const count=d.headers?.length||d.rows[0]?.length
  check(count&&d.rows.every(r=>r.length===count)&&(!d.widths?.length||d.widths.length===count&&d.widths.every(v=>v>=0)&&d.widths.reduce((x,y)=>x+y,0)<=100.01),'INVALID_INPUT','Use rectangular table rows and valid column percentages.')
 }
 if(['image','diagram'].includes(d.type))check(d.src,'INVALID_SCHEMA','Supply actual embedded image data.')
 if(d.type==='formula')check(d.latex.trim(),'INVALID_SCHEMA','An equation cannot be empty.')
}
export function validateNew(d,academic=false){
 nativeData(d)
 exactFields(d,['type','id','name?',...contentFieldNames(d.type).map(k=>k+'?'),...(academic?['methodIds?','helperRefs?']:[])],'new element')
 check(typeof d.id==='string'&&isValidId(d.id),'INVALID_ID','Give each added element a unique ID.')
}
