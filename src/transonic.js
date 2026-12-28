// Transonic workbench. Euler operating points never replace the panel inputs.
let txStudy=null,txSaved=null,txIndex=0,txPane='Surface',txField='M',txSurface='cp',txCurve='cdp',
    txCamera=null,txMesh=false,txSonic=true,txMarks=true,txFrame=0;
const txLevels=['Quick','Standard','Fine','Extra fine'];
const txConfig=(o,config=c)=>o.demo?F.preset('symmetric'):config;
function txDefaults(demo=false){
  const single=demo||c.elements.length===1;
  return {demo,sweep:false,mach:single?(demo||c.elements[0].code==='0012'?.8:.75):.64,alpha:single?1.25:0,
    end:single?.84:.7,increment:.02,steps:2600,level:single?1:0};
}
function txValidate(o,config=c){
  if(typeof o.demo!=='boolean'||typeof o.sweep!=='boolean'||!Number.isFinite(o.end)||o.end<.35||o.end>.95||
     !Number.isFinite(o.increment)||o.increment<.001||o.increment>.6)throw Error('Check the transonic sweep settings.');
  return Euler.plan(txConfig(o,config),o);
}
function txInputs(){
  const sweep=$('txMode').value==='sweep';
  const o={sweep,demo:$('txCase').value==='demo',mach:numVal('txMach'),alpha:numVal('txAlpha'),level:+$('txLevel').value,
    steps:numVal('txSteps'),end:sweep?numVal('txEnd'):txSaved.end,increment:sweep?numVal('txIncrement'):txSaved.increment};
  txValidate(o);return o;
}
function txReset(resetOptions=false){
  txStudy=null;txIndex=0;txCamera=null;
  if(resetOptions||txSaved?.demo)txSaved=null;
}
function txBusy(busy){
  if(!$('txRun'))return;
  $('txRun').disabled=busy;
  $('txRun').innerHTML=busy?'Solving…':icon('play',16)+(txSaved?.sweep?'Run sweep':'Run Euler');
}
function txProgress(d){
  const h=d.detail;
  const prefix=d.total>1&&h?.index!=null?'Point '+(h.index+1)+' / '+d.total+' · ':'';
  const t=h?.meshing?'Generating mesh…':h?prefix+'M∞ '+fmt(h.mach)+' · Step '+h.step+' · RMS '+h.norm.toExponential(2)+' · CL '+fmt(h.cl,4):'Finishing point…';
  if(!$('cancel'))msg(t,'info',true);
  else $('notice').firstElementChild.textContent=t;
}
function txView(){
  const o=txSaved??=txDefaults();
  const config=txConfig(o),names=config.elements.map(e=>esc(e.name)+' '+esc(e.custom?'DAT':e.code)).join(' · ');
  $('txInfo').innerHTML='<h2>'+icon('shock')+'Euler settings</h2><p class="muted smallprint">Set Mach and incidence in Transonic. The moment centre is ('+
    fmt(config.refX,3)+', '+fmt(config.refY,3)+') in reference chords.</p><p class="muted smallprint">Reynolds number, trips and boundary-layer inputs apply to low-speed studies only.</p>';
  $('transonic').innerHTML='<div class="card txPad"><div class="row"><h1>Transonic flow</h1>'+
    '<span class="txBadge">2D · Steady Euler</span></div><div id="txForm">'+
    select('txCase','Geometry',[['current','Current assembly'],['demo','NACA 0012 test']],o.demo?'demo':'current')+
    select('txMode','Study',[['point','Single point'],['sweep','Mach sweep']],o.sweep?'sweep':'point')+
    num('txMach',o.sweep?'Start M∞':'Mach M∞',o.mach,.35,.95)+num('txAlpha','Angle α (°)',o.alpha,-15,15)+
    select('txLevel','Mesh',txLevels.map((t,i)=>[i,t]),o.level)+num('txSteps','Step limit',o.steps,100,8000,1)+
    (o.sweep?num('txEnd','End M∞',o.end,.35,.95)+num('txIncrement','Mach step',o.increment,.001,.6):'')+
    '<button class="primary" id="txRun"></button></div>'+
    '<div class="row smallprint muted"><span>'+(o.demo?'<b>Test geometry</b> · ':'')+names+'</span><span id="txPlan"></span></div></div>'+
    '<div id="txOutput"></div><div class="smallprint muted txLimit"><b>Model limits</b> · Inviscid pressure drag includes numerical dissipation. Slip walls exclude skin friction and shock-induced separation. The steady model cannot predict buffet. Check sensitivity to mesh density, especially in narrow slots.</div>';
  txBusy(task==='euler');
  function hint(){
    try{
      const values=txValidate(txInputs());
      $('txPlan').textContent=values.length>1?values.length+' points · '+fmt(values[0])+' to '+fmt(values.at(-1)):'M∞ 0.35 to 0.95 · α ±15°';
    }catch(e){$('txPlan').textContent=e.message}
  }
  hint();
  function clear(){
    if(task==='euler'){abort();msg('Inputs changed. Calculation cancelled.')}
    else if(!task)msg('');
    txStudy=null;txCamera=null;txIndex=0;txResults();
  }
  $('txCase').onchange=()=>{const demo=$('txCase').value==='demo';clear();txSaved=txDefaults(demo);txView()};
  $('txMode').onchange=()=>{const sweep=$('txMode').value==='sweep';clear();txSaved={...txSaved,sweep};txView()};
  for(const el of all('#txForm input,#txLevel'))el.oninput=()=>{
    if(txStudy||task==='euler')clear();
    else if(!task)msg('');
    try{txSaved=txInputs()}catch{}
    hint();
  };
  $('txRun').onclick=()=>guard(()=>{
    const p=txInputs();clear();txSaved=p;txPane='Surface';txField='M';
    compute('euler',p,(result,ms)=>{
      txStudy=result;txStudy.ms=ms;txIndex=Math.max(0,result.cases.findIndex(a=>a.converged));
      if(tab==='transonic')txResults();
    },txConfig(p));
  });
  txResults();
}
const txLabel=(k)=>esc(txStudy.c.elements[k].name);
const txStatus=r=>r.error?'Failed':r.converged?'Converged':'Step limit';
function txPick(i){
  txIndex=i;txResults();
}
function txResults(){
  const out=$('txOutput');
  if(!txStudy){
    out.innerHTML='<div class="card txPreview"><canvas id="txMap" aria-label="Geometry preview"></canvas>'+
      '<div class="txCaption">Geometry preview · Run the solver to locate supersonic pockets and shock candidates.</div></div>'+
      '<div class="card txPad txGuide"><div><h2>'+icon('nodes')+'Mesh</h2>Start with Quick or Standard. Refine to check the location of a shock.</div>'+
      '<div><h2>'+icon('shock')+'Shock detection</h2>Inspect the sonic contour, pressure rise and Mach change on each surface.</div>'+
      '<div><h2>'+icon('chart')+'Mach sweep</h2>Compare pressure drag and track shock position across up to 21 cases.</div></div>';
    txPaint();return;
  }
  const {o,cases,geom,ms}=txStudy,r=cases[txIndex],s=r.strongest;
  const caseList=cases.map((a,i)=>[i,'M∞ '+fmt(a.mach)+' · '+txStatus(a)]);
  const summary='<div class="row txSummary"><div class="row">'+
    (cases.length>1?select('txSelect','Operating point',caseList,txIndex):'<b>M∞ '+fmt(r.mach)+' · α '+fmt(o.alpha,2)+'°</b>')+
    '<span class="txBadge '+(r.converged?'ok':'caution')+'">'+txStatus(r)+'</span></div>'+
    '<span>'+txLevels[o.level]+' · '+geom.x.length+' nodes · '+geom.tri.length/3+' triangles · '+fmt(ms/1000,1)+' s total</span></div>';
  let html=summary;
  if(r.error)html+='<div class="bad">'+esc(r.error)+'</div>';
  else{
    if(!r.converged)html+='<div class="warn">The residual did not reach 10⁻⁶. Fields and traces show the last iterate for diagnosis. Loads and shock estimates are withheld. Increase the step limit or check grid sensitivity.</div>';
    const metrics=[['Lift','C<sub>L</sub>',r.cl,4],['Pressure','C<sub>D,p</sub>',r.cdp,5],['Moment','C<sub>m</sub>',r.cm,4],['Peak','Mach',r.peak,3],['Shock','x/c',s?.u,3]];
    html+='<div class="card metrics">'+metrics.map(([l,t,v,n])=>'<div class="metric"><div class="label"><span>'+l+' </span>'+t+'</div><strong>'+fmt(r.converged?v:null,n)+'</strong></div>').join('')+'</div>'+
      '<div class="card txPlot"><div class="row txToolbar">'+
      '<select id="txQuantity" aria-label="Field quantity">'+opt([['M','Mach number'],['cp','Pressure coefficient'],['pt','Total pressure ratio'],['grad','Density gradient']],txField)+'</select>'+
      '<div class="row">'+[['txMesh','Mesh',txMesh],['txSonic','M = 1',txSonic],['txMarks','Shocks',txMarks]].map(([id,t,on])=>'<label><input id="'+id+'" type="checkbox" '+(on?'checked':'')+'>'+t+'</label>').join('')+'</div>'+
      '<div class="seg"><button id="txIn" title="Zoom in">'+icon('plus',16)+'</button><button id="txOut" title="Zoom out">'+icon('minus',16)+'</button><button id="txFit" title="Fit assembly">'+icon('fit',16)+'</button></div></div>'+
      '<canvas id="txMap" aria-label="Computed Euler field. Drag to pan and use the wheel to zoom."></canvas>'+
      '<div class="row txMapFoot"><span id="txProbe">Move over the field to inspect a point</span><span>'+r.step+' steps · RMS '+r.norm.toExponential(2)+'</span></div></div>';
    if(r.converged){
      html+='<div class="row txSummary"><span>'+(s?'<b>'+s.tag+' · '+txLabel(s.k)+' '+s.side.toLowerCase()+'</b> · '+s.status+' at local x/c '+fmt(s.u)+' · M '+fmt(s.m1,2)+' → '+fmt(s.m2,2)+' · p₂/p₁ '+fmt(s.ratio,2):
        r.pockets.length?'Supersonic flow detected without a resolved wall shock.':'No supersonic surface pocket detected.')+'</span>'+
        '<button class="text" id="txJump">Inspect shocks '+icon('right',15)+'</button></div>';
    }
  }
  const tabs=[...(r.error?[]:['Surface','Shocks','Loads','Convergence']),...(cases.length>1?['Mach sweep']:[])];
  if(!tabs.includes(txPane))txPane=tabs[0];
  out.innerHTML=html+'<div class="card"><div class="plothead"><div class="tabs">'+tabs.map(t=>'<button data-txp="'+t+'" class="'+(txPane===t?'active':'')+'">'+t+'</button>').join('')+'</div></div><div id="txDetail" class="txPad"></div></div>';
  if($('txSelect'))$('txSelect').onchange=()=>txPick(+$('txSelect').value);
  all('[data-txp]').forEach(b=>b.onclick=()=>{txPane=b.dataset.txp;txDetails()});
  if(!r.error){
    $('txQuantity').onchange=()=>{txField=$('txQuantity').value;txPaint()};
    $('txMesh').onchange=()=>{txMesh=$('txMesh').checked;txPaint()};
    $('txSonic').onchange=()=>{txSonic=$('txSonic').checked;txPaint()};
    $('txMarks').onchange=()=>{txMarks=$('txMarks').checked;txPaint()};
    $('txFit').onclick=()=>{txCamera=null;txPaint()};
    if($('txJump'))$('txJump').onclick=()=>{txPane='Shocks';txDetails();$('txDetail').scrollIntoView({block:'nearest'})};
    txPaint();
  }
  txDetails();
}
function txDetails(){
  const {cases,c,o}=txStudy,r=cases[txIndex],body=$('txDetail');
  all('[data-txp]').forEach(b=>b.classList.toggle('active',b.dataset.txp===txPane));
  const note=t=>'<p class="muted smallprint">'+t+'</p>';
  if(txPane==='Surface'){
    const series=r.surfaces.map(({k,side,row})=>({label:c.elements[k].name+' · '+side,col:color(k,c),dash:side==='Lower',
      data:row.map(a=>({x:a.u,y:a[txSurface],mark:a.tag?'#c43d6b':null,note:(a.tag?a.tag+' · ':'')+'M '+fmt(a.M)+' · Cp '+fmt(a.cp)}))}));
    body.innerHTML='<div class="row"><div class="legend">'+series.map(s=>swatch(s.label,s.col,s.dash)).join('')+'</div>'+
      '<select id="txY" aria-label="Surface variable">'+opt([['cp','Pressure Cp'],['M','Mach'],['pt','Pt / Pt∞']],txSurface)+'</select></div>'+
      chartArea('txChart')+note('Solid lines show upper surfaces and dashed lines show lower surfaces. Pink points mark the downstream node of each detected jump.');
    if(txSurface==='M')series.push({label:'Sonic',dash:true,col:'#929fb4',width:1,data:[{x:0,y:1},{x:1,y:1}]});
    lineChart('txChart',series,{x:'Local x / c',y:({cp:'Cₚ',M:'Mach',pt:'Pt / Pt∞'})[txSurface],flip:txSurface==='cp'});
    $('txY').onchange=()=>{txSurface=$('txY').value;txDetails()};
  }else if(txPane==='Shocks'){
    body.innerHTML='<h2>Surface shock candidates</h2>'+
      (r.events.length?table(['ID','Element','Side','Local x/c','Edge Δx/c','M₁','M₂','p₂/p₁','ΔCp','Class'],
        r.events.map(a=>tr([a.tag,txLabel(a.k),a.side,fmt(a.u,4),fmt(a.width,4),fmt(a.m1),fmt(a.m2),fmt(a.ratio),fmt(a.dcp),a.status])).join('')):
        note(!r.converged?'Shock estimates withheld.':'No compact supersonic-to-subsonic surface compression passed the detector.'))+
      note('Location is the midpoint of the steepest pressure-rise edge near a sonic exit. The edge length in x/c indicates sampling resolution. Jump values use nearby upstream and downstream nodes. Weak candidates can be smooth recoveries.')+
      '<h3>Supersonic pockets</h3>'+(r.pockets.length?table(['Element','Side','Start x/c','End x/c','Peak Mach','Exit'],
        r.pockets.map(a=>tr([txLabel(a.k),a.side,fmt(a.start),fmt(a.end),fmt(a.peak),a.status])).join('')):note('No surface pocket at this point.'));
  }else if(txPane==='Loads'){
    const cells=a=>[fmt(a.cl,5),fmt(a.cdp,6),fmt(a.cm,5)];
    body.innerHTML=r.converged?table(['Element','CL','CD,p','Cm'],r.loads.map(a=>tr([txLabel(a.k),...cells(a)])).join('')+
      tr(['<b>Assembly</b>',...cells(r)]))+note('All loads use the same reference chord. Moments are nose-up positive about ('+fmt(c.refX)+', '+fmt(c.refY)+'). Pressure drag includes numerical losses and wave effects.'):
      note('Loads withheld until convergence.');
  }else if(txPane==='Convergence'){
    body.innerHTML='<div class="row"><h2>Scaled residual</h2><span class="smallprint muted">'+r.step+' steps · '+r.reset+' update reductions</span></div>'+
      chartArea('txChart')+note('The solver stops at a scaled RMS residual below 10⁻⁶ after at least 160 steps. Check mesh sensitivity separately.');
    lineChart('txChart',[{label:'RMS',col:'#2368de',data:r.history.map(a=>({x:a.step,y:Math.log10(Math.max(a.norm,1e-20)),note:'CL '+fmt(a.cl,4)+' · CD,p '+fmt(a.cdp,5)}))},
      {label:'Tolerance',col:'#d77220',dash:true,data:[{x:0,y:-6},{x:r.step,y:-6}]}],{x:'Pseudo-time step',y:'log₁₀ RMS'});
  }else{
    const fields=[['cdp','Pressure drag'],['cl','Lift'],['cm','Moment'],['peak','Peak Mach'],['shock','Shock x/c']];
    body.innerHTML='<div class="row"><h2>Mach sweep · α '+fmt(o.alpha,2)+'°</h2><select id="txCurve" aria-label="Sweep variable">'+opt(fields,txCurve)+'</select></div>'+
      chartArea('txChart')+note('Select a point or a row to inspect the field. Shock position follows the largest ΔCp in each case. Check the element and side if this changes.')+
      table(['Mach','CL','CD,p','Cm','Peak M','Shock x/c','Element · side','Status'],cases.map((a,i)=>{
        const e=a.strongest;
        return tr(['<button class="text" data-txpick="'+i+'">'+fmt(a.mach)+'</button>',...['cl','cdp','cm','peak'].map(k=>fmt(a.converged?a[k]:null,k==='cdp'?5:4)),
          fmt(e?.u),e?txLabel(e.k)+' · '+e.side:'–',txStatus(a)],'data-index="'+i+'" class="'+(i===txIndex?'txSelected':'')+'"');
      }).join(''));
    const y=fields.find(a=>a[0]===txCurve)[1];
    const selectPoint=i=>{txPick(i);$('txOutput').scrollIntoView({block:'start'})};
    const points=cases.map((a,idx)=>({idx,x:a.mach,y:a.converged?(txCurve==='shock'?a.strongest?.u:a[txCurve]):null,
      note:txStatus(a),selected:idx===txIndex,mark:idx===txIndex?'#c43d6b':null}));
    lineChart('txChart',[{col:'#2063e8',label:y,dots:true,data:points}],{x:'Free-stream Mach',y,digits:5,onClick:selectPoint});
    $('txCurve').onchange=()=>{txCurve=$('txCurve').value;txDetails()};
    all('#txDetail tr[data-index]').forEach(b=>b.onclick=()=>selectPoint(+b.dataset.index));
  }
}
// Rasterise nodal fields on the actual triangles, with no interpolation across walls.
const txPalette=(()=>{
  const stops=[[9,24,55],[23,64,141],[14,118,184],[12,179,194],[79,213,178],[241,227,117],[254,145,60],[209,43,50],[122,14,54]];
  return Array.from({length:256},(_,j)=>{
    const a=j/255*(stops.length-1),k=Math.min(stops.length-2,Math.floor(a));
    return stops[k].map((v,i)=>Math.round(v+(stops[k+1][i]-v)*(a-k)));
  });
})();
function txPaint(){
  const el=$('txMap');if(!el||tab!=='transonic'||!txSaved)return;
  const dimsNow=dims(el);if(!dimsNow)return;
  const {w,h,g}=dimsNow,r=txStudy?.cases[txIndex];
  const config=txConfig(txSaved);
  let gs;
  try{gs=txStudy?.geom.gs||F.geometry(config)}catch{return}
  const pts=gs.flatMap(a=>a.G),xx=pts.map(a=>a[0]),yy=pts.map(a=>a[1]);
  const x0=Math.min(...xx),y0=Math.min(...yy),x1=Math.max(...xx),y1=Math.max(...yy);
  const length=Math.max(x1-x0,y1-y0);
  const cam=txCamera??={x:(x0+x1)*.5,y:(y0+y1)*.5,z:1};
  const scale=cam.z*Math.min(w/((x1-x0)+.27*length),(h-65)/((y1-y0)+.22*length));
  const X=x=>w*.5+(x-cam.x)*scale,Y=y=>h*.5-(y-cam.y)*scale;
  const drawPath=G=>{g.beginPath();for(const [x,y] of G)g.lineTo(X(x),Y(y));g.closePath()};
  g.fillStyle='#102a49';g.fillRect(0,0,w,h);
  if(!r){
    const step=Math.max(20,.1*length*scale);
    g.beginPath();g.strokeStyle='#223e5d';
    for(let x=X(0)%step;x<w;x+=step){g.moveTo(x,0);g.lineTo(x,h)}
    for(let y=Y(0)%step;y<h;y+=step){g.moveTo(0,y);g.lineTo(w,y)}
    g.stroke();g.strokeStyle='#6687a7';g.setLineDash([5,5]);g.beginPath();g.moveTo(0,Y(0));g.lineTo(w,Y(0));g.stroke();g.setLineDash([]);
    for(const [k,a] of gs.entries()){
      drawPath(a.G);g.fillStyle=['#69e0cd','#d5edff','#ffbd6d','#d3aff6','#e9ea8c','#ff839e'][k];g.fill();
      g.strokeStyle='#ffffff';g.stroke();
    }
    g.font='600 12px Arial';g.fillStyle='#e9f2ff';
    g.fillText('GEOMETRY   /   '+gs.length+' ELEMENT'+(gs.length===1?'':'S'),15,24);
    return;
  }
  const {x,y,tri}=txStudy.geom;
  const lo={M:0,cp:-2,pt:.92,grad:0}[txField],hi={M:Math.max(1.5,Math.ceil(r.peak*10)/10),cp:1,pt:1.01,grad:2.3}[txField];
  const name={M:'Mach',cp:'Cp',pt:'Pt / Pt∞',grad:'log₁₀(1 + |∇ρ|)'}[txField];
  const L=Float64Array.from(x,X),T=Float64Array.from(y,Y);
  const item=document.createElement('canvas');item.width=w;item.height=h;
  const ctx=item.getContext('2d'),img=ctx.createImageData(w,h),pix=img.data,owner=new Int32Array(w*h).fill(-1);
  const quantity=r[txField]||r.D;
  const contour=new Path2D(),lines=new Path2D();
  for(let t=0;t<tri.length;t+=3){
    const i=tri[t],j=tri[t+1],k=tri[t+2];
    const a=L[i],b=T[i],minX=Math.max(0,Math.ceil(Math.min(a,L[j],L[k]))),maxX=Math.min(w-1,Math.floor(Math.max(a,L[j],L[k])));
    const minY=Math.max(0,Math.ceil(Math.min(b,T[j],T[k]))),maxY=Math.min(h-1,Math.floor(Math.max(b,T[j],T[k])));
    if(minX>maxX||minY>maxY)continue;
    const ex=L[j]-a,ey=T[j]-b,fx=L[k]-a,fy=T[k]-b,inv=1/(ex*fy-ey*fx);
    const q=quantity[i],dj=quantity[j]-q,dk=quantity[k]-q;
    const grad=txField==='grad'?Math.log10(1+Math.abs(scale*inv)*Math.hypot(dj*fy-dk*ey,dk*ex-dj*fx)):0;
    for(let py=minY;py<=maxY;py++)for(let px=minX;px<=maxX;px++){
      const m=((px-a)*fy-(py-b)*fx)*inv,n=((py-b)*ex-(px-a)*ey)*inv;
      if(m< -1e-7||n< -1e-7||m+n>1.0000001)continue;
      const val=txField==='grad'?grad:q+dj*m+dk*n;
      const rgb=txPalette[F.clamp(Math.round((val-lo)/(hi-lo)*255),0,255)],offset=py*w+px;
      owner[offset]=t;
      const o=offset*4;pix[o]=rgb[0];pix[o+1]=rgb[1];pix[o+2]=rgb[2];pix[o+3]=255;
    }
    if(txMesh){lines.moveTo(a,b);lines.lineTo(L[j],T[j]);lines.lineTo(L[k],T[k]);lines.closePath()}
    if(txSonic){
      let first=true;
      for(const [p,v] of [[i,j],[j,k],[k,i]])if((r.M[p]>1)!==(r.M[v]>1)){
        const f=(1-r.M[p])/(r.M[v]-r.M[p]),u=L[p]+f*(L[v]-L[p]),z=T[p]+f*(T[v]-T[p]);
        if(first)contour.moveTo(u,z);else contour.lineTo(u,z);first=false;
      }
    }
  }
  ctx.putImageData(img,0,0);g.drawImage(item,0,0,w,h);
  if(txMesh){g.lineWidth=.65;g.strokeStyle='#09254270';g.stroke(lines)}
  if(txSonic){g.lineWidth=2.7;g.strokeStyle='#0f284473';g.stroke(contour);g.strokeStyle='#fff';g.lineWidth=1.4;g.stroke(contour)}
  for(const a of gs){drawPath(a.G);g.fillStyle='#f7fbff';g.fill();g.strokeStyle='#183456';g.lineWidth=1.1;g.stroke()}
  g.textAlign='center';g.font='bold 12px Arial';
  const hits=[];
  if(txMarks)for(const s of r.events){
    const a=X(s.x),b=Y(s.y);
    if(a<0||a>w||b<0||b>h)continue;
    const z=F.clamp(b+(s.side==='Upper'?-40:40),39,h-49);
    hits.push({a,z,s});
    g.strokeStyle='#152342';g.lineWidth=1.7;g.beginPath();g.moveTo(a,b);g.lineTo(a,z);g.stroke();
    g.fillStyle='#152342';g.fillRect(a-15,z-10,30,20);g.fillStyle='white';g.fillText(s.tag,a,z+4);
    g.beginPath();g.arc(a,b,4.6,0,2*Math.PI);g.fillStyle='#c1335e';g.fill();g.strokeStyle='white';g.stroke();
  }
  const legend=Math.min(212,w*.66);
  g.textAlign='left';g.font='12px Arial';g.fillStyle='#0c203edb';g.fillRect(9,h-40,legend+24,34);
  g.fillRect(9,8,Math.min(w-18,txSonic?279:197),23);g.fillStyle='white';
  g.fillText('M∞ '+fmt(r.mach)+'   ·   α '+fmt(txStudy.o.alpha,2)+'°'+(txSonic?'   ·   White line  M = 1':''),17,24);
  for(let p=0;p<legend;p++){
    g.fillStyle='rgb('+txPalette[Math.floor(p*255/legend)].join(',')+')';g.fillRect(21+p,h-33,1.1,6);
  }
  g.fillStyle='white';g.fillText(fmt(lo,2),20,h-12);g.textAlign='right';g.fillText(fmt(hi,2),21+legend,h-12);
  g.textAlign='center';g.fillText(name,21+legend*.5,h-12);g.textAlign='left';
  if(!r.converged){g.fillStyle='#561b08';g.fillRect(w-121,h-32,112,24);g.fillStyle='#fff';g.fillText('UNCONVERGED',w-116,h-16)}
  function schedule(){cancelAnimationFrame(txFrame);txFrame=requestAnimationFrame(txPaint)}
  function zoom(f,a=w/2,b=h/2){
    const z=F.clamp(cam.z*f,.35,35),factor=1-cam.z/z;
    cam.x+=(a-w/2)*factor/scale;cam.y-=(b-h/2)*factor/scale;cam.z=z;schedule();
  }
  $('txIn').onclick=()=>zoom(1.5);$('txOut').onclick=()=>zoom(1/1.5);
  el.onwheel=e=>{e.preventDefault();zoom(Math.exp(-.0015*e.deltaY),e.offsetX,e.offsetY)};
  el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);el.pan={x:e.offsetX,y:e.offsetY,cx:cam.x,cy:cam.y}};
  el.onpointerup=e=>{
    const p=el.pan;el.pan=null;
    if(!p||Math.hypot(e.offsetX-p.x,e.offsetY-p.y)>5)return;
    const hit=hits.find(q=>Math.abs(q.a-e.offsetX)<16&&Math.abs(q.z-e.offsetY)<12);
    if(hit){txPane='Shocks';txDetails();$('txDetail').scrollIntoView({block:'nearest'})}
  };
  el.onpointercancel=()=>el.pan=null;
  el.onpointermove=e=>{
    if(el.pan){cam.x=el.pan.cx-(e.offsetX-el.pan.x)/scale;cam.y=el.pan.cy+(e.offsetY-el.pan.y)/scale;schedule();return}
    const px=Math.floor(e.offsetX),py=Math.floor(e.offsetY),t=owner[py*w+px];
    if(!(t>=0)){$('txProbe').textContent='Inside wall or outside mesh';return}
    const i=tri[t],j=tri[t+1],k=tri[t+2],ex=L[j]-L[i],ey=T[j]-T[i],fx=L[k]-L[i],fy=T[k]-T[i];
    const m=((px-L[i])*fy-(py-T[i])*fx)/(ex*fy-ey*fx),n=(ex*(py-T[i])-ey*(px-L[i]))/(ex*fy-ey*fx);
    const val=a=>fmt((1-m-n)*a[i]+m*a[j]+n*a[k]);
    $('txProbe').textContent='x '+val(x)+' · y '+val(y)+' · M '+val(r.M)+' · Cp '+val(r.cp)+' · Pt / Pt∞ '+val(r.pt);
  };
}
new ResizeObserver(()=>{if(tab==='transonic')txPaint()}).observe($('transonic'));
function txExports(){
  const r=txStudy?.cases[txIndex],missing=!r||!!r.error;
  const name='MultiElementAirfoil_Euler_',suffix=r?'_M'+r.mach+'_a'+txStudy.o.alpha:'';
  return [
    ...[['summary','Mach points'],['shocks','Shock candidates'],['loads','Element loads'],['surfaces','Surface traces'],['history','Convergence']].map(([k,t])=>
      ['table',t+' · CSV',()=>csv(name+k,Euler.table(txStudy,k)),!txStudy]),
    ['nodes','Selected field · VTK',()=>saveFile(name+'field'+suffix+'.vtk',Euler.vtk(txStudy.geom,r)),missing],
    ['photo','Selected view · PNG',()=>$('txMap').toBlob(blob=>saveFile(name+txField+suffix+'.png',blob),'image/png'),missing],
    ['download','Solved geometry · blade',()=>saveFile('blade.MultiElementAirfoil',F.blade(txConfig(txSaved)))]
  ];
}
