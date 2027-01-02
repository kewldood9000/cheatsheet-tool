// The presentation supplies current view state and interactive handles.
export function createRender({inspectorPort,modelPort,formulaPort,createBrowserRenderer}){
 const renderer=createBrowserRenderer({root:modelPort.$('#pages'),paperNode:modelPort.$('#paper'),formulaPort,esc:modelPort.esc})
 const handle=(o,project)=>modelPort.selection.includes(o.id)&&!modelPort.locked(o,project)&&!o.sizeLock?inspectorPort.isImage(o)?inspectorPort.imageHandles():'<span class=handle></span>':''
 const view=()=>({zoom:modelPort.zoom,grid:modelPort.grid,selection:modelPort.isBranch(modelPort.selected())?modelPort.branchTopics(modelPort.selected().id).map(b=>b.id):modelPort.selection,pageLabel:modelPort.pageLabel,handle})
 return Object.freeze({...renderer,
  content:(e,s,project=modelPort.currentProject())=>renderer.content(e,s,project),
  head:(b,s,project=modelPort.currentProject())=>renderer.head(b,s,project),
  boxMarkup:(b,project=modelPort.currentProject())=>renderer.boxMarkup(b,project,handle),
  draw:(project=modelPort.currentProject())=>renderer.draw(project,view()),
  withRenderedCandidate:(project,operation)=>renderer.withRenderedCandidate(project,view(),operation)
 })
}
