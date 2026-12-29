'use strict';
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
 check(t==='('||('sin cos tan abs sqrt log exp floor ceil atan'.split(' ').includes(t)&&tokens[i++]==='('),'Check function')
 let g=read();check(tokens[i++]===')','Missing )');f=t==='('?g:x=>Math[t](g(x))
 }
 while(true){
 let op=tokens[i],p={'+':1,'-':1,'*':2,'/':2,'^':3}[op]
 if(!Number.isInteger(p)||p<min)break
 i++;let a=f,b=read(p+(op==='^'?0:1));f=x=>op==='+'?a(x)+b(x):op==='-'?a(x)-b(x):op==='*'?a(x)*b(x):op==='/'?a(x)/b(x):a(x)**b(x)
 }
 return f
 }
 let f=read();check(i===tokens.length,'Unexpected term');return f
}
function graph(d,s,w){
 let W=w,H=W/d.ratio,L=24,R=W-10,T=14,B=H-18
 check(d.xMax>d.xMin&&d.yMax>d.yMin&&B>T,'Check graph range or size')
 let X=x=>L+(R-L)*(x-d.xMin)/(d.xMax-d.xMin),Y=y=>B-(B-T)*(y-d.yMin)/(d.yMax-d.yMin)
 let path=(a,color='#8896a2')=>'<path d="'+a+'" fill="none" stroke="'+color+'"/>'
 let out='',label=(x,y,v)=>'<text x="'+x+'" y="'+y+'">'+esc(v)+'</text>'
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
const math=(v,displayMode=false)=>{try{return katex.renderToString(v,{displayMode,trust:false,maxSize:15,maxExpand:500,strict:'ignore'})}catch{return '<span class=bad>'+esc(v||'Invalid equation')+'</span>'}}
function markdownRich(v){return String(v??'').split(/(\$[^$\n]+\$)/).map((x,i)=>i%2?math(x.slice(1,-1)):esc(x).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\*([^*]+)\*/g,'<em>$1</em>').replace(/^- /gm,'• ')).join('')}
function content(e,s,project=doc){
 s=printedStyle(e,s,project)
 let d=e.data,w=e.w/s.scale
 let title=d.name&&(s.names||d.type!=='formula')?'<b>'+rich(d.name).replace(/:?\s*$/,':')+'</b> ':'',body=rich(d.text)
 try{switch(d.type){
 case 'formula':body=math(e.boxed?"\\boxed{"+d.latex+"}":d.latex,d.display)+[d.description,d.variables,d.conditions].filter(Boolean).map(x=>'<div>'+rich(x)+'</div>').join('');break
 case 'procedure':body=d.steps.map((x,i)=>'<div style="margin-top:'+s.paragraph+'px;padding-left:1.2em;text-indent:-1.2em"><b>'+(i+1)+'.</b> '+rich(x)+'</div>').join('');break
 case 'definition':body='<em>'+body+'</em>';break
 case 'variables':body=d.definitions.map(rich).join('<br>');break
 case 'warning':case 'condition':body='<span style="color:'+(d.type==='warning'?'#b23916':'#006054')+'"><b>'+(d.type==='warning'?'Watch':'If')+' · </b>'+body+'</span>';break
 case 'example':body=['problem','given','formulas','calculations','answer'].filter(k=>d[k]).map(k=>'<div><b>'+k.toUpperCase()+'</b> '+rich(d[k])+'</div>').join('');break
 case 'subheading':body='<b style="font-size:'+s.heading+'pt">'+body+'</b>';break
 case 'divider':body='<div style="border-top:1px solid"></div>';break
 case 'graph':body=graph(d,s,w);break
 case 'diagram':case 'image':body=(d.src?'<img style="aspect-ratio:'+d.ratio+';object-fit:'+(e.imageMode==='Stretch'?'fill':e.imageMode==='Crop'||!e.imageMode&&d.crop?'cover':'contain')+'" src="'+esc(d.src)+'">':'<span class=bad>Choose image</span>')+rich(d.caption);break
 case 'table':body='<table>'+(d.title?'<caption>'+rich(d.title)+'</caption>':'')+(d.headers.length?[d.headers,...d.rows]:d.rows).map((r,i)=>'<tr>'+r.map((v,j)=>{let tag=i||!d.headers.length?'td':'th';return '<'+tag+' style="padding:'+s.cell+'px;width:'+(d.widths[j]?d.widths[j]+'%':'auto')+'">'+rich(v)+'</'+tag+'>'}).join('')+'</tr>').join('')+'</table>'+(d.example?'<div>'+rich(d.example)+'</div>':'')
 }}catch(err){body='<span class=bad>'+esc(err.message)+'</span>'}
 return '<div class="content" style="'+frameCSS(e)+'--math-size:'+s.formula+'pt;font:'+s.body+'pt/'+s.line+' '+s.font+';color:'+s.ink+';text-align:'+s.align+';width:'+w+'px;transform:scale('+s.scale+')">'+title+body+'</div>'
}
const pos=o=>'left:'+o.x+'px;top:'+o.y+'px;width:'+o.w+'px;height:'+o.h+'px;'
const node=o=>$('[data-id="'+o.id+'"]', $('#pages'))
function head(b,s,project=doc){s=printedStyle(b,s,project);return '<div class=head style="background:'+s.header+';color:'+s.ink+';font-size:'+s.heading+'pt;font-family:'+s.font+'">'+esc((b.sectionTitle&&b.section?b.section+' · ':'')+groupLabel(b,project))+'</div>'}
const handle=(o,project=doc)=>selection.includes(o.id)&&!locked(o,project)&&!o.sizeLock?isImage(o)?imageHandles():'<span class=handle></span>':''
function boxMarkup(b,project=doc){
 let s=style(b,project)
 return '<div data-id="'+b.id+'" class=box style="'+pos(b)+'background:'+s.background+';border:'+s.border+'px '+s.borderStyle+' '+s.edge+'">'+head(b,s,project)+'<div class=inner style="position:relative;margin:'+s.padding+'px">'+b.elements.map(e=>'<div class=el data-id="'+e.id+'" style="'+pos(e)+'align-content:'+(e.vertical==='bottom'?'end':e.vertical==='middle'?'center':'start')+'">'+content(e,style(e,project),project)+handle(e,project)+'</div>').join('')+'</div>'+handle(b,project)+'</div>'
}
function draw(){
 $('#paper').textContent='@page{size:'+doc.width+'in '+doc.height+'in;margin:0}'
 $('#pages').className=grid?'grid':''
 $('#pages').innerHTML=doc.pages.map((p,i)=>{
 let a=safe(p),W=doc.width*96,H=doc.height*96
 return '<div class="label '+(i>=targetCount()?'placeholder':'')+'" style="width:'+W*zoom+'px">'+(i+1)+' / '+doc.pages.length+'　'+esc(pageLabel(p))+'　·　'+doc.width+' × '+doc.height+' in</div><div class=sheet style="width:'+W*zoom+'px;height:'+H*zoom+'px"><div class=page data-id="'+p.id+'" style="width:'+W+'px;height:'+H+'px;transform:scale('+zoom+')"><div class=safe style="'+pos(a)+'"></div>'+p.boxes.map(b=>boxMarkup(b)).join('')+'</div></div>'
 }).join('')
 decoratePages();drawGroups()
 for(let id of selection)find(id)&&node(find(id))?.classList.add('sel')
}
