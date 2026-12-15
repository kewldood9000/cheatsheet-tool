const path=require('path'),assert=require('assert'),url=require('url')
const modules=path.resolve(process.execPath,'../../../node/node_modules')
function resolve(name){try{return require.resolve(name)}catch{return require.resolve(path.join(modules,name))}}
;(async()=>{
 const pdfjs=await import(url.pathToFileURL(resolve('pdfjs-dist/legacy/build/pdf.mjs')).href)
 const browser=await require(resolve('playwright')).chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({offline:true})
 await p.goto(url.pathToFileURL(path.resolve('index.html')).href)
 for(const [w,h,z,spill] of [[8.5,11,1,false],[8.5,11,1.3,true],[8.5,11,.55,false],[11,8.5,.77,true],[210/25.4,297/25.4,1.4,true]]){
 const preview=await p.evaluate(async({w,h,z,spill})=>{
 doc=fresh();doc.width=w;doc.height=h;zoom=z;doc.pages.push(page())
 for(let i=0;i<2;i++){
 const b=box();Object.assign(b,{x:12,y:12,w:w*96-24,h:h*96-24})
 doc.pages[i].boxes.push(b)
 for(const right of [false,true]){
 const e=element('text');e.data.text=(right?'Right':'Left')+i
 Object.assign(e,{x:right?w*96-96:0,y:right?h*96-100:0,w:55,h:20});b.elements.push(e)
 }
 }
 refresh();await ready()
 if(spill){
 const extra=document.createElement('div')
 extra.style.cssText='position:absolute;top:0;left:0;width:1056px;height:1px'
 document.querySelector('.page').append(extra)
 }
 openPaperPreview()
 const proof=document.querySelector('#proofPages .page')
 const [first,last]=Array.from(proof.querySelectorAll('.el'),el=>el.getBoundingClientRect())
 const scale=proof.getBoundingClientRect().width/(w*72)
 modal.close()
 return [(last.x-first.x)/scale,(last.y-first.y)/scale]
 },{w,h,z,spill})
 const pdf=await pdfjs.getDocument({data:new Uint8Array(await p.pdf({preferCSSPageSize:true,printBackground:true})),disableFontFace:true}).promise
 assert.equal(pdf.numPages,2)
 for(let i=0;i<2;i++){
 const sheet=await pdf.getPage(i+1),items=(await sheet.getTextContent()).items
 assert(Math.abs(sheet.view[2]-72*w)<1&&Math.abs(sheet.view[3]-72*h)<1)
 const left=items.find(t=>t.str==='Left'+i),right=items.find(t=>t.str==='Right'+i)
 const ratio=(right.transform[4]-left.transform[4])/preview[0]
 console.log(w,z,i,ratio.toFixed(4))
 assert(Math.abs(ratio-1)<.004)
 assert(Math.abs(left.transform[5]-right.transform[5]-preview[1])<2)
 }
 await pdf.destroy()
 }
 }finally{await browser.close()}
})()
