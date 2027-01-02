import {graphExpression} from '../../domain/document/graph.mjs'
import {safe as safeOf,style,targetCount,find} from '../../domain/document/queries.mjs'
import {groupDividerDefaults} from '../../domain/document/defaults.mjs'
import {groupLabel} from '../../domain/layout/policy.mjs'
import {folio} from '../../domain/layout/space.mjs'
import {bounds} from '../../domain/layout/frame-sizing.mjs'
import {printedStyle,graphLabelPoints} from '../../domain/typography/points.mjs'
import {graphLabelMetrics} from './graph-metrics.mjs'
import {branchHeadingVisible,helperCaptions,topicHelperCaptions} from '../../domain/document/hierarchy.mjs'
import {guard} from '../../domain/shared/diagnostics.mjs'
const check=guard('render.graph')

// Browser renderer shared by live pages, document candidates and measurement.
// All document inputs are explicit. The caller supplies presentation handles
// and page labels; no committed state or UI actions belong to this adapter.
export function createBrowserRenderer({root,paperNode,formulaPort,esc}){
const document=root.ownerDocument,all=(q,n)=>[...n.querySelectorAll(q)]
function graph(d,s,w,font){
 const k=Math.max(1,font/8)
 let W=w,H=W/d.ratio,L=24*k,R=W-10*k,T=14*k,B=H-18*k
 check(d.xMax>d.xMin&&d.yMax>d.yMin&&B>T,'INVALID_GEOMETRY','Check graph range or size')
 let X=x=>L+(R-L)*(x-d.xMin)/(d.xMax-d.xMin),Y=y=>B-(B-T)*(y-d.yMin)/(d.yMax-d.yMin)
 let path=(a,color='#8896a2')=>'<path d="'+a+'" fill="none" stroke="'+color+'"/>'
 let out='',label=(x,y,v)=>'<text x="'+x+'" y="'+y+'">'+esc(v)+'</text>'
 if(d.grid)for(let i=0;i<=6;i++)out+=path('M'+(L+(R-L)*i/6)+' '+T+'V'+B+'M'+L+' '+(T+(B-T)*i/6)+'H'+R,'#dae1eb')
 let zero=Math.max(T,Math.min(B,Y(0)))
 out+=path('M'+L+' '+zero+'H'+R+'M'+Math.max(L,Math.min(R,X(0)))+' '+T+'V'+B)
 d.curves.forEach((str,j)=>{
 let [src,lo=d.xMin,hi=d.xMax]=str.split(';'),fn=graphExpression(src),data='',move=true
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
 return '<svg class="plot" viewBox="0 0 '+W+' '+H+'" font-size="'+font+'">'+out+path(line,s.graphColor)+label(0,10*k,d.yLabel)+label(0,B,d.yMin)+label(L,B+14*k,d.xMin)+label(R-15*k,B+14*k,d.xMax)+label(W/2,B+14*k,d.xLabel)+label(W*.35,11*k,d.annotation)+'</svg>'
}
const math=(v,displayMode=false)=>{try{return formulaPort.render(v,{displayMode,trust:false,maxSize:15,maxExpand:500,strict:'ignore'})}catch{return '<span class=bad>'+esc(v||'Invalid equation')+'</span>'}}
function markdownRich(v){return String(v??'').split(/(\$[^$\n]+\$)/).map((x,i)=>i%2?math(x.slice(1,-1)):esc(x).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\*([^*]+)\*/g,'<em>$1</em>').replace(/^- /gm,'• ')).join('')}
function rich(v){return renderRich(v,false)}
function renderRich(v,editable){
 // Only paired markup is formatting. Standalone units such as [s] are literal.
 const parts=String(v??'').split(/(\$[^$\n]+\$|\[\/?(?:b|i|u|s|sub|sup|mark)\])/g)
 const stack=[]
 for(let i=1;i<parts.length;i+=2){
 const token=parts[i]
 if(token.startsWith('$')){
 const source=token.slice(1,-1)
 parts[i]=editable?'<span contenteditable=false data-equation="'+esc(source)+'">'+math(source)+'</span>':math(source)
 }else if(token[1]!=='/')stack.push(i)
 else if(parts[stack.at(-1)]==='['+token.slice(2)){
 const start=stack.pop(),tag=token.slice(2,-1)
 parts[start]='<'+tag+'>'
 parts[i]='</'+tag+'>'
 }
 }
 return parts.map((part,i)=>i%2?part:markdownRich(part)).join('')
}
function frameCSS(e){
 const f=e.frame
 if(!f)return ''
 const color=x=>/^#[0-9a-f]{6}$/i.test(x)?x:'#000000'
 let side=['top','bottom','right','left'].includes(f.side)?'-'+f.side:''
 return 'padding:'+Math.max(0,+f.pad||0)+'px;background:'+(f.fill?color(f.fill):'transparent')+';border'+side+':'+(+f.weight||1)+'px '+(['solid','dotted','dashed','double'].includes(f.line)?f.line:'solid')+' '+color(f.color)+';'
}
function content(e,s,project){
 s=printedStyle(project,e,s)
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
 case 'graph':{
 const f=e.frame,pad=f?Math.max(0,+f.pad||0):0,weight=f?(+f.weight||1):0
 // CSS border-box content width excludes horizontal frame padding/borders.
 // Matching the SVG viewBox prevents a framed plot or element scale from
 // silently reducing physical label points during print or measurement.
 const inset=2*pad+weight*(f?.side==='left'||f?.side==='right'?1:f?.side==='top'||f?.side==='bottom'?0:2)
 body=graph(d,s,w-inset,graphLabelPoints(project,e)*4/3/s.scale);break
 }
 case 'diagram':case 'image':body=(d.src?'<img style="aspect-ratio:'+d.ratio+';object-fit:'+(e.imageMode==='Stretch'?'fill':e.imageMode==='Crop'||!e.imageMode&&d.crop?'cover':'contain')+'" src="'+esc(d.src)+'">':'<span class=bad>Choose image</span>')+rich(d.caption);break
 case 'table':body='<table>'+(d.title?'<caption>'+rich(d.title)+'</caption>':'')+(d.headers.length?[d.headers,...d.rows]:d.rows).map((r,i)=>'<tr>'+r.map((v,j)=>{let tag=i||!d.headers.length?'td':'th';return '<'+tag+' style="padding:'+s.cell+'px;width:'+(d.widths[j]?d.widths[j]+'%':'auto')+'">'+rich(v)+'</'+tag+'>'}).join('')+'</tr>').join('')+'</table>'+(d.example?'<div>'+rich(d.example)+'</div>':'')
 }}catch(err){body='<span class=bad>'+esc(err.message)+'</span>'}
 return '<div class="content" style="'+frameCSS(e)+'--math-size:'+s.formula+'pt;font:'+s.body+'pt/'+s.line+' '+s.font+';color:'+s.ink+';text-align:'+s.align+';width:'+w+'px;transform:scale('+s.scale+')">'+title+body+helperCaptions(project,e).map(c=>'<div>'+esc(c)+'</div>').join('')+'</div>'
}
const pos=o=>'left:'+o.x+'px;top:'+o.y+'px;width:'+o.w+'px;height:'+o.h+'px;'
const node=o=>root.querySelector('[data-id="'+o.id+'"]')
function head(b,s,project){const visible=branchHeadingVisible(project,b),captions=topicHelperCaptions(project,b);if(!visible&&!captions.length)return '<div class=head style="display:none"></div>';s=printedStyle(project,b,s);return '<div class=head style="background:'+s.header+';color:'+s.ink+';font-size:'+s.heading+'pt;font-family:'+s.font+'">'+(visible?esc((b.sectionTitle&&b.section?b.section+' · ':'')+groupLabel(project,b)):'')+captions.map(c=>'<div>'+esc(c)+'</div>').join('')+'</div>'}
function boxMarkup(b,project,handle=()=>''){
 let s=style(project,b)
 return '<div data-id="'+b.id+'" class=box style="'+pos(b)+'background:'+s.background+';border:'+s.border+'px '+s.borderStyle+' '+s.edge+'">'+head(b,s,project)+'<div class=inner style="position:relative;margin:'+s.padding+'px">'+b.elements.map(e=>'<div class=el data-id="'+e.id+'" style="'+pos(e)+'align-content:'+(e.vertical==='bottom'?'end':e.vertical==='middle'?'center':'start')+'">'+content(e,style(project,e),project)+handle(e,project)+'</div>').join('')+'</div>'+handle(b,project)+'</div>'
}
function inkSVG(a){
 let [[x,y],...rest]=a.points,[u,v]=rest.at(-1)||[x,y],angle=Math.atan2(v-y,u-x)
 let shape='<polyline points="'+a.points.map(t=>t.join(',')).join(' ')+'"/>'
 if(a.kind==='Rectangle')shape='<rect x="'+Math.min(x,u)+'" y="'+Math.min(y,v)+'" width="'+Math.abs(x-u)+'" height="'+Math.abs(y-v)+'"/>'
 if(a.kind==='Arrow')shape+='<path d="M'+u+' '+v+'l'+(-13*Math.cos(angle-.5))+' '+(-13*Math.sin(angle-.5))+' M'+u+' '+v+'l'+(-13*Math.cos(angle+.5))+' '+(-13*Math.sin(angle+.5))+'"/>'
 if(a.kind==='Label')shape='<text x="'+x+'" y="'+y+'" font-size="'+(a.weight+11)+'" stroke="none" fill="'+a.color+'">'+esc(a.label)+'</text>'
 let dash={Dotted:'1 5',Dashed:'9 5'}[a.line]||'none'
 return '<svg class="ink" data-ink="'+a.id+'" style="z-index:'+(a.behind?0:4)+'" width="100%" height="100%"><g stroke="'+a.color+'" stroke-width="'+a.weight+'" stroke-linecap="round" stroke-dasharray="'+dash+'" fill="'+(a.fill&&a.kind==='Rectangle'?a.color:'none')+'">'+shape+(a.line==='Double'?'<g stroke="white" stroke-width="'+a.weight/3+'">'+shape+'</g>':'')+'</g></svg>'
}
function decoratePages(project){
 for(let p of project.pages){
 let root=node(p),f=folio(project,p),v=project.numbers
 if(f){let n=document.createElement('div');n.className='number';n.style.cssText=pos(f)
 Object.assign(n.style,{color:v.color,fontSize:v.size+'pt',fontStyle:v.font==='Italic'?'italic':'normal',fontWeight:v.font==='Bold'?'bold':'normal',textAlign:f.right?'right':'left'})
 n.textContent=f.text;root.append(n)}
 for(let a of p.ink||[])root.insertAdjacentHTML('beforeend',inkSVG(a))
 for(let name of [...new Set(p.boxes.map(b=>b.section||''))].filter(Boolean)){
 let group=p.boxes.filter(b=>b.section===name)
 if(!group.some(b=>b.outline))continue
 let x=Math.min(...group.map(b=>b.x)),y=Math.min(...group.map(b=>b.y))
 let n=document.createElement('div');n.className='boundary';n.style.cssText=pos({x,y,w:Math.max(...group.map(b=>b.x+b.w))-x,h:Math.max(...group.map(b=>b.y+b.h))-y})
 root.append(n)
 }
 }}
function drawGroups(project){
 for(const p of project.pages)for(const g of project.groups||[]){
 const members=p.boxes.filter(b=>b.groupId===g.id)
 if(!members.length)continue
 const r=bounds(members),d={...groupDividerDefaults,...g.divider}
 if(g.presentation?.borderVisible===false)continue
 if(g.presentation?.compact){d.weight=Math.min(d.weight,1);d.outline=false}
 function line(x,y,w,h,outline){
 const n=document.createElement('div');n.className='groupLine'
 n.style.cssText=pos({x,y,w,h})
 if(outline)n.style.border=d.weight+'px solid '+d.color
 else n.style.background=d.color
 node(p).append(n)
 }
 if(d.visible){
 // Draw only across occupied top edges, never through a neighboring group.
 for(const b of members){
 let spans=[[b.x,b.x+b.w]]
 for(const t of members.filter(t=>t!==b&&t.y<b.y&&t.y+t.h>=b.y-.5)){
 spans=spans.flatMap(([x,u])=>[[x,Math.min(u,t.x)],[Math.max(x,t.x+t.w),u]]).filter(([x,u])=>u>x)
 }
 for(const [x,u] of spans)if(u-x>d.inset*2)line(x+d.inset,b.y+d.offset,u-x-2*d.inset,d.weight,false)
 }
 }
 if(d.outline)line(r.x,r.y,r.w,r.h,true)
 }
}
function draw(project,{zoom,grid,selection,pageLabel,handle}){
 paperNode.textContent='@page{size:'+project.width+'in '+project.height+'in;margin:0}'
 root.className=grid?'grid':''
 root.innerHTML=project.pages.map((p,i)=>{
 let a=safeOf(project,p),W=project.width*96,H=project.height*96
 return '<div class="label '+(i>=targetCount(project)?'placeholder':'')+'" style="width:'+W*zoom+'px">'+(i+1)+' / '+project.pages.length+'　'+esc(pageLabel(p,project))+'　·　'+project.width+' × '+project.height+' in</div><div class=sheet style="width:'+W*zoom+'px;height:'+H*zoom+'px"><div class=page data-id="'+p.id+'" style="width:'+W+'px;height:'+H+'px;transform:scale('+zoom+')"><div class=safe style="'+pos(a)+'"></div>'+p.boxes.map(b=>boxMarkup(b,project,handle)).join('')+'</div></div>'
 }).join('')
 decoratePages(project);drawGroups(project)
 for(let id of selection)find(project,id)&&node(find(project,id))?.classList.add('sel')
}

function withRenderedCandidate(project,view,operation){
 const nodes=[...root.childNodes],className=root.className,paper=paperNode.textContent
 try{draw(project,view);return operation()}finally{root.replaceChildren(...nodes);root.className=className;paperNode.textContent=paper}
}
async function ready(){await Promise.all([document.fonts.ready,...[...root.querySelectorAll('img')].map(i=>i.decode().catch(()=>{}))])}
function clearWarnings(){root.querySelectorAll('.err').forEach(n=>n.classList.remove('err'))}
function highlightWarnings(warnings){for(const [id] of warnings)node({id})?.classList.add('err')}
function headingHeight(o,zoom){return node(o).querySelector('.head').getBoundingClientRect().height/zoom}
function inkBounds(project,zoom){
 const facts=new Map()
 function ink(o,origin,selectors){
  const root=node(o),out=[],base=origin.getBoundingClientRect()
  const add=r=>{if(r.width>0&&r.height>0)out.push({x:(r.left-base.left)/zoom,y:(r.top-base.top)/zoom,w:r.width/zoom,h:r.height/zoom})}
  for(const c of all(selectors,root)){
   const walker=document.createTreeWalker(c,NodeFilter.SHOW_TEXT),range=document.createRange()
   let t;while(t=walker.nextNode())if(t.textContent.trim()&&!t.parentElement.closest('.katex,svg')){range.selectNodeContents(t);for(const r of range.getClientRects())add(r)}
   for(const n of all('.katex,img,svg.plot',c))add(n.getBoundingClientRect())
  }
  facts.set(o.id,out)
 }
 for(const p of project.pages)for(const b of p.boxes){
  ink(b,node(p),'.head,.content')
  for(const e of b.elements)ink(e,node(b).querySelector('.inner'),'.content')
 }
 return facts
}
function elementMetrics(o,zoom){
 const c=node(o).querySelector('.content')
 const formulas=[...c.querySelectorAll('.katex')].map(m=>{
  const cell=m.closest('td,th')
  return {width:m.getBoundingClientRect().width/zoom,cell:cell?{scrollWidth:cell.scrollWidth,clientWidth:cell.clientWidth}:null}
 })
 return {formulas,scrollWidth:c.scrollWidth,height:c.getBoundingClientRect().height/zoom,graphLabels:graphLabelMetrics(c),invalid:!!(c.querySelector('.bad')||[...c.querySelectorAll('img')].some(i=>i.complete&&!i.naturalWidth))}
}
// Sample usable cells only. Text ranges leave line tails and unused heading space free.
function analyze(project,p,zoom,step){
 let a=safeOf(project,p),root=node(p),origin=root.getBoundingClientRect()
 let W=Math.ceil(a.w/step),H=Math.ceil(a.h/step),map=new Uint8Array(W*H)
 function mark(r,v,pad=0){
 let x=(r.left-origin.left)/zoom-a.x,y=(r.top-origin.top)/zoom-a.y
 for(let i=Math.max(0,Math.floor((y-pad)/step));i<Math.min(H,Math.ceil((y+r.height/zoom+pad)/step));i++)
 for(let j=Math.max(0,Math.floor((x-pad)/step));j<Math.min(W,Math.ceil((x+r.width/zoom+pad)/step));j++)map[i*W+j]=Math.max(map[i*W+j],v)
 }
 for(let b of p.boxes){
 let n=node(b),s=style(project,b)
 mark(n.getBoundingClientRect(),1)
 for(let c of all('.head,.content',n)){
 let walker=document.createTreeWalker(c,NodeFilter.SHOW_TEXT),t,range=document.createRange()
 let ink=r=>{mark(r,2,s.spacing/2);mark(r,3)}
 while(t=walker.nextNode())if(t.textContent.trim()&&!t.parentElement.closest('.katex,svg')){range.selectNodeContents(t);for(let r of range.getClientRects())ink(r)}
 for(let obj of all('.katex,img,svg.plot',c))ink(obj.getBoundingClientRect())
 }}
 let canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;canvas.style.cssText=pos(a);root.append(canvas)
 let ctx=canvas.getContext('2d'),counts=[0,0,0,0]
 map.forEach((v,i)=>{counts[v]++;if(v<2){ctx.fillStyle=v?'#fb990c55':'#2887ed33';ctx.fillRect(i%W,Math.floor(i/W),1,1)}})
 let area=a.w*a.h/9216,ratio=n=>(100*n/map.length).toFixed(1)+'%',ink=area*counts[3]/map.length
 return area.toFixed(2)+' in² usable · '+ink.toFixed(1)+' occupied · '+(area-ink).toFixed(1)+' unused · '+ratio(map.length-counts[0])+' boxed · '+Math.round(100*counts[3]/Math.max(1,map.length-counts[0]))+'% internal use · '+ratio(counts[0]+counts[1])+' potentially recoverable'
}

 return Object.freeze({boxMarkup,content,draw,head,markdownRich,math,renderRich,frameCSS,inkSVG,node,pos,ready,withRenderedCandidate,clearWarnings,highlightWarnings,headingHeight,elementMetrics,analyze,inkBounds})
}
