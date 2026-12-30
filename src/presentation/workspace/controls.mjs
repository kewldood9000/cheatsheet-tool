// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createControls({appPort,layoutPort,modelPort,renderPort,writingPort}){
function control(root,label,fn,title=label){
 const b=document.createElement('button')
 b.type='button';b.textContent=label;b.title=title;b.setAttribute('aria-label',title)
 b.onclick=fn;root.append(b);return b
}
function matrixEditor(o){
 const host=modelPort.$('#matrixEditor'),d=o.data,table=d.type==='table'
 const rows=table?d.rows:d.points
 const cols=table?Math.max(1,d.headers.length,d.widths.length,...rows.map(r=>r.length)):2
 const range=Array.from({length:cols},(_,i)=>i)
 function mutate(fn){
 appPort.finish()
 appPort.change(project=>{const target=modelPort.projectQueries(project).find(o.id);fn(target.data);modelPort.validateData(target.data);writingPort.remeasure(target,project)})
 }
 function fieldCell(root,title,value,write,numeric=false){
 const input=document.createElement('input')
 input.type=numeric?'number':'text';input.step='any';input.value=value
 input.setAttribute('aria-label',title);input.title=title
 root.append(input)
 input.oninput=e=>{
 e.stopPropagation()
 if(numeric&&!input.value&&input.placeholder!=='Auto')return
 if(!input.validity.valid)return
 try{
 const project=appPort.liveCandidate(o.id),target=modelPort.projectQueries(project).find(o.id)
 write(target.data,numeric?Number(input.value):input.value)
 if(input.closest('#widths')){if(!target.sizeLock)target.h=layoutPort.measure(target,modelPort.style(target,project),project).h}
 else writingPort.remeasure(target,project)
 renderPort.draw(project);appPort.previewLive(project,160)
 }catch(error){modelPort.notice(error.message)}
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
 control(tools,table?'+ Row':'+ Point',()=>mutate(data=>(table?data.rows:data.points).push(range.map(()=>table?'':0))))
 if(table)control(tools,d.headers.length?'Remove headers':'Add headers',()=>mutate(data=>{data.headers=data.headers.length?[]:Array(cols).fill('')}))
 if(table)control(tools,'+ Column',()=>mutate(data=>{
 const rows=data.rows
 for(let r of [...(data.headers.length?[data.headers]:[]),...rows]){while(r.length<cols)r.push('');r.push('')}
 if(!rows.length&&!data.headers.length)data.headers=Array(cols+1).fill('')
 if(data.widths.reduce((a,b)=>a+b,0)>=100)data.widths=data.widths.map(v=>+(v*cols/(cols+1)).toFixed(3))
 }))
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
 function put(r,j,v){while(r.length<=j)r.push('');r[j]=v}
 if(table){
 row('',(td,j)=>control(td,'− Col '+(j+1),()=>mutate(data=>{
 for(let r of [data.headers,...data.rows])r.splice(j,1)
 data.widths.splice(j,1)
 }),'Remove column '+(j+1)).disabled=cols===1)
 const widths=modelPort.$('#widths');widths.innerHTML='<h3>Column widths (%)</h3>'
 range.forEach(j=>{
 const td=line('label',widths);td.textContent='Column '+(j+1)
 let input=fieldCell(td,'Column '+(j+1)+' width',d.widths[j]||'',(data,v)=>{
 while(data.widths.length<=j)data.widths.push(0)
 data.widths[j]=v
 },true)
 input.placeholder='Auto';input.min=0;input.max=100
 })
 if(d.headers.length)row('H',(td,j)=>fieldCell(td,'Header '+(j+1),d.headers[j]??'',(data,v)=>put(data.headers,j,v)))
 }else row('',(td,j)=>td.textContent=j?'Y':'X')
 rows.forEach((r,i)=>{
 let th=row('',(td,j)=>fieldCell(td,(table?'Row ':'Point ')+(i+1)+' '+(table?'column '+(j+1):j?'Y':'X'),r[j]??'',(data,v)=>put((table?data.rows:data.points)[i],j,v),!table))
 control(th,'− '+(i+1),()=>mutate(data=>(table?data.rows:data.points).splice(i,1)),'Remove '+(table?'row ':'point ')+(i+1)).disabled=!table&&!d.curves.length&&rows.length===1
 })
 if(!table){
 line('p').textContent='Curves · y = f(x)'
 d.curves.forEach((expr,i)=>{
 const entry=line();entry.className='curveEntry'
 fieldCell(entry,'Curve '+(i+1),expr,(data,v)=>data.curves[i]=v)
 control(entry,'−',()=>mutate(data=>data.curves.splice(i,1)),'Remove curve '+(i+1)).disabled=!rows.length&&d.curves.length===1
 })
 control(host,'+ Curve',()=>mutate(data=>data.curves.push('x')))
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
