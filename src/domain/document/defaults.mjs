import {contentDefaults} from './content.mjs'

const base={font:'Arial',body:6,minimum:6,formula:6,heading:8,line:1.22,paragraph:1,padding:5,gap:6,spacing:4,border:1,borderStyle:'solid',edge:'#64748b',header:'#dce8f3',background:'#ffffff',ink:'#15283c',graphColor:'#007a72',cell:2,names:true,align:'left',scale:1}
export const page=(uid)=>({id:uid(),title:'Page',style:{},boxes:[]})
export const fresh=(uid)=>({documentId:uid(),version:1,title:'Untitled cheatsheet',subject:'',width:8.5,height:11,margins:[.1,.1,.1,.1],even:null,duplex:false,style:{...base},pages:[page(uid)],mode:'Balanced'})
const rect=(uid,w,h)=>({id:uid(),x:0,y:0,w,h,style:{},overlap:true,locked:false})
export const box=(uid)=>({...rect(uid,340,152),title:'New topic',elements:[],resize:'Preserve'})
export const element=(uid,type)=>({...rect(uid,150,30),data:{type,name:'',...contentDefaults(type)}})
export function baseStyle(){return {...base}}
export const groupDividerDefaults=Object.freeze({visible:true,weight:3,color:'#223e56',outline:false,offset:0,inset:0})

// Shared vocabulary used by the style controls and scoped response policy.
export const styleOptions=Object.freeze({font:Object.freeze(['Arial','Georgia','Times New Roman','Calibri','Consolas']),borderStyle:Object.freeze(['solid','dashed','dotted','double']),align:Object.freeze(['left','center','right'])})
