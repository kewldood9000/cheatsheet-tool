// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createWriting({appPort,controlsPort,dialogsPort,layoutPort,modelPort,renderPort}){
const tags=['b','i','u','s','sub','sup','mark']
function rich(v){return renderRich(v,false)}
function renderRich(v,editable){
 // Only paired markup is formatting. Standalone units such as [s] are literal.
 const parts=String(v??'').split(/(\$[^$\n]+\$|\[\/?(?:b|i|u|s|sub|sup|mark)\])/g)
 const stack=[]
 for(let i=1;i<parts.length;i+=2){
 const token=parts[i]
 if(token.startsWith('$')){
 const source=token.slice(1,-1)
 parts[i]=editable?'<span contenteditable=false data-equation="'+modelPort.esc(source)+'">'+renderPort.math(source)+'</span>':renderPort.math(source)
 }else if(token[1]!=='/')stack.push(i)
 else if(parts[stack.at(-1)]==='['+token.slice(2)){
 const start=stack.pop(),tag=token.slice(2,-1)
 parts[start]='<'+tag+'>'
 parts[i]='</'+tag+'>'
 }
 }
 return parts.map((part,i)=>i%2?part:renderPort.markdownRich(part)).join('')
}
function frameCSS(e){
 const f=e.frame
 if(!f)return ''
 const color=x=>/^#[0-9a-f]{6}$/i.test(x)?x:'#000000'
 let side=['top','bottom','right','left'].includes(f.side)?'-'+f.side:''
 return 'padding:'+Math.max(0,+f.pad||0)+'px;background:'+(f.fill?color(f.fill):'transparent')+';border'+side+':'+(+f.weight||1)+'px '+(['solid','dotted','dashed','double'].includes(f.line)?f.line:'solid')+' '+color(f.color)+';'
}
function frameControls(o){
 let f=o.frame||{side:'all',weight:1,line:'solid',color:'#111111',pad:2}
 return '<div class=row>'+appPort.btn(o.frame?'Remove border':'▣ Border','Frame')+(o.data.type==='formula'?appPort.btn(o.boxed?'Unbox equation':'Box equation','Box math'):'')+'</div>'+(o.frame?'<details open id=frame><summary>Border & fill</summary>'+appPort.field('Placement',f.side,'side',['all','top','bottom','left','right'])+appPort.field('Stroke width',f.weight,'weight')+appPort.field('Line',f.line,'line',['solid','dotted','dashed','double'])+appPort.field('Padding',f.pad,'pad')+'<label>Stroke<input type=color value="'+modelPort.esc(f.color)+'" data-key=color></label><label>Fill<input type=color value="'+modelPort.esc(f.fill||'#ffffff')+'" data-key=fill></label>'+appPort.btn('Transparent','Clear fill')+'</details>':'')
}
function remeasure(o,project=modelPort.currentProject()){
 const {parent,safe,style}=modelPort.projectQueries(project)
 const b=parent(o),s=style(b),before=o.h
 o.h=layoutPort.measure(o,style(o),project).h
 if(o.h<=before)return
 const moved=[o]
 for(let next of b.elements.filter(e=>e!==o&&!e.locked&&e.y>=o.y+before-.5).sort((a,b)=>a.y-b.y)){
 let y=next.y
 for(let prev of moved)if(prev.x<next.x+next.w&&next.x<prev.x+prev.w)y=Math.max(y,prev.y+prev.h+s.spacing)
 if(y>next.y){next.y=y;moved.push(next)}
 }
 const inner=layoutPort.room(b,project),needed=inner.extra+Math.max(...b.elements.map(e=>e.y+e.h))
 const p=parent(b),r=safe(p)
 if(needed>b.h&&b.y+needed<=r.y+r.h&&!layoutPort.layoutPageObstacles(p,p.boxes.filter(t=>t!==b),project).some(t=>layoutPort.hit({...b,h:needed},t)))b.h=needed
}
appPort.actions.Frame=()=>appPort.change(project=>{let o=modelPort.selected(project);o.frame=o.frame?null:{side:'all',weight:1,line:'solid',color:'#111111',pad:2};if(!o.sizeLock)o.h=layoutPort.measure(o,modelPort.style(o,project),project).h})
appPort.actions['Clear fill']=()=>appPort.change(project=>{let o=modelPort.selected(project);delete o.frame.fill;if(!o.sizeLock)o.h=layoutPort.measure(o,modelPort.style(o,project),project).h})
appPort.actions['Box math']=()=>appPort.change(project=>{let o=modelPort.selected(project);o.boxed=!o.boxed;if(!o.sizeLock)o.h=layoutPort.measure(o,modelPort.style(o,project),project).h})
const symbols='→ right arrow|← left arrow|↑ up arrow|↓ down arrow|↔ both|⇒ implies|⇐ implied|⇔ equivalent|↦ maps|↗ diagonal|↘ diagonal|π pi|ω omega|Ω Omega ohm|θ theta|φ phi|Δ delta|Σ sigma|μ micro mu|λ lambda|τ tau|∞ infinity|≈ approximately|≠ unequal|≤ less|≥ greater|± plus minus|× multiply|÷ divide|∠ angle|√ root|∫ integral|∂ partial|∇ nabla|α alpha|β beta'.split('|')
const templates={Fraction:'\\frac{a}{b}',Integral:'\\int_{a}^{b} f(x)\\,dx',Sum:'\\sum_{n=0}^{N-1} x[n]',Matrix:'\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}',Piecewise:'\\begin{cases}x&x>0\\\\0&x\\le0\\end{cases}'}
function serializeRich(root){
 function convert(n){
 if(n.nodeType===3)return n.nodeValue.replace(/\u00a0/g,' ')
 if(n.dataset?.equation)return '$'+n.dataset.equation+'$'
 let t=n.nodeName.toLowerCase()
 if(t==='br')return '\n'
 if(t==='strike')t='s'
 let inside=Array.from(n.childNodes,convert).join('')
 if(n.style?.backgroundColor)inside='[mark]'+inside+'[/mark]'
 if(tags.includes(t))return '['+t+']'+inside+'[/'+t+']'
 return (t==='div'&&n.previousSibling?'\n':'')+inside
 }
 return Array.from(root.childNodes,convert).join('')
}
function editableHTML(raw){
 return renderRich(raw,true)
}
function writingTools(o){
 if(modelPort.locked(o))return
 let frame=modelPort.$('#frame')
 if(frame)frame.oninput=e=>{
 e.stopPropagation();let n=e.target
 const project=appPort.liveCandidate(o.id),target=modelPort.projectQueries(project).find(o.id)
 target.frame[n.dataset.key]=appPort.val(n);remeasure(target,project);renderPort.draw(project);appPort.previewLive(project)
 }
 for(let area of modelPort.all('#editor textarea')){
 let key=area.dataset.key.slice(5)
 if(['rows','points','widths','curves'].includes(key))continue
 mountEditor(area,o,key)
 }}
function mountEditor(area,o,key){
 const latex=key==='latex',wrap=document.createElement('div'),bar=document.createElement('div'),visual=document.createElement('div')
 area.before(wrap);wrap.className='writer';bar.className='row editbar';visual.className='visual'
 const name=key==='latex'?'LaTeX source':key.replace(/([a-z])([A-Z])/g,'$1 $2')
 area.setAttribute('aria-label',name)
 if(!latex){visual.setAttribute('role','textbox');visual.setAttribute('aria-label',name);visual.setAttribute('aria-multiline','true')}
 wrap.append(bar,area,visual)
 const marks=document.createElement('div')
 marks.className='row editbar'
 function activate(){if(!latex&&!wrap.closest('#expanded'))modelPort.$('#marks').replaceChildren(marks)}
 wrap.addEventListener('focusin',activate)
 if(!latex&&!modelPort.$('#marks').children.length)activate()
 let range
 function rememberRange(){
 const s=getSelection();if(s.rangeCount&&visual.contains(s.anchorNode))range=s.getRangeAt(0).cloneRange()
 }
 function restore(){
 if(latex||!area.hidden){area.focus();return}
 visual.focus()
 if(range&&range.startContainer.isConnected){let s=getSelection();s.removeAllRanges();s.addRange(range)}
 }
 function button(label,title,fn){
 let b=document.createElement('button');b.type='button';b.title=title;b.setAttribute('aria-label',title);b.textContent=label
 b.onmousedown=e=>{rememberRange();e.preventDefault()};b.onclick=()=>{restore();fn()};(['B','I','U','S','x²','x₂','▧','Tx'].includes(label)?marks:bar).append(b)
 }
 function commit(){
 area.value=serializeRich(visual)
 appPort.edit(area);rememberRange()
 }
 function insertText(t){
 restore()
 if(!area.hidden){area.setRangeText(t,area.selectionStart,area.selectionEnd,'end');area.oninput();appPort.edit(area)}
 else document.execCommand('insertText',false,t)
 }
 function sync(){visual.innerHTML=latex?renderPort.math(o.boxed?'\\boxed{'+area.value+'}':area.value,o.data.display):editableHTML(area.value)}
 if(latex){
 controlsPort.equationTools(area,visual,wrap)
 modelPort.$('#formatPanel [data-key="data.display"]').addEventListener('change',sync)
 }
 area.oninput=()=>{sync();if(dialogsPort.modal.contains(area))appPort.edit(area)}
 area.onchange=()=>{if(dialogsPort.modal.contains(area))appPort.finish()}
 area.onblur=()=>appPort.finish()
 if(!latex){
 area.hidden=true;visual.contentEditable='true';visual.oninput=commit;visual.onblur=()=>{rememberRange();appPort.finish()}
 visual.onmouseup=visual.onkeyup=rememberRange;visual.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();document.execCommand('insertLineBreak')}}
 visual.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))}
 visual.ondrop=e=>e.preventDefault()
 visual.ondblclick=e=>{let n=e.target.closest('[data-equation]');if(n){let v=prompt('LaTeX',n.dataset.equation);if(v){n.dataset.equation=v;n.innerHTML=renderPort.math(v);commit()}}}
 for(let [t,k] of Object.entries({B:'bold',I:'italic',U:'underline',S:'strikeThrough','x²':'superscript','x₂':'subscript','▧':'hiliteColor','Tx':'removeFormat'}))button(t,k,()=>document.execCommand(k,false,k==='hiliteColor'?'#ffeb81':null))
 button('→','Insert arrow',()=>insertText('→'))
 button('Code','Toggle source',()=>{area.hidden=!area.hidden;visual.hidden=!area.hidden;sync();(area.hidden?visual:area).focus()})
 }
 let panel=document.createElement('div');panel.className='writerTools';bar.after(panel)
 button('Ω','Search symbols',()=>{
 panel.innerHTML='<input type=search aria-label="Find symbol" placeholder="Find symbol"><div class=row></div>'
 let search=modelPort.$('input',panel)
 search.oninput=()=>{let out=modelPort.$('div',panel);out.replaceChildren()
 for(let entry of symbols.filter(s=>s.toLowerCase().includes(search.value.toLowerCase()))){
 let b=document.createElement('button');b.textContent=entry.split(' ')[0];b.title=entry;b.onclick=()=>{insertText(b.textContent);panel.replaceChildren()};out.append(b)
 }}
 search.oninput();search.focus()
 })
 button('ƒx','Equation templates',()=>{
 panel.replaceChildren()
 for(let [name,t] of Object.entries({...templates,Custom:''})){
 let b=document.createElement('button');b.textContent=name;b.onclick=()=>{
 let src=t||prompt('LaTeX expression')
 if(src){if(latex)insertText(src);else{area.value=area.hidden?serializeRich(visual):area.value;if(area.hidden){restore();document.execCommand('insertHTML',false,'<span contenteditable="false" data-equation="'+modelPort.esc(src)+'">'+renderPort.math(src)+'</span>');commit()}else insertText('$'+src+'$')}}
 panel.replaceChildren()
 };panel.append(b)}
 })
 button('⛶','Expand editor',()=>{
 if(dialogsPort.modal.open){dialogsPort.modal.close();return}
 let marker=document.createComment('editor')
 wrap.before(marker);dialogsPort.show('Edit '+(latex?'equation':modelPort.esc(name)),'<div id=expanded></div>');modelPort.$('#expanded').append(wrap);if(!latex)wrap.prepend(marks)
 restore()
 dialogsPort.modal.addEventListener('close',()=>{appPort.finish();marker.replaceWith(wrap);activate()},{once:true})
 })
 sync()
}
let lastPress={}
function doublePress(id,e){let prev=lastPress;lastPress={id,x:e.clientX,y:e.clientY,t:e.timeStamp};return prev.id===id&&e.timeStamp-prev.t<470&&Math.hypot(prev.x-e.clientX,prev.y-e.clientY)<6}
function openInline(o){
 if(modelPort.locked(o))return
 appPort.choose(o)
 if(modelPort.$('#editor').hidden){modelPort.$('#showEditor').click();modelPort.$('#editor .writer textarea:not([hidden]),#editor .visual[contenteditable]')?.focus();return}
 let input=modelPort.$('#editor .writer textarea:not([hidden]),#editor .visual[contenteditable]')
 if(!input)return
 let r=renderPort.node(o).getBoundingClientRect(),wrap=input.closest('.writer')
 wrap.classList.add('floating')
 wrap.style.left=Math.max(6,Math.min(innerWidth-426,r.left))+'px'
 wrap.style.top=Math.max(6,Math.min(innerHeight-wrap.offsetHeight-12,r.top))+'px'
 input.focus()
 const stop=e=>{if(e.type==='pointerdown'&&wrap.contains(e.target)||e.type==='keydown'&&e.key!=='Escape')return
 wrap.classList.remove('floating');appPort.finish();document.removeEventListener('pointerdown',stop,true);document.removeEventListener('keydown',stop,true)}
 document.addEventListener('pointerdown',stop,true);document.addEventListener('keydown',stop,true)
}
 return Object.freeze({
  doublePress,
  frameCSS,
  frameControls,
  openInline,
  remeasure,
  rich,
  writingTools
 })
}
