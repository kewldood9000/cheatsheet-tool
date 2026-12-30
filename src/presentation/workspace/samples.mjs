// Feature instance; explicit peer capabilities are supplied by workspace composition.
export function createSamples({modelPort}){
const samples=(()=>{
 let basic=modelPort.copy(modelPort.example)
 function topic(id,title,items,preferredPage=1){
 return {id,title,preferredPage,elements:items.map((x,i)=>({id:id+'-'+i,...x}))}}
 const f=(name,latex)=>({type:'formula',name,latex}),proc=(...steps)=>({type:'procedure',steps}),note=text=>({type:'condition',text})
 basic.topics.push(topic('divide','Divider rules',[f('Voltage divider','V_o=V_i\\frac{R_2}{R_1+R_2}'),note('Unloaded output across $R_2$.'),f('Parallel current','I_1=I_T\\frac{R_2}{R_1+R_2}')]),topic('nodes','Nodal analysis',[proc('Choose a reference node.','Label voltages and write KCL.','Solve the simultaneous equations.'),f('Branch current','I_{ab}=(V_a-V_b)/R')]),topic('mesh','Mesh analysis',[proc('Assign clockwise loop currents.','Write KVL around each loop.','Use differences on shared branches.'),f('Shared resistor drop','V=R(I_1-I_2)')]))
 let signals={schemaVersion:'1.0',document:{title:'Signals and systems',requestedPages:1},topics:[
 topic('dft','Discrete Fourier transform',[f('DFT','X[k]=\\sum_{n=0}^{N-1}x[n]e^{-j2\\pi kn/N}'),f('Inverse DFT','x[n]=\\frac1N\\sum_{k=0}^{N-1}X[k]e^{j2\\pi kn/N}'),note('Circular shift by $m$ multiplies each bin by $e^{-j2\\pi km/N}$.')]),
 topic('fourier','Continuous Fourier transform',[f('Forward transform','X(f)=\\int_{-\\infty}^{\\infty}x(t)e^{-j2\\pi ft}\\,dt'),f('Time delay','x(t-t_0)\\leftrightarrow X(f)e^{-j2\\pi ft_0}'),{type:'graph',name:'Unit cosine spectrum',points:[[-1,.5],[1,.5]],curves:[],stem:true,xMin:-2,xMax:2,yMin:0,yMax:1,xLabel:'f (Hz)',yLabel:'Weight'}]),
 topic('fft','Radix-2 FFT',[proc('Split even and odd samples.','Transform each half recursively.','Combine using twiddle factors.'),f('Butterfly','X[k]=E[k]+W_N^k O[k]'),f('Paired bin','X[k+N/2]=E[k]-W_N^k O[k]')]),
 topic('alias','Sampling and aliasing',[f('Sampling period','T_s=1/F_s'),f('Baseband alias','f_a=|f-kF_s|'),note('Choose nearest integer $k$ to $f/F_s$.'),{type:'warning',text:'Sample above twice the highest baseband frequency to avoid overlap.'}])]}
 let final={schemaVersion:'1.0',document:{title:'Electrical engineering final • review',requestedPages:4,duplex:true},topics:[]}
 let rows=[
 ['Resistance','V=IR','V','I','R','V','A','Ω'],['Power','P=VI','P','V','I','W','V','A'],['Capacitance','Q=CV','Q','C','V','C','F','V'],['Energy','E=Pt','E','P','t','J','W','s'],['Conductance','I=GV','I','G','V','A','S','V'],['Inductor voltage','V=L\\alpha','V','L','α','V','H','A/s'],['Capacitor current','I=C\\beta','I','C','β','A','F','V/s'],['RC time constant','\\tau=RC','τ','R','C','s','Ω','F'],
 ['Wave speed','v=f\\lambda','v','f','λ','m/s','Hz','m'],['Samples','N=F_sT','N','Fs','T','samples','Hz','s'],['DFT bin frequency','f_k=k\\Delta f','fk','k','Δf','Hz','bin','Hz/bin'],['Sampling rate','F_s=N\\Delta f','Fs','N','Δf','Hz','samples','Hz'],['Angular frequency','\\omega=2\\pi f','ω','2π','f','rad/s','rad','Hz'],['Phase delay magnitude','\\phi=\\omega t','φ','ω','t','rad','rad/s','s'],['Cycles','n=ft','n','f','t','cycles','Hz','s'],['Distance','d=vt','d','v','t','m','m/s','s'],
 ['ADC full span','V_{FS}=2^N q','VFS','2ᴺ','q','V','codes','V/code'],['Ideal DAC','V_o=Dq','Vo','D','q','V','codes','V/code'],['Ramp test','H=MC','H','M','C','hits','hits/code','codes'],['Gain','V_o=AV_i','Vo','A','Vi','V','V/V','V'],['Data throughput','R_b=NF_s','Rb','N','Fs','bit/s','bits','Hz'],['Record duration','T=NT_s','T','N','Ts','s','samples','s'],['Clock division','f_i=Df_o','fi','D','fo','Hz','ratio','Hz'],['Pulse width','t_H=DT','tH','D','T','s','duty','s'],
 ['Thermal rise','\\Delta T=P\\theta','ΔT','P','θ','K','W','K/W'],['Feedback bandwidth','GBW=A_vB','GBW','Av','B','Hz','gain','Hz'],['Transconductance','i_d=g_mv_{gs}','id','gm','vgs','A','S','V'],['Slew excursion','\\Delta V=SR\\,t','ΔV','SR','t','V','V/s','s'],['Flux linkage','\\Psi=LI','Ψ','L','I','Wb','H','A'],['Field force','F=qE','F','q','E','N','C','V/m'],['Charge transport','Q=It','Q','I','t','C','A','s'],['Resistive loss','P=I^2R','P','I²','R','W','A²','Ω']]
 rows.forEach(([title,latex,z,x,y,u,v,w],i)=>{
 let a=i===12?2*Math.PI:i===16?256:i===23?.5:2+i%4,b=i%5+1
 final.topics.push(topic('review'+i,title,[f(title,latex),{type:'table',headers:['Output','Factor','Factor'],rows:[[z,x,y],[u,v,w]]},proc('Use '+v+' and '+w+'.','Multiply for '+u+'.'),{type:'example',problem:'Compute '+z,given:x+' = '+a.toFixed(2)+', '+y+' = '+b,calculations:a.toFixed(2)+' × '+b,answer:(a*b).toFixed(2)+' '+u},note(['Use passive sign convention.','Use DC or instantaneous values.','Linear capacitor.','Constant power.','Linear resistor.','α is current slope.','β is voltage slope.','First-order response.'][i]||'Assume ideal linear behavior.'),f('Solve for second factor','\\text{'+y+'}=\\frac{\\text{'+z+'}}{\\text{'+x+'}}')],1+Math.floor(i/8)))
 })
 return [basic,signals,final]
})()
 return Object.freeze({
  samples
 })
}
