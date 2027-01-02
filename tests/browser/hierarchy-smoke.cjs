const {loadApp}=require('./static-app.cjs')
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
let pw;try{pw=require('playwright')}catch{pw=require(path.resolve(process.execPath,'../../../node/node_modules/playwright'))}
;(async()=>{
 const browser=await pw.chromium.launch({channel:'chrome'}),p=await browser.newPage({viewport:{width:1440,height:1000}})
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 const out=process.env.OUTDIR||require('node:os').tmpdir()
 try{
  await loadApp(p)
  const results=await p.evaluate(async()=>{
   const {hierarchyIndex,academicLocations}=await import('./src/domain/document/hierarchy.mjs')
   const {exportSheet,restoreSheet}=await import('./src/domain/document/editable-codec.mjs')
   const {revisionKey}=await import('./src/domain/document/revision.mjs')
   const ok=(condition,message)=>{if(!condition)throw Error(message)}
   const path=id=>hierarchyIndex(doc).path(id).map(r=>r.object.id)
   const outline={schemaVersion:'2.1',document:{title:'Synthetic nested study sheet',requestedPages:2},groups:[
    {id:'main',title:'Convolution',order:1,boxes:[]},
    {id:'family',title:'Discrete time',parentId:'main',order:2,boxes:[]},
    {id:'kind',title:'Circular',parentId:'family',order:1,boxes:[]},
    {id:'variant',title:'DFT variation',parentId:'kind',order:1,presentation:{headingVisible:false,compact:true},boxes:[]},
    {id:'planned',title:'Another planned branch',parentId:'kind',order:2,boxes:[]},
    {id:'helper',title:'Supporting math',order:2,boxes:[]}
   ]}
   await applyImport(parse(JSON.stringify(outline)),'New document');choose();await ready()
   ok(doc.groups.length===6&&boxes().length===0,'Planned branches created physical frames')
   const empty=JSON.stringify(doc),patch=copy(outline)
   patch.groups[0].boxes.push({id:'intro',title:'Direct definition',logicalOrder:1,page:1,elements:[{id:'introText',type:'text',text:'Model conditions and definitions.'}]})
   patch.groups[3].boxes.push({id:'method',title:'Variation · worked route',page:1,logicalOrder:1,methodIds:['M-01','M-02'],elements:[
    {id:'steps',type:'procedure',steps:['Identify relation','Apply transformation','Verify output'],methodIds:['M-01'],helperRefs:[{targetId:'math',label:'Supporting math'}]},
    {id:'formula',type:'formula',latex:'X[k]=a+b',methodIds:['M-02']}
   ]},{id:'example',title:'Worked example',page:2,logicalOrder:2,methodIds:['M-02'],elements:[{id:'exampleText',type:'example',problem:'Find output',given:'a=1, b=2',formulas:'a+b',calculations:'1+2',answer:'3',helperRefs:[{targetId:'math'}]}]})
   patch.groups[5].boxes.push({id:'math',title:'Supporting math',page:2,logicalOrder:1,elements:[{id:'mathText',type:'text',text:'Use the supplied relationship.'}]})
   await applyImport(patch,'Update by ID');choose();await ready()
   ok(boxes().length===4&&!validate().length,'Population failed or produced layout issues')
   ok(path('steps').join('/')==='main/family/kind/variant/method/steps','Wrong logical path')
   const semantics=()=>JSON.stringify({groups:doc.groups,records:[...hierarchyIndex(doc).records.values()].filter(r=>r.kind!=='group').map(r=>({id:r.object.id,kind:r.kind,parentId:r.parentId,logicalOrder:r.object.logicalOrder,methods:r.object.methodIds,helpers:r.object.helperRefs,data:r.object.data,title:r.object.title})).sort((a,b)=>a.id.localeCompare(b.id))})
   const before=semantics(),populated=JSON.stringify(doc)
   const round=restoreSheet(exportSheet(doc,{embed:true}))
   ok(revisionKey(round)===revisionKey(doc),'Editable round trip changed logical identity')
   ok(groupExport().schemaVersion==='2.1','Lossy grouped export')
   const locations=academicLocations(doc)
   ok(locations.get('M-01').length===2&&locations.get('M-02').length===3,'Missing academic mappings')
   const operations=[]
   for(const [mode,target] of [['pack',undefined],['cram',1],['fill',1]]){
    choose();const source=JSON.stringify(doc)
    await previewAutomatic(mode,target)
    if(proposal){ok(JSON.stringify(doc)===source,'Preview changed source');actions['Apply layout']();await ready();operations.push({mode,changed:true})}
    else{operations.push({mode,changed:false,note:$('#working')?.textContent});modal.close()}
    ok(semantics()===before,'Layout changed logical or academic information: '+mode)
    ok(!validate().length,'Layout produced warnings: '+mode)
   }
   ok(doc.pages.length===1,'Cram did not reach target allocation')
   ok(groupExport().groups.find(g=>g.id==='planned').boxes.length===0,'Planned branch was lost')
   return {operations,populatedPages:JSON.parse(populated).pages.length,finalPages:doc.pages.length,methodLocations:locations.get('M-02').length,plannedGroups:JSON.parse(empty).groups.length,issues:validate()}
  })
  await p.locator('#pages .page').first().screenshot({path:path.join(out,'hierarchy-p2-paper.png'),animations:'disabled'})
  assert.deepEqual(errors,[]);console.log(JSON.stringify(results,null,2))
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
