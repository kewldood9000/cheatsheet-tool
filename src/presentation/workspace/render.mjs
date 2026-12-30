// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createRender({groupsPort,inspectorPort,layoutPort,modelPort,paperPort,writingPort,formulaPort}){
function expression(s){
 const tokens=s.toLowerCase().match(/\d*\.?\d+|[a-z]+|[^\s]/g)||[]
 let i=0
 function read(min=0){
 let t=tokens[i++],f
 if(t==='x')f=x=>x
 else if(t==='pi')f=()=>Math.PI
 else if(t==='-'){let a=read(3);f=x=>-a(x)}
 else if(Number.isFinite(+t))f=()=>+t
 else{
 modelPort.check(t==='('||('sin cos tan abs sqrt log exp floor ceil atan'.split(' ').includes(t)&&tokens[i++]==='('),'Check function')
 let g=read();modelPort.check(tokens[i++]===')','Missing )');f=t==='('?g:x=>Math[t](g(x))
 }
 while(true){
 let op=tokens[i],p={'+':1,'-':1,'*':2,'/':2,'^':3}[op]
 if(!Number.isInteger(p)||p<min)break
 i++;let a=f,b=read(p+(op==='^'?0:1));f=x=>op==='+'?a(x)+b(x):op==='-'?a(x)-b(x):op==='*'?a(x)*b(x):op==='/'?a(x)/b(x):a(x)**b(x)
 }
 return f
 }
 let f=read();modelPort.check(i===tokens.length,'Unexpected term');return f
}
function graph(d,s,w){
 let W=w,H=W/d.ratio,L=24,R=W-10,T=14,B=H-18
 modelPort.check(d.xMax>d.xMin&&d.yMax>d.yMin&&B>T,'Check graph range or size')
 let X=x=>L+(R-L)*(x-d.xMin)/(d.xMax-d.xMin),Y=y=>B-(B-T)*(y-d.yMin)/(d.yMax-d.yMin)
 let path=(a,color='#8896a2')=>'<path d="'+a+'" fill="none" stroke="'+color+'"/>'
 let out='',label=(x,y,v)=>'<text x="'+x+'" y="'+y+'">'+modelPort.esc(v)+'</text>'
 if(d.grid)for(let i=0;i<=6;i++)out+=path('M'+(L+(R-L)*i/6)+' '+T+'V'+B+'M'+L+' '+(T+(B-T)*i/6)+'H'+R,'#dae1eb')
 let zero=Math.max(T,Math.min(B,Y(0)))
 out+=path('M'+L+' '+zero+'H'+R+'M'+Math.max(L,Math.min(R,X(0)))+' '+T+'V'+B)
 d.curves.forEach((str,j)=>{
 let [src,lo=d.xMin,hi=d.xMax]=str.split(';'),fn=expression(src),data='',move=true
 for(let i=0;i<=300;i++){
 let x=d.xMin+i*(d.xMax-d.xMin)/300,y=fn(x)
 if(x<lo||x>hi||!Number.isFinite(y)||y<d.yMin||y>d.yMax){move=true;continue}
 data+=(move?'M':'L')+X(x).toFixed(2)+' '+Y(y).toFixed(2);move=false
 }
 out+=path(data,[s.graphColor,'#d45228','#5251ae'][j%3])
 })
 let line=''
 for(let [x,y] of d.points){let a=X(x),b=Y(y);if(a<L||a>R||b<T||b>B)continue
 line+=(d.stem?'M'+a+' '+zero+'L':line?'L':'M')+a+' '+b
 out+='<circle cx="'+a+'" cy="'+b+'" r="2" fill="'+s.graphColor+'"/>'}
 return '<svg class="plot" viewBox="0 0 '+W+' '+H+'" font-size="'+s.body*4/3+'">'+out+path(line,s.graphColor)+label(0,10,d.yLabel)+label(0,B,d.yMin)+label(L,B+14,d.xMin)+label(R-15,B+14,d.xMax)+label(W/2,B+14,d.xLabel)+label(W*.35,11,d.annotation)+'</svg>'
}
const math=(v,displayMode=false)=>{try{return formulaPort.render(v,{displayMode,trust:false,maxSize:15,maxExpand:500,strict:'ignore'})}catch{return '<span class=bad>'+modelPort.esc(v||'Invalid equation')+'</span>'}}
function markdownRich(v){return String(v??'').split(/(\$[^$\n]+\$)/).map((x,i)=>i%2?math(x.slice(1,-1)):modelPort.esc(x).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\*([^*]+)\*/g,'<em>$1</em>').replace(/^- /gm,'• ')).join('')}
function content(e,s,project=modelPort.currentProject()){
 s=layoutPort.printedStyle(e,s,project)
 let d=e.data,w=e.w/s.scale
 let title=d.name&&(s.names||d.type!=='formula')?'<b>'+writingPort.rich(d.name).replace(/:?\s*$/,':')+'</b> ':'',body=writingPort.rich(d.text)
 try{switch(d.type){
 case 'formula':body=math(e.boxed?"\\boxed{"+d.latex+"}":d.latex,d.display)+[d.description,d.variables,d.conditions].filter(Boolean).map(x=>'<div>'+writingPort.rich(x)+'</div>').join('');break
 case 'procedure':body=d.steps.map((x,i)=>'<div style="margin-top:'+s.paragraph+'px;padding-left:1.2em;text-indent:-1.2em"><b>'+(i+1)+'.</b> '+writingPort.rich(x)+'</div>').join('');break
 case 'definition':body='<em>'+body+'</em>';break
 case 'variables':body=d.definitions.map(writingPort.rich).join('<br>');break
 case 'warning':case 'condition':body='<span style="color:'+(d.type==='warning'?'#b23916':'#006054')+'"><b>'+(d.type==='warning'?'Watch':'If')+' · </b>'+body+'</span>';break
 case 'example':body=['problem','given','formulas','calculations','answer'].filter(k=>d[k]).map(k=>'<div><b>'+k.toUpperCase()+'</b> '+writingPort.rich(d[k])+'</div>').join('');break
 case 'subheading':body='<b style="font-size:'+s.heading+'pt">'+body+'</b>';break
 case 'divider':body='<div style="border-top:1px solid"></div>';break
 case 'graph':body=graph(d,s,w);break
 case 'diagram':case 'image':body=(d.src?'<img style="aspect-ratio:'+d.ratio+';object-fit:'+(e.imageMode==='Stretch'?'fill':e.imageMode==='Crop'||!e.imageMode&&d.crop?'cover':'contain')+'" src="'+modelPort.esc(d.src)+'">':'<span class=bad>Choose image</span>')+writingPort.rich(d.caption);break
 case 'table':body='<table>'+(d.title?'<caption>'+writingPort.rich(d.title)+'</caption>':'')+(d.headers.length?[d.headers,...d.rows]:d.rows).map((r,i)=>'<tr>'+r.map((v,j)=>{let tag=i||!d.headers.length?'td':'th';return '<'+tag+' style="padding:'+s.cell+'px;width:'+(d.widths[j]?d.widths[j]+'%':'auto')+'">'+writingPort.rich(v)+'</'+tag+'>'}).join('')+'</tr>').join('')+'</table>'+(d.example?'<div>'+writingPort.rich(d.example)+'</div>':'')
 }}catch(err){body='<span class=bad>'+modelPort.esc(err.message)+'</span>'}
 return '<div class="content" style="'+writingPort.frameCSS(e)+'--math-size:'+s.formula+'pt;font:'+s.body+'pt/'+s.line+' '+s.font+';color:'+s.ink+';text-align:'+s.align+';width:'+w+'px;transform:scale('+s.scale+')">'+title+body+'</div>'
}
const pos=o=>'left:'+o.x+'px;top:'+o.y+'px;width:'+o.w+'px;height:'+o.h+'px;'
const node=o=>modelPort.$('[data-id="'+o.id+'"]', modelPort.$('#pages'))
function head(b,s,project=modelPort.currentProject()){s=layoutPort.printedStyle(b,s,project);return '<div class=head style="background:'+s.header+';color:'+s.ink+';font-size:'+s.heading+'pt;font-family:'+s.font+'">'+modelPort.esc((b.sectionTitle&&b.section?b.section+' · ':'')+layoutPort.groupLabel(b,project))+'</div>'}
const handle=(o,project=modelPort.currentProject())=>modelPort.selection.includes(o.id)&&!modelPort.locked(o,project)&&!o.sizeLock?inspectorPort.isImage(o)?inspectorPort.imageHandles():'<span class=handle></span>':''
function boxMarkup(b,project=modelPort.currentProject()){
 let s=modelPort.style(b,project)
 return '<div data-id="'+b.id+'" class=box style="'+pos(b)+'background:'+s.background+';border:'+s.border+'px '+s.borderStyle+' '+s.edge+'">'+head(b,s,project)+'<div class=inner style="position:relative;margin:'+s.padding+'px">'+b.elements.map(e=>'<div class=el data-id="'+e.id+'" style="'+pos(e)+'align-content:'+(e.vertical==='bottom'?'end':e.vertical==='middle'?'center':'start')+'">'+content(e,modelPort.style(e,project),project)+handle(e,project)+'</div>').join('')+'</div>'+handle(b,project)+'</div>'
}
function draw(project=modelPort.currentProject()){
 const {safe,targetCount,find}=modelPort.projectQueries(project)
 modelPort.$('#paper').textContent='@page{size:'+project.width+'in '+project.height+'in;margin:0}'
 modelPort.$('#pages').className=modelPort.grid?'grid':''
 modelPort.$('#pages').innerHTML=project.pages.map((p,i)=>{
 let a=safe(p),W=project.width*96,H=project.height*96
 return '<div class="label '+(i>=targetCount()?'placeholder':'')+'" style="width:'+W*modelPort.zoom+'px">'+(i+1)+' / '+project.pages.length+'　'+modelPort.esc(modelPort.pageLabel(p,project))+'　·　'+project.width+' × '+project.height+' in</div><div class=sheet style="width:'+W*modelPort.zoom+'px;height:'+H*modelPort.zoom+'px"><div class=page data-id="'+p.id+'" style="width:'+W+'px;height:'+H+'px;transform:scale('+modelPort.zoom+')"><div class=safe style="'+pos(a)+'"></div>'+p.boxes.map(b=>boxMarkup(b,project)).join('')+'</div></div>'
 }).join('')
 paperPort.decoratePages(project);groupsPort.drawGroups(project)
 for(let id of modelPort.selection)find(id)&&node(find(id))?.classList.add('sel')
}

// Synchronous candidate rendering; never replace the committed document.
function withRenderedCandidate(project,operation){
 const root=modelPort.$("#pages"),nodes=[...root.childNodes],className=root.className,paper=modelPort.$("#paper").textContent
 try{draw(project);return operation()}finally{root.replaceChildren(...nodes);root.className=className;modelPort.$("#paper").textContent=paper}
}
 return Object.freeze({
  boxMarkup,
  content,
  draw,
  head,
  markdownRich,
  math,
  node,
  pos,
  withRenderedCandidate
 })
}
