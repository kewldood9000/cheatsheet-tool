import {layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree} from '../../domain/geometry/rectangles.mjs'
import {layoutIndex,layoutPermissions,layoutKey,layoutWithout,place,groupLabel,fixedGeometry,pinned,anchored,automaticColumns,fillDefaults,autoOptions,autoScope,tableChoices,problems} from '../../domain/layout/policy.mjs'
import {layoutDrawingObstacles,layoutPageObstacles,folio} from '../../domain/layout/space.mjs'
import {layoutContract} from '../../domain/layout/contract.mjs'
import {layoutRoom} from '../../domain/layout/context.mjs'
import {packMedia,packShapeJob} from '../../domain/layout/pack.mjs'
import {fillPages,fillPercent} from '../../domain/layout/fill.mjs'
import {bounds} from '../../domain/layout/frame-sizing.mjs'
import {overflowIds,repairScaleFloor} from '../../domain/layout/repair.mjs'
import {createLayoutEngine} from '../../domain/layout/engine.mjs'
import {layoutPrintedPoints,layoutTypeChannels,printed,printedStyle,adjustment} from '../../domain/typography/points.mjs'
import {createImportPlacement} from '../../domain/layout/import-placement.mjs'
import {collectLayoutDiagnostics,warningTuples} from '../../domain/layout/warnings.mjs'
import {smallestType} from '../../domain/typography/points.mjs'
import {examPreflight} from '../../domain/layout/exam-preflight.mjs'

export function createLayoutOperations({createBrowserMeasurements,createLayoutMeasurements,layoutMeasurementKey,layoutRenderedRects}){
 return Object.freeze({layoutHit,layoutOutside,layoutFits,layoutClip,layoutUnionArea,layoutLargestFree,layoutIndex,layoutPermissions,layoutKey,layoutWithout,place,groupLabel,fixedGeometry,pinned,anchored,automaticColumns,fillDefaults,autoOptions,autoScope,tableChoices,problems,layoutDrawingObstacles,layoutPageObstacles,folio,layoutContract,layoutRoom,packMedia,packShapeJob,fillPages,fillPercent,createLayoutEngine,bounds,overflowIds,repairScaleFloor,layoutPrintedPoints,layoutTypeChannels,printed,printedStyle,adjustment,createBrowserMeasurements,createLayoutMeasurements,layoutMeasurementKey,layoutRenderedRects,createImportPlacement,collectLayoutDiagnostics,warningTuples,smallestType,examPreflight})
}
