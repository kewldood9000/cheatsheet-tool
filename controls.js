'use strict'
function control(root,label,fn,title=label){
 const b=document.createElement('button')
 b.type='button';b.textContent=label;b.title=title;b.setAttribute('aria-label',title)
 b.onclick=fn;root.append(b);return b
}
function matrixEditor(o){
 const host=$('#matrixEditor'),d=o.data,table=d.type==='table'
 const rows=table?d.rows:d.points
 const cols=table?Math.max(1,d.headers.length,d.widths.length,...rows.map(r=>r.length)):2
 const range=Array.from({length:cols},(_,i)=>i)
 function mutate(fn){
 finish()
 change(()=>{fn();validateData(d);remeasure(o)})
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
 backup??=copy(doc)
 write(numeric?Number(input.value):input.value)
 remeasure(o);draw();clearTimeout(timer);timer=setTimeout(audit,160)
 }
 input.onblur=()=>{if(!input.validity.valid||numeric&&!input.value&&input.placeholder!=='Auto')input.value=input.defaultValue;finish()}
 input.defaultValue=value
 input.onchange=()=>{if(input.validity.valid&&(!numeric||input.value))input.defaultValue=input.value}
 return input
 }
 function line(tag='div',root=host){
 const n=document.createElement(tag);root.append(n);return n
 }
 const tools=line();tools.className='row'
 control(tools,table?'+ Row':'+ Point',()=>mutate(()=>rows.push(range.map(()=>table?'':0))))
 if(table)control(tools,'+ Column',()=>mutate(()=>{
 for(let r of [...(d.headers.length?[d.headers]:[]),...rows]){while(r.length<cols)r.push('');r.push('')}
 if(!rows.length&&!d.headers.length)d.headers=Array(cols+1).fill('')
 if(d.widths.reduce((a,b)=>a+b,0)>=100)d.widths=d.widths.map(v=>+(v*cols/(cols+1)).toFixed(3))
 }))
 line('p').textContent=table?rows.length+' rows × '+cols+' columns · Widths in %':'Coordinates'
 const scroller=line();scroller.className='matrixScroll'
 const grid=line('table',scroller)
 function row(label,render){
 let tr=line('tr',grid),th=line('th',tr);th.textContent=label
 for(let j of range)render(line('td',tr),j)
 return th
 }
 function put(r,j,v){while(r.length<=j)r.push('');r[j]=v}
 if(table){
 row('',(td,j)=>control(td,'− Col '+(j+1),()=>mutate(()=>{
 for(let r of [d.headers,...rows])r.splice(j,1)
 d.widths.splice(j,1)
 }),'Remove column '+(j+1)).disabled=cols===1)
 row('%',(td,j)=>{
 let input=fieldCell(td,'Column '+(j+1)+' width',d.widths[j]||'',v=>{
 while(d.widths.length<=j)d.widths.push(0)
 d.widths[j]=v
 },true)
 input.placeholder='Auto';input.min=0;input.max=100
 })
 row('H',(td,j)=>fieldCell(td,'Header '+(j+1),d.headers[j]??'',v=>put(d.headers,j,v)))
 }else row('',(td,j)=>td.textContent=j?'Y':'X')
 rows.forEach((r,i)=>{
 let th=row('',(td,j)=>fieldCell(td,(table?'Row ':'Point ')+(i+1)+' '+(table?'column '+(j+1):j?'Y':'X'),r[j]??'',v=>put(r,j,v),!table))
 control(th,'− '+(i+1),()=>mutate(()=>rows.splice(i,1)),'Remove '+(table?'row ':'point ')+(i+1)).disabled=!table&&!d.curves.length&&rows.length===1
 })
 if(!table){
 line('p').textContent='Curves · y = f(x)'
 d.curves.forEach((expr,i)=>{
 const entry=line();entry.className='curveEntry'
 fieldCell(entry,'Curve '+(i+1),expr,v=>d.curves[i]=v)
 control(entry,'−',()=>mutate(()=>d.curves.splice(i,1)),'Remove curve '+(i+1)).disabled=!rows.length&&d.curves.length===1
 })
 control(host,'+ Curve',()=>mutate(()=>d.curves.push('x')))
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
 input.oninput=()=>{result.innerHTML=math(original.slice(0,start)+input.value+original.slice(start+token.length))}
 input.oninput()
 control(panel,'Replace',()=>{
 area.setRangeText(input.value,start,start+token.length,'end')
 area.dispatchEvent(new Event('input',{bubbles:true}));finish();panel.replaceChildren()
 })
 control(panel,'Cancel',()=>panel.replaceChildren())
 input.select()
 },'Edit '+token+' at '+(start+1))
 b.innerHTML=math(token)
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
 const update=()=>{result.innerHTML=math(source(),true)}
 inputs.forEach(n=>n.oninput=update)
 update()
 control(panel,'Insert',()=>{
 area.setRangeText(source(),area.selectionStart,area.selectionEnd,'end')
 area.dispatchEvent(new Event('input',{bubbles:true}));finish();panel.replaceChildren();area.focus()
 })
 control(panel,'Cancel',()=>panel.replaceChildren())
 inputs[0].focus()
 })
}
actions['Text and formula sizes']=()=>{
 show('Text and formula sizes','<p>Change either or both sizes across all pages. Blank fields keep their current sizes. Locked elements are skipped.</p><div id=sizeGroups></div><div class=row>'+btn('Apply','Apply sizes','primary')+btn('Cancel','Close')+'</div>')
 const changes=[]
 for(let [type,key,label] of [['formula','formula','Formulas'],['text','body','Text boxes']]){
 const items=boxes().flatMap(b=>b.elements).filter(o=>o.data.type===type&&!locked(o))
 const sizes=items.map(o=>style(o)[key]),group=document.createElement('fieldset')
 group.innerHTML='<legend>'+label+' · '+items.length+'</legend><div class=row><input type=number min=0.1 step=any aria-label="'+label+' pt" placeholder="Mixed"> pt <output></output></div>'
 $('#sizeGroups').append(group)
 const line=$('.row',group),input=$('input',line),output=$('output',line)
 group.disabled=!items.length
 if(new Set(sizes).size===1)input.value=sizes[0]
 let delta=0,dirty=false
 input.oninput=()=>{dirty=true;delta=0;output.value=''}
 for(const d of [-.5,.5])control(line,(d>0?'+':'')+d+' pt',()=>{
 dirty=true
 if(input.value)input.value=Math.max(.1,+input.value+d)
 else{delta+=d;output.value=(delta>0?'+':'')+delta+' pt'}
 })
 changes.push(()=>{
 if(!dirty||(!input.value&&!delta))return []
 return items.map((o,i)=>({o,key,value:input.value?+input.value:sizes[i]+delta}))
 })
 }
 actions['Apply sizes']=()=>{
 if(!all('#sizeGroups input').every(n=>n.reportValidity()))return
 const edits=changes.flatMap(fn=>fn())
 if(edits.some(e=>e.value<.1))return alert('Sizes must be at least 0.1 pt.')
 if(edits.length)change(()=>{for(const {o,key,value} of edits){o.style[key]=value;remeasure(o)}})
 modal.close()
 }
 modal.querySelector('#sizeGroups').onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('input'))actions['Apply sizes']()}
}
