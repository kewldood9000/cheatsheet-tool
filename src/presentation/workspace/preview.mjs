// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createPreview({dialogsPort,modelPort,monitorPort,preferencesPort}){
let refreshPreview
function openPaperPreview(){
 const d=dialogsPort.modal,controller=new AbortController()
 const signal=controller.signal
 d.className='proof clean'
 d.removeAttribute('aria-labelledby')
 delete d.dataset.surface
 d.setAttribute('aria-label','Actual size preview')
 d.addEventListener('close',()=>{
  controller.abort()
  refreshPreview=null
  d.classList.remove('proof','clean','gray')
  d.removeAttribute('aria-label')
  d.replaceChildren()
 },{once:true})
 d.innerHTML='<header><strong>Actual size</strong><label>Monitor diagonal (in)<input id="diagonal" type="number" min="1" step="any" placeholder="e.g. 27"></label><div class="monitorSize" role="group" aria-label="Resolution in pixels">Resolution (px)<span class="resolution"><input aria-label="Horizontal resolution" id="rx" type="number" min="1"> × <input aria-label="Vertical resolution" id="ry" type="number" min="1"></span></div><label>Correction (%)<input type="number" id="adjust" step=".1" min="1"></label><button id="detect">Detect resolution</button><label><input type="checkbox" id="gray">Grayscale</label><button id="close">Close</button><div class="calibration"><span id="ruler"></span><span id="info"></span></div></header><article><div id="proofPages"></div></article>'
 const get=id=>d.querySelector('#'+id)
 let stored={}
 try{stored=JSON.parse(preferencesPort.getItem('paper-monitor')||'{}')}catch{}
 const ratio=()=>monitorPort.ratio()
 function detected(){return {rx:Math.round(monitorPort.width()*ratio()),ry:Math.round(monitorPort.height()*ratio())}}
 const fields={diagonal:'',adjust:100,...detected(),...stored}
 for(const k of Object.keys(fields))if(get(k))get(k).value=fields[k]
 function scalePaper(){
  const v=Object.fromEntries(['diagonal','rx','ry','adjust'].map(k=>[k,Number(get(k).value)]))
  const valid=Object.values(v).every(n=>n>0&&Number.isFinite(n))
  const ppi=valid?Math.hypot(v.rx,v.ry)/v.diagonal:96*ratio()
  const css=valid?ppi/ratio()*v.adjust/100:96
  if(valid)try{preferencesPort.setItem('paper-monitor',JSON.stringify(v))}catch{}
  get('info').textContent=valid?ppi.toFixed(1)+' PPI · Check this 1-inch line with a ruler and adjust correction if needed.  '+modelPort.currentProject().width+' × '+modelPort.currentProject().height+' in  ·  '+modelPort.pageSummary():'Uncalibrated · Enter your monitor diagonal and verify the native resolution above.'
  get('ruler').style.width=css+'px'
  for(const sheet of d.querySelectorAll('.sheet')){
   sheet.style.width=sheet.previousElementSibling.style.width=modelPort.currentProject().width*css+'px'
   sheet.style.height=modelPort.currentProject().height*css+'px'
   sheet.firstElementChild.style.transform='scale('+css/96+')'
  }
 }
 refreshPreview=()=>{
  if(!d.open)return
  let clone=modelPort.$('#pages').cloneNode(true)
  clone.querySelectorAll('.safe,.handle,.guide,canvas').forEach(n=>n.remove())
  clone.querySelectorAll('.sel,.err').forEach(n=>n.classList.remove('sel','err'))
  clone.id='proofPages';get('proofPages').replaceWith(clone)

  scalePaper()
 }
 get('gray').onchange=()=>d.classList.toggle('gray',get('gray').checked)
 get('close').onclick=()=>d.close()
 get('detect').onclick=()=>{let r=detected();get('rx').value=r.rx;get('ry').value=r.ry;scalePaper()}
 d.querySelector('header').oninput=scalePaper
 addEventListener('resize',scalePaper,{signal})
 let watch
 function monitor(){
  watch=matchMedia('(resolution: '+ratio()+'dppx)')
  watch.addEventListener('change',()=>{scalePaper();monitor()},{once:true,signal})
 }
 d.showModal();get('diagonal').focus();monitor();refreshPreview()
}
 return Object.freeze({
  openPaperPreview,
  get refreshPreview(){return refreshPreview}
 })
}
