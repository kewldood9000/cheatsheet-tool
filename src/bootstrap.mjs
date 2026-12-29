import {layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree} from './domain/geometry/rectangles.mjs'
import {layoutIndex,layoutPermissions,layoutKey,layoutWithout,place,groupLabel,fixedGeometry,pinned,anchored,automaticColumns,fillDefaults,autoOptions,autoScope,tableChoices,problems} from './domain/layout/policy.mjs'
import {layoutDrawingObstacles,layoutPageObstacles,folio} from './domain/layout/space.mjs'
import {layoutContract} from './domain/layout/contract.mjs'
import {layoutRoom} from './domain/layout/context.mjs'
import {packMedia,packShapeJob} from './domain/layout/pack.mjs'
import {fillPages,fillPercent} from './domain/layout/fill.mjs'
import {bounds} from './domain/layout/frame-sizing.mjs'
import {overflowIds,repairScaleFloor} from './domain/layout/repair.mjs'
import {createLayoutEngine} from './domain/layout/engine.mjs'
import {layoutPrintedPoints,layoutTypeChannels,printed,printedStyle,adjustment} from './domain/typography/points.mjs'
import {createBrowserMeasurements,createLayoutMeasurements,layoutMeasurementKey,layoutRenderedRects} from './infrastructure/measurement/browser.mjs'
import {createDocumentStore} from './application/session/document-store.mjs'
import {checkLayout,normalizeProjectDraft} from './domain/document/validation.mjs'
import {boxes,objects,find,parent,style,locked,safe,targetCount,excess,groupFor,layoutDefaults,layoutOf,siblings,resolveSelection} from './domain/document/queries.mjs'
import {baseStyle,page,fresh,box,element} from './domain/document/defaults.mjs'
import {contentTypes,importSchema,validateData,imported} from './domain/document/content.mjs'
import {identifierPattern,isValidId} from './domain/document/identity.mjs'

// Registered temporary document-policy bridge, removed with classic state in Phase 4.
document.dispatchEvent(new CustomEvent('cheatsheet:document-ready',{detail:Object.freeze({createDocumentStore,identifierPattern,isValidId,contentTypes,importSchema,validateData,imported,baseStyle,page,fresh,box,element,boxes,objects,find,parent,style,locked,safe,targetCount,excess,groupFor,layoutDefaults,layoutOf,siblings,resolveSelection,checkLayout,normalizeProjectDraft})}))

// The bounded layout adapter serves the still-classic UI; native search has no legacy dependencies.
document.dispatchEvent(new CustomEvent('cheatsheet:layout-ready',{detail:Object.freeze({layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree,layoutIndex,layoutPermissions,layoutKey,layoutWithout,place,groupLabel,fixedGeometry,pinned,anchored,automaticColumns,fillDefaults,autoOptions,autoScope,tableChoices,problems,layoutDrawingObstacles,layoutPageObstacles,folio,layoutContract,layoutRoom,packMedia,packShapeJob,fillPages,fillPercent,createLayoutEngine,bounds,overflowIds,repairScaleFloor,layoutPrintedPoints,layoutTypeChannels,printed,printedStyle,adjustment,createBrowserMeasurements,createLayoutMeasurements,layoutMeasurementKey,layoutRenderedRects})}))
