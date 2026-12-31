import {createBrowserMeasurements,createLayoutMeasurements,layoutMeasurementKey,layoutRenderedRects} from './infrastructure/measurement/browser.mjs'
import {createBrowserRenderer} from './infrastructure/rendering/browser.mjs'
import {openDocumentSession} from './application/session/open-session.mjs'
import {createBrowserProjectStorage,browserDocumentId} from './infrastructure/storage/browser-project.mjs'
import {createDocumentView} from './presentation/document/document-view.mjs'
import {createBrowserWorkspacePorts} from './infrastructure/browser/workspace-ports.mjs'
import {createLayoutOperations} from './application/layout/workspace-operations.mjs'
import {createLayoutResultMemory} from './application/layout/result-memory.mjs'
import {createWorkspace} from './presentation/workspace/compose.mjs'
import {createScopedTicketRegistry} from './application/session/scoped-tickets.mjs'
import {createProjectFiles} from './application/session/project-files.mjs'
import {createPresetOperations} from './application/session/preset-operations.mjs'

const projectStorage=createBrowserProjectStorage()
const {session,recoveryFailed}=openDocumentSession({uid:browserDocumentId,storage:projectStorage})
const documentView=createDocumentView({session,uid:browserDocumentId,readDefaultPreset:projectStorage.readDefaultPreset})
const layoutApi=createLayoutOperations({createBrowserMeasurements,createLayoutMeasurements,layoutMeasurementKey,layoutRenderedRects})
const browserPorts=createBrowserWorkspacePorts()
const projectFiles=createProjectFiles({session,files:browserPorts.projectFilePort})
const presetOperations=createPresetOperations({storage:browserPorts.preferencesPort,writeDefaultPreset:projectStorage.writeDefaultPreset})
const ticketRegistry=createScopedTicketRegistry({snapshot:session.snapshot,generation:()=>session.history().generation,tabStorage:browserPorts.tabPort,randomBytes:browserPorts.randomPort.bytes})
const workspace=createWorkspace({session,recoveryFailed,documentView,layoutApi,createBrowserRenderer,...browserPorts,ticketRegistry,projectFiles,presetOperations,resultMemory:createLayoutResultMemory(),candidateReadiness:(_project,rendered)=>rendered})
workspace.start()
