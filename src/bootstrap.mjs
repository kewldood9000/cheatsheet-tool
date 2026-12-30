import {createBrowserMeasurements,createLayoutMeasurements,layoutMeasurementKey,layoutRenderedRects} from './infrastructure/measurement/browser.mjs'
import {openDocumentSession} from './application/session/open-session.mjs'
import {createBrowserProjectStorage,browserDocumentId} from './infrastructure/storage/browser-project.mjs'
import {createDocumentView} from './presentation/document/document-view.mjs'
import {createBrowserWorkspacePorts} from './infrastructure/browser/workspace-ports.mjs'
import {createLayoutOperations} from './application/layout/workspace-operations.mjs'
import {createLayoutResultMemory} from './application/layout/result-memory.mjs'
import {createWorkspace} from './presentation/workspace/compose.mjs'

const projectStorage=createBrowserProjectStorage()
const {session,recoveryFailed}=openDocumentSession({uid:browserDocumentId,storage:projectStorage})
const documentView=createDocumentView({session,uid:browserDocumentId,readDefaultPreset:projectStorage.readDefaultPreset})
const layoutApi=createLayoutOperations({createBrowserMeasurements,createLayoutMeasurements,layoutMeasurementKey,layoutRenderedRects})
const workspace=createWorkspace({session,recoveryFailed,documentView,layoutApi,...createBrowserWorkspacePorts(),resultMemory:createLayoutResultMemory(),candidateReadiness:(_project,rendered)=>rendered})
workspace.start()
