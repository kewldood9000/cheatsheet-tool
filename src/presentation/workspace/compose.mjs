import {createFormatCommands} from '../../application/document/format-commands.mjs'
import {createPaperCommands} from '../../application/document/paper-commands.mjs'
import {createManualGeometry} from '../../domain/layout/manual-geometry.mjs'
import {createGestureCommands} from '../../application/layout/gesture-commands.mjs'
import {createCandidateLayout} from '../../application/layout/candidate-operations.mjs'
import {createLayoutCommands} from '../../application/layout/layout-commands.mjs'
import {createEditCommands} from '../../application/document/edit-commands.mjs'
import {createExchangeOperations} from '../../application/exchange/exchange-operations.mjs'
import {createImportOperations} from '../../application/exchange/import-operations.mjs'
import {createOverflowOperations} from '../../application/layout/overflow-operations.mjs'
import {createModel} from './model.mjs'
import {createRender} from './render.mjs'
import {createLayout} from './layout.mjs'
import {createApp} from './app.mjs'
import {createSamples} from './samples.mjs'
import {createPreview} from './preview.mjs'
import {createWorkspace as createWorkspacePanels} from './workspace.mjs'
import {createToolbar} from './toolbar.mjs'
import {createStudio} from './studio.mjs'
import {createWriting} from './writing.mjs'
import {createControls} from './controls.mjs'
import {createPaper} from './paper.mjs'
import {createSettings} from './settings.mjs'
import {createInspector} from './inspector.mjs'
import {createInteractions} from './interactions.mjs'
import {createTypography} from './typography.mjs'
import {createRevisions} from './revisions.mjs'
import {createGroups} from './groups.mjs'
import {createSurfaces} from './surfaces.mjs'
import {createDialogs} from './dialogs.mjs'
import {createAutomatic} from './automatic.mjs'
import {createScoped} from './scoped.mjs'
import {createAiExplorer} from './ai-explorer.mjs'
import {createAi} from './ai.mjs'

export function createWorkspace({documentView,session,recoveryFailed,layoutApi,createBrowserRenderer,filesPort,candidateReadiness,monitorPort,preferencesPort,formulaPort,ticketRegistry,projectFiles,presetOperations,clipboardPort,timerPort,resultMemory,diagnosticPort}){
 let model,render,layout,app,samples,preview,workspace,toolbar,studio,writing,controls,paper,settings,inspector,interactions,typography,revisions,groups,surfaces,dialogs,automatic,scoped,aiExplorer,ai
 const modelPort=Object.freeze({
  get $(){return model.$},
  get all(){return model.all},
  get base(){return model.base},
  get box(){return model.box},
  get boxes(){return model.boxes},
  get check(){return model.check},
  get checkProject(){return model.checkProject},
  get copy(){return model.copy},
  get currentBox(){return model.currentBox},
  get currentPage(){return model.currentPage},
  get currentProject(){return model.currentProject},
  get defaultPreset(){return model.defaultPreset},
  get element(){return model.element},
  get esc(){return model.esc},
  get example(){return model.example},
  get excess(){return model.excess},
  get find(){return model.find},
  get fresh(){return model.fresh},
  get grid(){return model.grid},set grid(value){model.grid=value},
  get groupFor(){return model.groupFor},
  get logicalIndex(){return model.logicalIndex},get logicalMode(){return model.logicalMode},get isBranch(){return model.isBranch},get branchTopics(){return model.branchTopics},get pathLabel(){return model.pathLabel},
  get heat(){return model.heat},set heat(value){model.heat=value},
  get imported(){return model.imported},
  get layoutDefaults(){return model.layoutDefaults},
  get layoutOf(){return model.layoutOf},
  get locked(){return model.locked},
  get notice(){return model.notice},
  get objects(){return model.objects},
  get page(){return model.page},
  get pageLabel(){return model.pageLabel},
  get pageSummary(){return model.pageSummary},
  get parent(){return model.parent},
  get parse(){return model.parse},
  get projectQueries(){return model.projectQueries},
  get projectSession(){return model.projectSession},
  get reportPersistence(){return model.reportPersistence},
  get reportFailure(){return model.reportFailure},
  get reportOutcome(){return model.reportOutcome},
  get safe(){return model.safe},
  get schema2(){return model.schema2},
  get selected(){return model.selected},
  get selection(){return model.selection},set selection(value){model.selection=value},
  get selectionScope(){return model.selectionScope},
  get sensitivity(){return model.sensitivity},set sensitivity(value){model.sensitivity=value},
  get snap(){return model.snap},set snap(value){model.snap=value},
  get style(){return model.style},
  get sum(){return model.sum},
  get targetCount(){return model.targetCount},
  get types(){return model.types},
  get uid(){return model.uid},
  get validId(){return model.validId},
  get validateData(){return model.validateData},
  get validateV2(){return model.validateV2},
  get zoom(){return model.zoom},set zoom(value){model.zoom=value}
 })
 const renderPort=Object.freeze({
  get boxMarkup(){return render.boxMarkup},
  get content(){return render.content},
  get draw(){return render.draw},
  get head(){return render.head},
  get math(){return render.math},
  get renderRich(){return render.renderRich},
  get inkSVG(){return render.inkSVG},
  get ready(){return render.ready},
  get clearWarnings(){return render.clearWarnings},
  get highlightWarnings(){return render.highlightWarnings},
  get headingHeight(){return render.headingHeight},get inkBounds(){return render.inkBounds},
  get elementMetrics(){return render.elementMetrics},
  get analyze(){return render.analyze},
  get node(){return render.node},
  get pos(){return render.pos},
  get withRenderedCandidate(){return render.withRenderedCandidate}
 })
 const layoutPort=Object.freeze({
  get adjustment(){return layout.adjustment},
  get analyze(){return layout.analyze},
  get area(){return layout.area},
  get autoOptions(){return layout.autoOptions},
  get autoScope(){return layout.autoScope},
  get automaticColumns(){return layout.automaticColumns},
  get bounds(){return layout.bounds},
  get clamp(){return layout.clamp},
  get fillPages(){return layout.fillPages},
  get fillPercent(){return layout.fillPercent},
  get fit(){return layout.fit},
  get fixAllOverflow(){return layout.fixAllOverflow},
  get fixedGeometry(){return layout.fixedGeometry},
  get folio(){return layout.folio},
  get groupLabel(){return layout.groupLabel},
  get hit(){return layout.hit},
  get layoutContract(){return layout.layoutContract},
  get layoutDocumentSpace(){return layout.layoutDocumentSpace},
  get layoutPageObstacles(){return layout.layoutPageObstacles},
  get layoutPageSpace(){return layout.layoutPageSpace},
  get layoutTypeChannels(){return layout.layoutTypeChannels},
  get measure(){return layout.measure},
  get outside(){return layout.outside},
  get overflowIds(){return layout.overflowIds},
  get pack(){return layout.pack},
  get pinned(){return layout.pinned},
  get place(){return layout.place},
  get printed(){return layout.printed},
  get printedStyle(){return layout.printedStyle},
  get problems(){return layout.problems},
  get reflowAffectedTopic(){return layout.reflowAffectedTopic},
  get room(){return layout.room},
  get searchLayout(){return layout.searchLayout},
  get solvePackElements(){return layout.solvePackElements},
  get smallestType(){return layout.smallestType},
  get validate(){return layout.validate},get examPreflight(){return layout.examPreflight}
 })
 const appPort=Object.freeze({
  get actions(){return app.actions},
  get alerts(){return app.alerts},
  get audit(){return app.audit},
  get btn(){return app.btn},
  get buttons(){return app.buttons},
  get change(){return app.change},
  get choose(){return app.choose},
  get download(){return app.download},
  get drag(){return app.drag},set drag(value){app.drag=value},
  get edit(){return app.edit},
  get field(){return app.field},
  get finish(){return app.finish},
  get runEdit(){return app.runEdit},
  get fold(){return app.fold},
  get inspect(){return app.inspect},
  get editMatrix(){return app.editMatrix},
  get editFrame(){return app.editFrame},
  get ready(){return app.ready},
  get refresh(){return app.refresh},
  get scale(){return app.scale},
  get styleFields(){return app.styleFields},
  get styleOpts(){return app.styleOpts},
  get val(){return app.val}
 })
 const samplesPort=Object.freeze({
  get samples(){return samples.samples}
 })
 const previewPort=Object.freeze({
  get openPaperPreview(){return preview.openPaperPreview},
  get refreshPreview(){return preview.refreshPreview}
 })
 const workspacePort=Object.freeze({
  get chromeIcon(){return workspace.chromeIcon},
  get mountWorkspace(){return workspace.mountWorkspace},
  get scheduleWorkspace(){return workspace.scheduleWorkspace},
  get setupPanels(){return workspace.setupPanels},
  get updateScope(){return workspace.updateScope},
  get workspaceFooter(){return workspace.workspaceFooter},
  get workspaceMenu(){return workspace.workspaceMenu},
  get workspaceSummary(){return workspace.workspaceSummary}
 })
 const toolbarPort=Object.freeze({
  get buildToolbar(){return toolbar.buildToolbar},
  get renderFormatPanel(){return toolbar.renderFormatPanel},
  get selectionContext(){return toolbar.selectionContext},
  get syncToolbar(){return toolbar.syncToolbar},
  get toolIcon(){return toolbar.toolIcon}
 })
 const studioPort=Object.freeze({
  get reportOpen(){return studio.reportOpen},
  get cancelLayoutProposal(){return studio.cancelLayoutProposal},
  get duplicates(){return studio.duplicates},
  get clearFileAssociation(){return studio.clearFileAssociation},
  get openSelected(){return studio.openSelected},
  get importOptions(){return studio.importOptions},
  get importSettings(){return studio.importSettings},
  get layoutMetrics(){return studio.layoutMetrics},
  get miniatures(){return studio.miniatures},
  get navigate(){return studio.navigate},
  get proposal(){return studio.proposal},
  get cancelLayoutProposal(){return studio.cancelLayoutProposal},
  get propose(){return studio.propose},
  get reveal(){return studio.reveal},
  get sectionKey(){return studio.sectionKey},
  get sections(){return studio.sections},
  get startStudio(){return studio.startStudio},
  get transfer(){return studio.transfer},
  get utilization(){return studio.utilization}
 })
 const writingPort=Object.freeze({
  get doublePress(){return writing.doublePress},
  get frameControls(){return writing.frameControls},
  get openInline(){return writing.openInline},
  get writingTools(){return writing.writingTools}
 })
 const controlsPort=Object.freeze({
  get control(){return controls.control},
  get equationTools(){return controls.equationTools},
  get matrixEditor(){return controls.matrixEditor}
 })
 const paperPort=Object.freeze({
  get defaults(){return paper.defaults},
  get startPaper(){return paper.startPaper},
  get suggestions(){return paper.suggestions}
 })
 const settingsPort=Object.freeze({
  get bindColumns(){return settings.bindColumns},
  get columnFields(){return settings.columnFields},
  get presetField(){return settings.presetField},
  get presetList(){return settings.presetList},
  get readColumns(){return settings.readColumns},
  get setupHints(){return settings.setupHints}
 })
 const inspectorPort=Object.freeze({
  get bindInspector(){return inspector.bindInspector},
  get expandImage(){return inspector.expandImage},
  get fieldNames(){return inspector.fieldNames},
  get imageHandles(){return inspector.imageHandles},
  get isImage(){return inspector.isImage},
  get localLayout(){return inspector.localLayout},
  get localStyles(){return inspector.localStyles},
  get naturalSize(){return inspector.naturalSize}
 })
 const interactionsPort=Object.freeze({
  get cancelMove(){return interactions.cancelMove},
  get columnDrag(){return interactions.columnDrag},
  get moveTopic(){return interactions.moveTopic},
  get previewPush(){return interactions.previewPush},
  get resizeWithPush(){return interactions.resizeWithPush},
  get startTopicMove(){return interactions.startTopicMove}
 })
 const typographyPort=Object.freeze({
  get smallestType(){return typography.smallestType},
  get tenth(){return typography.tenth},
  get typeSummary(){return typography.typeSummary}
 })
 const revisionsPort=Object.freeze({
  get checkRevision(){return revisions.checkRevision},
  get dataFields(){return revisions.dataFields},
  get documentKey(){return revisions.documentKey},
  get reviewRevision(){return revisions.reviewRevision},
  get revisionKey(){return revisions.revisionKey}
 })
 const groupsPort=Object.freeze({
  get engineeringExample(){return groups.engineeringExample},
  get groupExport(){return groups.groupExport},
  get groupPrompt(){return groups.groupPrompt},
  get groupTools(){return groups.groupTools},
  get groupTree(){return groups.groupTree},
  get branchTree(){return groups.branchTree},get branchInspector(){return groups.branchInspector},get academicTools(){return groups.academicTools},
 })
 const surfacesPort=Object.freeze({
  get dialogFrame(){return surfaces.dialogFrame},
  get fitDialogPages(){return surfaces.fitDialogPages},
  get focusSurface(){return surfaces.focusSurface},
  get styleControls(){return surfaces.styleControls}
 })
 const dialogsPort=Object.freeze({
  get ai(){return dialogs.ai},
  get modal(){return dialogs.modal},
  get preset(){return dialogs.preset},
  get presets(){return dialogs.presets},
  get projectMode(){return dialogs.projectMode},
  get rawSource(){return dialogs.rawSource},set rawSource(value){dialogs.rawSource=value},
  get show(){return dialogs.show},
  get sources(){return dialogs.sources},
  get values(){return dialogs.values}
 })
 const scopedPort=Object.freeze({
  get aiSession(){return scoped.aiSession},
  get permittedAI(){return scoped.permittedAI},
  get rememberAI(){return scoped.rememberAI},
  get reviewScoped(){return scoped.reviewScoped},
  get scopedFields(){return scoped.scopedFields}
 })
 const aiExplorerPort=Object.freeze({
  get aiExplorerMount(){return aiExplorer.aiExplorerMount},
  get aiExplorerRender(){return aiExplorer.aiExplorerRender},
  get aiExplorerReset(){return aiExplorer.aiExplorerReset},
  get aiExplorerReveal(){return aiExplorer.aiExplorerReveal},
  get aiExplorerSummary(){return aiExplorer.aiExplorerSummary},
  get aiRoot(){return aiExplorer.aiRoot},
  get aiTree(){return aiExplorer.aiTree},
  get cancelAIExplorerClick(){return aiExplorer.cancelAIExplorerClick}
 })
 const aiPort=Object.freeze({
  get aiDialog(){return ai.aiDialog},
  get aiInvalid(){return ai.aiInvalid},
  get aiSelector(){return ai.aiSelector},
  get currentAI(){return ai.currentAI},
  get syncAI(){return ai.syncAI}
 })
 model=createModel({documentView,session,recoveryFailed,diagnosticPort})
 render=createRender({inspectorPort,modelPort,formulaPort,createBrowserRenderer})
 layout=createLayout({appPort,modelPort,renderPort,layoutApi,repairAll:()=>overflowOperations.repairAll()})
 // Narrow, explicit browser-facing ports for native candidate use cases.
 const overflowOperations=createOverflowOperations({session,ready:()=>app.ready(),readWarnings:layout.validate,inspectCandidate:project=>render.withRenderedCandidate(project,()=>layout.validate(project)),contractFor:layout.layoutContract,measurements:layout.createLayoutMeasurements,repairTopic:layout.repairTopic})
 const candidateLayout=createCandidateLayout({measurements:layout.createLayoutMeasurements,reflow:layout.reflowAffectedTopic,search:layout.searchLayout,solveElements:layout.solvePackElements,contractFor:layout.layoutContract,readRenderedWarnings:layout.validate,inspectCandidate:project=>render.withRenderedCandidate(project,()=>layout.validate(project))})
 const layoutCommands=createLayoutCommands({session,resultMemory,candidateLayout,contractFor:layout.layoutContract,search:layout.searchLayout,readWarnings:layout.validate,renderCandidate:render.withRenderedCandidate,pack:layout.pack})
 const manual=createManualGeometry({room:layout.room,measure:layout.measure,fit:layout.fit,fixedGeometry:layout.fixedGeometry,outside:layout.outside,hit:layout.hit,layoutPageObstacles:layout.layoutPageObstacles,area:layout.area,clamp:layout.clamp})
 const gestures=createGestureCommands({session,geometry:{clamp:layout.clamp,hit:layout.hit},manual})
 const editCommands=createEditCommands({session,uid:model.uid,geometry:{area:layout.area,measure:layout.measure,place:layout.place,clamp:layout.clamp,fitTopic:(topic,project)=>layout.fit(topic,undefined,false,undefined,undefined,project),constrainTopic:manual.constrainTopic,transformBranch:manual.transformBranch,remeasure:manual.remeasure},decodeImage:file=>new Promise((resolve,reject)=>filesPort.readImage(file,resolve,reject))})
 const formatCommands=createFormatCommands({session,geometry:{measure:layout.measure,room:layout.room,fitTopic:(topic,project)=>layout.fit(topic,undefined,false,undefined,undefined,project),packPage:(page,project)=>layout.pack(page.boxes,[page],true,false,true,project)},manual,resize:editCommands.resize})
 const exchangeOperations=createExchangeOperations({geometry:{uid:model.uid,room:layout.room,measure:layout.measure,pageObstacles:layout.layoutPageObstacles,clamp:layout.clamp},layout:candidateLayout,session,ticketRegistry})
 const importOperations=createImportOperations({session,uid:model.uid,placement:{...layout.importPlacement,pack:layout.pack,room:layout.room,measure:layout.measure,fit:layout.fit},ready:project=>app.readyCandidate(project),measurements:layout.createLayoutMeasurements,readWarnings:layout.validate,inspectCandidate:project=>render.withRenderedCandidate(project,()=>layout.validate(project)),clearFileAssociation:projectFiles.clearAssociation})
 app=createApp({aiPort,controlsPort,groupsPort,inspectorPort,interactionsPort,layoutPort,modelPort,paperPort,previewPort,renderPort,studioPort,toolbarPort,workspacePort,writingPort,filesPort,candidateReadiness,editCommands,gestures})
 samples=createSamples({modelPort})
 preview=createPreview({dialogsPort,modelPort,monitorPort,preferencesPort})
 workspace=createWorkspacePanels({appPort,dialogsPort,layoutPort,modelPort,toolbarPort,preferencesPort})
 toolbar=createToolbar({appPort,inspectorPort,layoutPort,modelPort,renderPort,revisionsPort,settingsPort,typographyPort,workspacePort,writingPort,formatCommands})
 studio=createStudio({appPort,dialogsPort,groupsPort,layoutPort,modelPort,paperPort,renderPort,settingsPort,surfacesPort,typographyPort,workspacePort,projectFiles,preferencesPort})
 writing=createWriting({appPort,controlsPort,dialogsPort,modelPort,renderPort,editCommands})
 controls=createControls({appPort,modelPort,renderPort,editCommands})
 paper=createPaper({appPort,dialogsPort,layoutPort,modelPort,renderPort,writingPort,paperCommands:createPaperCommands({session,uid:model.uid}),filesPort})
 settings=createSettings({appPort,dialogsPort,layoutPort,modelPort,paperPort,studioPort,presetOperations,layoutCommands,editCommands})
 inspector=createInspector({appPort,dialogsPort,layoutPort,modelPort,renderPort,settingsPort,surfacesPort,formatCommands})
 interactions=createInteractions({appPort,layoutPort,modelPort,renderPort,gestures})
 typography=createTypography({appPort,controlsPort,dialogsPort,layoutPort,modelPort,renderPort,formatCommands})
 revisions=createRevisions({appPort,dialogsPort,groupsPort,layoutPort,modelPort,renderPort,studioPort,typographyPort,exchangeOperations,projectFiles})
 groups=createGroups({appPort,dialogsPort,layoutPort,modelPort,studioPort,editCommands})
 surfaces=createSurfaces({appPort,dialogsPort,modelPort,workspacePort})
 dialogs=createDialogs({aiPort,appPort,modelPort,renderPort,revisionsPort,samplesPort,scopedPort,settingsPort,studioPort,surfacesPort,toolbarPort,presetOperations,importOperations,readText:filesPort.readText,formatCommands,projectFiles})
 automatic=createAutomatic({appPort,dialogsPort,modelPort,renderPort,studioPort,timerPort,candidateLayout,layoutCommands})
 scoped=createScoped({appPort,dialogsPort,layoutPort,modelPort,renderPort,studioPort,ticketRegistry,exchangeOperations})
 aiExplorer=createAiExplorer({aiPort,appPort,dialogsPort,modelPort,revisionsPort,workspacePort})
 ai=createAi({aiExplorerPort,appPort,dialogsPort,groupsPort,layoutPort,modelPort,revisionsPort,scopedPort,surfacesPort,toolbarPort,clipboardPort})
 return Object.freeze({model,render,layout,app,samples,preview,workspace,toolbar,studio,writing,controls,paper,settings,inspector,interactions,typography,revisions,groups,surfaces,dialogs,automatic,scoped,aiExplorer,ai,start:dialogs.startWorkspace})
}
