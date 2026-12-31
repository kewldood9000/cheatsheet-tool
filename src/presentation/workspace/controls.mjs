import {matrixColumns} from '../../domain/document/matrix.mjs'
// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createControls({appPort,modelPort,renderPort,editCommands}){
function control(root,label,fn,title=label){
 const b=document.createElement('button')
 b.type='button';b.textContent=label;b.title=title;b.setAttribute('aria-label',title)
 b.onclick=fn;root.append(b);return b
}
function matrixEditor(o){
 const host=modelPort.$('#matrixEditor'),d=o.data,table=d.type==='table'
 const rows=table?d.rows:d.points,cols=matrixColumns(d)
 const range=Array.from({length:cols},(_,i)=>i)
 function mutate(command){appPort.runEdit(()=>editCommands.updateMatrix(o.id,command))}
 function fieldCell(root,title,value,command,numeric=false){
 const input=document.createElement('input')
 input.type=numeric?'number':'text';input.step='any';input.value=value
 input.setAttribute('aria-label',title);input.title=title
 root.append(input)
 input.oninput=e=>{
 e.stopPropagation()
 if(numeric&&!input.value&&input.placeholder!=='Auto')return
 if(!input.validity.valid)return
 try{appPort.editMatrix(o.id,{...command,value:numeric?Number(input.value):input.value})}
 catch(error){modelPort.reportFailure(error,'matrix.input');modelPort.notice(error.message)}
 }
 input.onblur=()=>{if(!input.validity.valid||numeric&&!input.value&&input.placeholder!=='Auto')input.value=input.defaultValue;appPort.finish()}
 input.defaultValue=value
 input.onchange=()=>{if(input.validity.valid&&(!numeric||input.value))input.defaultValue=input.value}
 return input
 }
 function line(tag='div',root=host){
 const n=document.createElement(tag);root.append(n);return n
 }
 const tools=line();tools.className='row'
 control(tools,table?'+ Row':'+ Point',()=>mutate({type:'add-row'}))
 if(table)control(tools,d.headers.length?'Remove headers':'Add headers',()=>mutate({type:'toggle-headers'}))
 if(table)control(tools,'+ Column',()=>mutate({type:'add-column'}))
 line('p').textContent=table?rows.length+' rows × '+cols+' columns':'Coordinates'
 const scroller=line();scroller.className='matrixScroll'
 scroller.tabIndex=0
 const grid=line('table',scroller)
 grid.setAttribute('aria-label',table?'Table contents':'Graph coordinates')
 if(table)line('small').textContent='Resize columns on the page or set percentages in Style & layout.'
 function row(label,render){
 let tr=line('tr',grid),th=line('th',tr);th.textContent=label
 for(let j of range)render(line('td',tr),j)
 return th
 }
 if(table){
 row('',(td,j)=>control(td,'− Col '+(j+1),()=>mutate({type:'remove-column',index:j}),'Remove column '+(j+1)).disabled=cols===1)
 const widths=modelPort.$('#widths');widths.innerHTML='<h3>Column widths (%)</h3>'
 range.forEach(j=>{
 const td=line('label',widths);td.textContent='Column '+(j+1)
 let input=fieldCell(td,'Column '+(j+1)+' width',d.widths[j]||'',{type:'width',column:j},true)
 input.placeholder='Auto';input.min=0;input.max=100
 })
 if(d.headers.length)row('H',(td,j)=>fieldCell(td,'Header '+(j+1),d.headers[j]??'',{type:'header',column:j}))
 }else row('',(td,j)=>td.textContent=j?'Y':'X')
 rows.forEach((r,i)=>{
 let th=row('',(td,j)=>fieldCell(td,(table?'Row ':'Point ')+(i+1)+' '+(table?'column '+(j+1):j?'Y':'X'),r[j]??'',{type:'cell',row:i,column:j},!table))
 control(th,'− '+(i+1),()=>mutate({type:'remove-row',index:i}),'Remove '+(table?'row ':'point ')+(i+1)).disabled=!table&&!d.curves.length&&rows.length===1
 })
 if(!table){
 line('p').textContent='Curves · y = f(x)'
 d.curves.forEach((expr,i)=>{
 const entry=line();entry.className='curveEntry'
 fieldCell(entry,'Curve '+(i+1),expr,{type:'curve',index:i})
 control(entry,'−',()=>mutate({type:'remove-curve',index:i}),'Remove curve '+(i+1)).disabled=!rows.length&&d.curves.length===1
 })
 control(host,'+ Curve',()=>mutate({type:'add-curve'}))
 }
}
function equationTools(area,preview,wrap){
 const tools=document.createElement('div'),panel=document.createElement('div')
 tools.className='row equationTools';panel.className='slots'
 area.before(preview,tools,panel)
 area.setAttribute('aria-label','LaTeX source')
 // Keep the original source intact outside the selected symbol or number.
 control(tools,'Edit terms',()=>{
 panel.replaceChildren()
 const terms=document.createElement('div')
 terms.className='row'
 panel.append(terms)
 const original=area.value
 for(const match of original.matchAll(/\\[a-zA-Z]+|\d+(?:\.\d+)?|[a-zA-Z\u0370-\u03ff]|[+\-=*/]/g)){
 const token=match[0],start=match.index
 if(/^\\(?:frac|dfrac|tfrac|sqrt|begin|end|left|right|text|operatorname|mathrm|mathbf|boxed|overline|underbrace|overset|underset)$/.test(token))continue
 const b=control(terms,token,()=>{
 area.setSelectionRange(start,start+token.length)
 const input=document.createElement('input')
 input.value=token;input.setAttribute('aria-label','Selected term')
 const result=document.createElement('div')
 panel.replaceChildren(input,result)
 input.oninput=()=>{result.innerHTML=renderPort.math(original.slice(0,start)+input.value+original.slice(start+token.length))}
 input.oninput()
 control(panel,'Replace',()=>{
 area.setRangeText(input.value,start,start+token.length,'end')
 area.dispatchEvent(new Event('input',{bubbles:true}));appPort.finish();panel.replaceChildren()
 })
 control(panel,'Cancel',()=>panel.replaceChildren())
 input.select()
 },'Edit '+token+' at '+(start+1))
 b.innerHTML=renderPort.math(token)
 }
 control(panel,'Done',()=>panel.replaceChildren())
 })
 area.addEventListener('input',()=>panel.replaceChildren())
 const forms=[
 ['Fraction',['Numerator','Denominator'],(a,b)=>'\\frac{'+a+'}{'+b+'}'],
 ['Power',['Base','Exponent'],(a,b)=>'{'+a+'}^{'+b+'}'],
 ['Root',['Radicand'],a=>'\\sqrt{'+a+'}'],
 ['Index',['Base','Subscript'],(a,b)=>'{'+a+'}_{'+b+'}'],
 ['Sum',['Lower limit','Upper limit','Term'],(a,b,c)=>'\\sum_{'+a+'}^{'+b+'} '+c]
 ]
 for(let [name,labels,build] of forms)control(tools,name,()=>{
 panel.replaceChildren()
 const inputs=labels.map((label,i)=>{
 let n=document.createElement('input');n.placeholder=label;n.setAttribute('aria-label',label)
 if(!i)n.value=area.value.slice(area.selectionStart,area.selectionEnd)
 panel.append(n);return n
 })
 const result=document.createElement('div');panel.append(result)
 const source=()=>build(...inputs.map(n=>n.value||'\\square'))
 const update=()=>{result.innerHTML=renderPort.math(source(),true)}
 inputs.forEach(n=>n.oninput=update)
 update()
 control(panel,'Insert',()=>{
 area.setRangeText(source(),area.selectionStart,area.selectionEnd,'end')
 area.dispatchEvent(new Event('input',{bubbles:true}));appPort.finish();panel.replaceChildren();area.focus()
 })
 control(panel,'Cancel',()=>panel.replaceChildren())
 inputs[0].focus()
 })
}
 return Object.freeze({
  control,
  equationTools,
  matrixEditor
 })
}
