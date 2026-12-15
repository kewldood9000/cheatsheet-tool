'use strict'
const paths={
 Save:'M4 3h12l5 5v13H3V3h1 M8 3v6h8V3 M7 21v-8h10v8',
 Undo:'M9 5 3 11l6 6 M4 11h10q7 0 7 8',
 Redo:'M15 5l6 6-6 6 M20 11H10q-7 0-7 8',
 Delete:'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
 'Add page':'M14 2H4v20h16V8l-6-6v6h6 M8 14h8 M12 10v8',
 'Add topic':'M3 4h18v16H3z M3 8h18 M9 14h6 M12 11v6',
 'Auto-Fill':'M3 3h18M3 21h18M12 10V5m-3 3 3-3 3 3M12 14v5m-3-3 3 3 3-3M4 12h16',
 'Auto-Cram':'M3 3h18M3 21h18M12 4v5m-3-3 3 3 3-3M12 20v-5m-3 3 3-3 3 3M4 12h16',
 'Auto-Optimize':'M4 3h7v7H4z M4 14h7v7H4z M15 3v6m-3-3h6 M14 16l3 3 5-7',
 'Auto-Pack':'M3 3h7v10H3z M14 3h7v5h-7z M14 12h7v9h-7z M3 17h7v4H3z',
 'Auto-Fit':'M3 3l6 6 M4 9h5V4 M21 3l-6 6 M20 9h-5V4 M3 21l6-6 M4 15h5v5 M21 21l-6-6 M20 15h-5v5',
 Whitespace:'M3 3h18v18H3z M3 10h18 M10 10v11 M15 17l3-3',
 Validate:'M4 12l5 5L20 6',
 Preview:'M2 12Q12-4 22 12Q12 28 2 12Z M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
 'Export PDF':'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5',
 '−':'M5 12h14','+':'M5 12h14M12 5v14'
}
function toolIcon(cmd,label=cmd,show=false){
 return '<button type="button" title="'+label+'" aria-label="'+label+'" data-cmd="'+cmd+'"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[cmd]+'"/></svg>'+(show?label:'')+'</button>'
}
function buildToolbar(){
 const menus={File:'New|Open|Save|Save As|Import Content|Export Content|Export PDF',Edit:'Find and replace|Undo|Redo|Copy|Paste|Duplicate',Insert:'Add page|Add topic|New topic group|Group topics|Drawing','Page Setup':'Page setup|Page numbers',Layout:'Layout settings|Auto-Pack|Auto-Fit|Auto-Optimize|Auto-Cram|Auto-Fill',Format:'Formatting|Text and formula sizes',View:'Interface size|Thumbnails|Fit width|Whitespace|Validate|Preview'}
 let bar=$('#menus')
 bar.innerHTML=Object.entries(menus).map(([name,items])=>'<details><summary>'+name+'</summary><div>'+buttons(items)+'</div></details>').join('')+btn('Help')
 function close(except){all('details',bar).forEach(m=>{if(m!==except)m.open=false})}
 document.addEventListener('click',e=>close(e.target.closest('#menus summary')?.parentElement))
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#menus details[open]')){close();e.stopImmediatePropagation()}},true)
 const group=(items,labels=false)=>'<div class="tools">'+items.split('|').map(k=>toolIcon(k,k,labels)).join('')+'</div>'
 $('nav').innerHTML=group('Save|Undo|Redo')+'<div class="tools">'+toolIcon('−','Zoom out')+'<button title="Fit width" aria-label="Fit width" data-cmd="Fit width" id="zoom"></button>'+toolIcon('+','Zoom in')+'</div>'+group('Add page|Add topic',true)+group('Auto-Pack|Auto-Fit|Auto-Optimize|Auto-Cram|Auto-Fill',true)+group('Whitespace|Validate|Preview',true)+toolIcon('Export PDF','Export PDF',true)
 setupHints()
}
function syncToolbar(){
 $('#zoom').textContent=Math.round(zoom*100)+'%'
 for(let [cmd,on] of [['Whitespace',heat]])$('nav [data-cmd="'+cmd+'"]').setAttribute('aria-pressed',on)
 for(let [cmd,stack] of [['Undo',undo],['Redo',redo]])$('nav [data-cmd="'+cmd+'"]').disabled=!stack.length
}
