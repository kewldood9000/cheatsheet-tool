import {validateData} from './content.mjs'
import {guard,failure} from '../shared/diagnostics.mjs'
const check=guard('matrix.edit')

export function matrixColumns(data){
 return data.type==='table'?Math.max(1,data.headers.length,data.widths.length,...data.rows.map(r=>r.length)):2
}
const indexWithin=(i,n)=>Number.isInteger(i)&&i>=0&&i<n
function put(row,j,value){while(row.length<=j)row.push('');row[j]=value}

export function editMatrix(source,command){
 const data=structuredClone(source),table=data.type==='table'
 check(table||data.type==='graph','INVALID_SELECTION','Select a table or graph first.')
 const cols=matrixColumns(data),rows=table?data.rows:data.points
 const {type,row,column,index,value}=command
 switch(type){
 case 'add-row':rows.push(Array(cols).fill(table?'':0));break
 case 'remove-row':check(indexWithin(index,rows.length),'MISSING_TARGET','Row no longer exists.');rows.splice(index,1);break
 case 'toggle-headers':check(table,'INVALID_SELECTION','Select a table first.');data.headers=data.headers.length?[]:Array(cols).fill('');break
 case 'add-column':
  check(table,'INVALID_SELECTION','Select a table first.')
  for(const r of [...(data.headers.length?[data.headers]:[]),...rows]){while(r.length<cols)r.push('');r.push('')}
  if(!rows.length&&!data.headers.length)data.headers=Array(cols+1).fill('')
  if(data.widths.reduce((a,b)=>a+b,0)>=100)data.widths=data.widths.map(v=>+(v*cols/(cols+1)).toFixed(3))
  break
 case 'remove-column':
  check(table&&cols>1&&indexWithin(index,cols),'INVALID_INPUT','Invalid column.')
  for(const r of [data.headers,...rows])r.splice(index,1)
  data.widths.splice(index,1);break
 case 'cell':
  check(indexWithin(row,rows.length)&&indexWithin(column,cols),'INVALID_INPUT','Invalid cell.')
  put(rows[row],column,value);break
 case 'header':
  check(table&&indexWithin(column,cols),'INVALID_INPUT','Invalid header.')
  put(data.headers,column,value);break
 case 'width':
  check(table&&indexWithin(column,cols)&&Number.isFinite(value)&&value>=0&&value<=100,'INVALID_INPUT','Invalid column width.')
  while(data.widths.length<=column)data.widths.push(0)
  data.widths[column]=value;break
 case 'add-curve':check(!table,'INVALID_SELECTION','Select a graph first.');data.curves.push('x');break
 case 'remove-curve':check(!table&&indexWithin(index,data.curves.length),'INVALID_INPUT','Invalid curve.');data.curves.splice(index,1);break
 case 'curve':check(!table&&indexWithin(index,data.curves.length),'INVALID_INPUT','Invalid curve.');data.curves[index]=value;break
 default:throw failure('INVALID_OPERATION','matrix.edit','Unknown matrix command.')
 }
 validateData(data)
 return data
}
