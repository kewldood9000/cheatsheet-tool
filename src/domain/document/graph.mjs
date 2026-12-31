import {guard} from '../shared/diagnostics.mjs'
const check=guard('graph.parse')
const functions=Object.freeze({sin:Math.sin,cos:Math.cos,tan:Math.tan,abs:Math.abs,sqrt:Math.sqrt,log:Math.log,exp:Math.exp,floor:Math.floor,ceil:Math.ceil,atan:Math.atan})

// The deliberately restricted graph expression language, not eval/Function.
// The browser adapter samples the returned function for the requested graph.
export function graphExpression(s){
 const tokens=s.toLowerCase().match(/\d*\.?\d+|[a-z]+|[^\s]/g)||[]
 let i=0
 function read(min=0){
  let t=tokens[i++],f
  if(t==='x')f=x=>x
  else if(t==='pi')f=()=>Math.PI
  else if(t==='-'){let a=read(3);f=x=>-a(x)}
  else if(Number.isFinite(+t))f=()=>+t
  else{
   check(t==='('||(Object.hasOwn(functions,t)&&tokens[i++]==='('),'INVALID_SCHEMA','Check function')
   let g=read();check(tokens[i++]===')','INVALID_SCHEMA','Missing )');f=t==='('?g:x=>functions[t](g(x))
  }
  while(true){
   let op=tokens[i],p={'+':1,'-':1,'*':2,'/':2,'^':3}[op]
   if(!Number.isInteger(p)||p<min)break
   i++;let a=f,b=read(p+(op==='^'?0:1));f=x=>op==='+'?a(x)+b(x):op==='-'?a(x)-b(x):op==='*'?a(x)*b(x):op==='/'?a(x)/b(x):a(x)**b(x)
  }
  return f
 }
 let f=read();check(i===tokens.length,'INVALID_SCHEMA','Unexpected term');return f
}
