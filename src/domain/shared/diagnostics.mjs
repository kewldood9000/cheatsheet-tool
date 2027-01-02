// Stable, safe internal vocabulary. The UI's historical Error.message may
// contain user-entered text; diagnostics never derive a code from that text.
const vocabulary=Object.freeze({
 INVALID_INPUT:['validation','error','The supplied value is invalid.'],
 INVALID_SCHEMA:['validation','error','The document or exchange format is invalid.'],
 INVALID_ID:['validation','error','An identifier is missing, invalid or duplicated.'],
 INVALID_SELECTION:['validation','error','Select a compatible target.'],
 MISSING_TARGET:['validation','error','A requested target is missing or incompatible.'],
 INVALID_OPERATION:['validation','error','The requested operation is unsupported.'],
 LOCKED_TARGET:['constraint','error','The target is locked or protected.'],
 PROTECTED_CONTENT:['constraint','error','The operation would modify protected content.'],
 INVALID_GEOMETRY:['validation','error','The requested geometry is invalid.'],
 LAYOUT_CONSTRAINT:['constraint','error','No safe layout satisfies the requested constraints.'],
 TYPE_MINIMUM:['constraint','error','The requested type size crosses the allowed minimum.'],
 FILL_CHANNEL_REQUIRED:['validation','error','Choose text or formulas to expand.'],
 FILL_LIMITS:['validation','error','Use 0.1-12 pt and 1-100% utilization.'],
 COMPRESSION_LIMITS:['validation','error','Use 0-24 px gaps and at least the document minimum.'],
 PAGE_ALLOCATION:['validation','error','Choose a whole page count within the existing document.'],
 PAGE_SETUP_LIMITS:['validation','error','Check margins and choose 1-100 pages.'],
 UNSAFE_LAYOUT:['constraint','error','The proposed layout violates its contract.'],
 WRONG_DOCUMENT:['authorization','error','The response belongs to a different document.'],
 UNAUTHORIZED_SCOPE:['authorization','error','The response exceeds its authorized scope.'],
 UNKNOWN_REQUEST:['authorization','error','The request is unknown or expired.'],
 STALE_REQUEST:['conflict','error','The source changed or the request was canceled.'],
 REVIEW_REQUIRED:['conflict','error','A current reviewed proposal is required.'],
 EDIT_IN_PROGRESS:['conflict','error','Another edit is already in progress.'],
 NO_CHANGES:['outcome','info','The operation makes no changes.'],
 CANCELLED:['outcome','info','The operation was canceled.'],
 ADAPTER_FAILURE:['adapter','error','A platform operation failed.'],
 STORAGE_FAILURE:['adapter','error','Local storage could not complete the operation.'],
 FILE_FAILURE:['adapter','error','The file operation could not be completed.'],
 IMAGE_FAILURE:['adapter','error','The image could not be decoded.'],
 READINESS_FAILURE:['adapter','error','The renderer was not ready.'],
 UNEXPECTED_FAILURE:['unexpected','error','An unexpected operation failure occurred.'],
 OUTSIDE_TOPIC:['geometry','warning','Outside topic'],
 OUTSIDE_MARGINS:['geometry','warning','Outside margins'],
 OVERLAP:['geometry','warning','Overlap'],
 OUTSIDE_COLUMN_GRID:['geometry','warning','Outside column grid'],
 EMPTY_TOPIC:['content','warning','Empty topic'],
 UNRESOLVED_HELPER:['content','warning','A helper reference no longer resolves.'],
 ACADEMIC_ASSOCIATION_REMOVED:['content','warning','An academic association was removed.'],
 SMALL_HEADING:['typography','warning','Small heading'],
 CONTENT_OVERFLOW:['geometry','warning','Content overflow'],
 FORMULA_OVERFLOW:['geometry','warning','Formula overflow - widen the box or reduce formula size'],
 INVALID_RENDERED_CONTENT:['content','warning','Check math, graph or image'],
 BELOW_MINIMUM_FONT:['typography','warning','Below minimum font'],
 NUMBER_OUTSIDE_PAGE:['geometry','warning','Number outside page'],
 PAGE_NUMBER_COLLISION:['geometry','warning','Page number collision'],
 DRAWING_COLLISION:['geometry','warning','Drawing collision'],
 DRAWING_OUTSIDE_MARGINS:['geometry','warning','Drawing outside margins']
})

// Operation and constraint are developer-defined identifiers; target IDs are
// optional native record identifiers, not document titles or arbitrary data.
export function diagnostic(code,operation,{targetIds=[],constraint}={}){
 const descriptor=vocabulary[code]
 if(!Object.hasOwn(vocabulary,code))throw new Error('Unknown diagnostic code')
 const [category,severity,message]=descriptor
 return Object.freeze({code,category,severity,operation,targetIds:Object.freeze([...targetIds].filter(id=>typeof id==='string'&&/^[a-zA-Z][\w-]{0,99}$/.test(id))),...(constraint?{constraint}:{}),message})
}

const DiagnosticError=class extends Error{
 constructor(code,operation,message,details){
  super(message)
  this.name='DiagnosticError'
  this.diagnostic=diagnostic(code,operation,details)
 }
}
export function failure(code,operation,message,details){return new DiagnosticError(code,operation,message,details)}
export function guard(operation){
 return (condition,code,message,details)=>{if(!condition)throw failure(code,operation,message,details)}
}
// Preserve the original rule diagnostic across application boundaries; raw
// adapter exceptions and programmer errors get a safe, contextual fallback.
export function describeFailure(error,operation,code='UNEXPECTED_FAILURE'){
 return error instanceof DiagnosticError?error.diagnostic:diagnostic(code,operation)
}
// Developer logs deliberately omit IDs, user-facing messages, causes, files
// and project contents, even when a raw adapter error contains private data.
export function diagnosticLogRecord(record){
 return Object.freeze({code:record.code,category:record.category,severity:record.severity,operation:record.operation,...(record.constraint?{constraint:record.constraint}:{})})
}
