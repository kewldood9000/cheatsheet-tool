import {guard} from '../shared/diagnostics.mjs'
const check=guard('revision.verify')

// The fingerprint is part of the existing editable/scoped exchange protocol.
// Sort object keys, retain array order and ignore redundant nested element IDs.
export function stableJson(value){
 return JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
}
export function documentKey(project){return project.documentId||project.pages[0].id}
export function revisionKey(project){
 const normalized=structuredClone(project)
 for(const page of normalized.pages)for(const box of page.boxes)for(const e of box.elements)delete e.data.id
 const s=stableJson(normalized)
 let a=2166136261,b=5381
 for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b,33)^s.charCodeAt(i)}
 return 'r'+(a>>>0).toString(16)+'-'+(b>>>0).toString(16)
}
export function checkRevision(project,file){
 check(file.schemaVersion==='1.0','INVALID_SCHEMA','Unsupported revision schema')
 check(file.documentId===documentKey(project),'WRONG_DOCUMENT','Different document. Open the original project before applying revisions.',{constraint:'document-identity'})
 check(file.baseRevision===revisionKey(project),'STALE_REQUEST','This revision is out of date. Export the current document and regenerate the changes.',{constraint:'base-revision'})
}
