// The browser supplies numeric SVG text bounds; the domain decides whether
// they fit. The viewBox uses the same units as the sampled label rectangles.
export function graphLabelMetrics(content){
 const svg=content.querySelector('svg.plot');if(!svg)return null
 const {x,y,width:w,height:h}=svg.viewBox.baseVal
 return {area:{x,y,w,h},labels:[...svg.querySelectorAll('text')].filter(t=>t.textContent.trim()).map(t=>{const {x,y,width:w,height:h}=t.getBBox();return {x,y,w,h}})}
}
