// Responsive line charts with nearest-sample inspection.
function nice(v){
  if(!(v>0))return 1;
  const z=10**Math.floor(Math.log10(v)),t=v/z;
  return (t<1.45?1:t<2.9?2:t<6.5?5:10)*z;
}
function swatch(t,col,dash=false){return '<span class="swatch"><span class="key '+(dash?'dashed':'')+'" style="--col:'+col+'"></span>'+esc(t)+'</span>'}
function chartArea(id){return '<div class="plotwrap"><canvas class="chart" id="'+id+'"></canvas><div class="tip" hidden></div></div>'}
function lineChart(id,series,opt={}){
  const el=$(id);if(!el)return;
  const tip=el.nextElementSibling,points=series.flatMap(s=>s.data.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
  const dataX=points.map(p=>p.x),dataY=points.map(p=>p.y);
  const x0=Math.min(...dataX),x1=Math.max(...dataX),y0=Math.min(...dataY),y1=Math.max(...dataY);
  let hover=null,coords=[],editor=null,limits=null;
  function paint(){
    const d=dims(el);if(!d)return;
    const {g,w,h}=d;g.clearRect(0,0,w,h);
    if(!points.length){g.fillStyle='#405573';g.font='14px Arial';g.fillText(opt.empty||'No valid samples for this quantity.',15,48);return}
    const left=opt.wideY?74:w<500?53:60,top=16,bottom=h-37,right=w-(opt.wideX?29:19);
    function ticks(low,high,count,st){
      if(high===low){const p=Math.max(.001,Math.abs(low)*.1);low-=p;high+=p}
      const step=st||nice((high-low)/count);
      const mi=Math.floor(low/step+1e-9),ma=Math.ceil(high/step-1e-9);
      const list=Array.from({length:ma-mi+1},(_,i)=>(mi+i)*step);
      return {mi:mi*step,ma:ma*step,list,dec:Math.max(0,-Math.floor(Math.log10(step)+1e-8))};
    }
    const tx=ticks(opt.xmin??x0,opt.xmax??x1,Math.max(3,w/92)),ty=ticks(opt.ymin??y0,opt.ymax??y1,Math.max(3,h/45));
    limits={top,bottom,min:ty.mi,max:ty.ma};
    const X=x=>left+(x-tx.mi)/(tx.ma-tx.mi)*(right-left);
    const Y=y=>opt.flip?top+(y-ty.mi)/(ty.ma-ty.mi)*(bottom-top):bottom-(y-ty.mi)/(ty.ma-ty.mi)*(bottom-top);
    coords=[];
    g.font='12px Arial';g.fillStyle='#536880';g.textAlign='center';
    for(let x of tx.list){
      g.strokeStyle='#e6ecf4';g.lineWidth=1;g.beginPath();g.moveTo(X(x),top);g.lineTo(X(x),bottom);g.stroke();
      g.fillText(fmt(x,Math.min(tx.dec,5)),X(x),bottom+17);
    }
    g.textAlign='right';
    for(let y of ty.list){
      g.strokeStyle=y===0?'#c4d0e1':'#e4eaf2';g.beginPath();g.moveTo(left,Y(y));g.lineTo(right,Y(y));g.stroke();
      g.fillText(fmt(y,Math.min(ty.dec,6)),left-9,Y(y)+4);
    }
    g.fillStyle='#354c68';g.textAlign='center';g.font='13px Arial';
    g.fillText(opt.x||'x / c',(left+right)*.5,h-2);
    g.save();g.translate(12,(top+bottom)*.5);g.rotate(-Math.PI/2);g.fillText(opt.y||'Cₚ',0,0);g.restore();
    g.lineJoin='round';g.lineCap='round';
    for(const s of series){
      let first=true;
      g.strokeStyle=s.col;g.lineWidth=s.width||2;g.setLineDash(s.dash?[5,4]:[]);g.beginPath();
      for(const p of s.data){
        if(!Number.isFinite(p.y)||!Number.isFinite(p.x)){first=true;continue}
        const x=X(p.x),y=Y(p.y);
        if(first||s.scatter){g.moveTo(x,y);first=false}else g.lineTo(x,y);
        coords.push({x,y,p,s});
      }
      g.stroke();g.setLineDash([]);
    }
    for(const q of coords){
      if(!(q.s.dots||q.p.mark))continue;
      g.fillStyle=q.p.mark||q.s.col;g.beginPath();g.arc(q.x,q.y,q.p.selected?5.5:3.6,0,Math.PI*2);g.fill();g.strokeStyle='#fff';g.lineWidth=1;g.stroke();
    }
    if(hover){
      const q=hover;
      g.strokeStyle='#8b9aad';g.lineWidth=1;g.setLineDash([3,3]);g.beginPath();g.moveTo(q.x,top);g.lineTo(q.x,bottom);g.stroke();g.setLineDash([]);
      g.beginPath();g.arc(q.x,q.y,4.8,0,Math.PI*2);g.fillStyle=q.s.col;g.fill();g.lineWidth=1.8;g.strokeStyle='white';g.stroke();
    }
  }
  const nearest=e=>{
    const b=el.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;
    let q=null,ds=Infinity;
    for(let k of coords){const v=(k.x-x)**2+(k.y-y)**2;if(v<ds){ds=v;q=k}}
    return q;
  };
  if(opt.onDrag){
    el.style.touchAction='none';el.style.cursor='ns-resize';
    el.onpointerdown=e=>{
      const b=el.getBoundingClientRect();
      const q=coords.filter(a=>a.s.editable).map(a=>({...a,dist:Math.hypot(a.x+b.left-e.clientX,a.y+b.top-e.clientY)})).sort((a,b)=>a.dist-b.dist)[0];
      if(!q||q.dist>20)return;
      editor={p:q.p,limits};el.setPointerCapture(e.pointerId);tip.hidden=true;hover=null;
    };
    el.onpointercancel=el.onpointerup=()=>{if(editor){editor=null;paint()}};
  }
  el.onpointermove=e=>{
    if(editor){
      const {p,limits:{min,max,top,bottom}}=editor;
      const v=(e.clientY-el.getBoundingClientRect().top-top)/(bottom-top);
      p.y=opt.onDrag(p.idx,min+(max-min)*(opt.flip?v:1-v));paint();return;
    }
    const q=nearest(e);if(!q)return;
    hover=q;paint();tip.hidden=false;
    tip.innerHTML='<strong>'+esc(q.s.label)+'</strong><br>'+esc(opt.x||'x / c')+' '+fmt(q.p.x,opt.xdigits||4)+' &nbsp; '+esc(opt.y||'Cₚ')+' '+fmt(q.p.y,opt.digits||4)+(q.p.note?'<br>'+esc(q.p.note):'');
    tip.style.left=Math.max(0,Math.min(el.clientWidth-tip.offsetWidth,q.x+12))+'px';
    tip.style.top=Math.max(0,q.y-tip.offsetHeight-9)+'px';
    if(q.p.sample){probe=q.p.sample;draw()}
  };
  el.onpointerleave=()=>{hover=null;paint();tip.hidden=true;probe=null;draw()};
  if(opt.onClick){el.style.cursor='pointer';el.onclick=e=>{const q=nearest(e);if(q?.p.idx!=null)opt.onClick(q.p.idx)}}
  el.repaint=paint;paint();
}
function table(head,body){return '<div class="tablewrap"><table><thead><tr>'+head.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>'}
const tr=(cells,attrs='')=>'<tr '+attrs+'>'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
function tag(e,k){return '<span class="dot" style="--col:'+color(k)+'"></span>'+esc(e.name)}
function renderAnalysis(){
  const data=[['Lift','C<sub>L</sub>',r?.cl,4],['Drag est.','C<sub>D</sub>',r?.cd,5],['Efficiency','L/D',r?.ld,1],['Moment','C<sub>m</sub>',r?.cm,4],['Min. pressure','C<sub>p,min</sub>',r?.cpmin,3]];
  const issue=r?.warnings[0]||r?.cautions[0];
  if(r?.interaction?.converged===false){for(const item of data)item[2]=null}
  $('metrics').innerHTML=data.map(([label,sym,val,n],i)=>'<div class="metric"><div class="label"><span>'+label+' &nbsp;</span>'+sym+(issue&&i===1?' <button class="metricWarn" title="'+esc(issue)+'" aria-label="Review model warnings">'+icon('warn',15)+'</button>':'')+'</div><strong>'+fmt(val,n)+'</strong></div>').join('');
  const flag=document.querySelector('.metricWarn');
  if(flag)flag.onclick=()=>{choosePlot('checks');$('plotBody').scrollIntoView({block:'nearest'})};
  const count=r?r.warnings.length+r.cautions.length:0;
  $('count').textContent=count||'';
  $('pin').disabled=!r&&!pin;$('chartExport').disabled=!r;
  $('pin').innerHTML=icon('pin',16)+(pin?'Unpin':'Pin case');
  $('pin').classList.toggle('active',!!pin);
  $('statusbar').innerHTML=r?'<span>Linear vortex panels · '+(c.viscous?(r.interaction?'Displacement BL · '+r.interaction.iterations+' iterations'+(r.interaction.converged?'':' · unconverged'):'One-way integral boundary layer'):'Inviscid')+' · '+Math.round(timing)+' ms</span><button id="details" class="text" style="color:'+(count?'#995005':'#087563')+'">'+icon(count?'warn':'check',15)+(count?count+' model '+(count===1?'warning':'warnings'):'Numerical checks')+'</button>':'<span>Run an analysis to calculate surface loads.</span>';
  if(r?.interaction?.converged===false)$('statusbar').insertAdjacentHTML('afterbegin','<span class="bad">Unconverged. Surface data and loads show the last iterate only.</span>');
  if($('details'))$('details').onclick=()=>choosePlot('checks');
  plotPart();
}
function choosePlot(key){plot=key;probe=null;draw();all('[data-plot]').forEach(t=>t.classList.toggle('active',t.dataset.plot===plot));plotPart()}
all('[data-plot]').forEach(b=>b.onclick=()=>choosePlot(b.dataset.plot));
$('pin').onclick=()=>{pin=pin?null:r;renderAnalysis();toast(pin?'Pinned. Change a condition to compare pressure curves.':'Baseline removed.')};
const blOpts=[['cf','Skin friction · Cf'],['dstar','Displacement · δ*/c'],['theta','Momentum · θ/c'],['H','Shape factor · H'],['ret','Reynolds · Reθ'],['ue','Edge speed · Ue/V∞'],['amp','Amplification · N'],['lambda','Thwaites · λ'],['sigma','Source strength · σ/V∞']];
function plotPart(){
  const body=$('plotBody');
  if(!r){body.innerHTML='<p class="muted prose">Results appear here after a successful solve.</p>';return}
  if(plot==='checks'){
    body.innerHTML='<div class="checks"><div class="ok">Panel solve completed. Maximum panel-averaged normal velocity residual '+r.residual.toExponential(2)+' V∞. '+r.surfaces.length+' panels with '+r.parts.length+' Kutta condition'+(r.parts.length===1?'':'s')+'.</div>'+
      r.warnings.map(t=>'<div class="bad">'+esc(t)+'</div>').join('')+r.cautions.map(t=>'<div class="warn">'+esc(t)+'</div>').join('')+
      [...r.notes,...importNotes].map(t=>'<div class="info">'+esc(t)+'</div>').join('')+
      '<p class="prose">Incompressible circulation C<sub>L</sub> = '+fmt(r.clGamma,5)+'. Integrated pressure drag projection = '+fmt(r.cdp,6)+'. This projection is a numerical diagnostic. Lift and moment use '+(c.mach?'Kármán-Tsien corrected':'incompressible')+' pressures.</p>'+
      (r.interaction?'<div class="'+(r.interaction.converged?'info':'bad')+'"><b>Displacement feedback · '+(r.interaction.converged?'converged':'unconverged')+'</b> · '+r.interaction.iterations+' checks · max source change '+(r.interaction.defect?.toExponential(2)??'unavailable')+' (tolerance 5 × 10⁻⁴).<br>Initial CL '+fmt(r.interaction.baseCL,5)+' · Final CL '+fmt(r.cl,5)+' · Initial Cm '+fmt(r.interaction.baseCm,5)+' · Final Cm '+fmt(r.cm,5)+'</div>':
       c.viscous?'<p class="prose">One-way mode keeps the pressure field fixed during the boundary-layer march.</p>':'')+'</div>'+
      (r.pairs.length?table(['Pair','Min. gap (% c)','Overlap (% c)'],r.pairs.map(d=>tr([esc(c.elements[d.i].name)+' / '+esc(c.elements[d.j].name),fmt(100*d.gap,4),fmt(d.overlap*100,4)])).join('')):'')+
      '<button class="text" id="refine">Run panel refinement study</button>';
    $('refine').onclick=()=>{activate('polars');$('sweepKey').value='n';sweepDefaults();$('sweepRun').click()};
    return;
  }
  if(plot==='loads'){
    const total=tr(['<b>Assembly</b>',fmt(r.cl,5),fmt(r.cd,6),fmt(r.cm,5),fmt(r.cpmin,4),'–','–']);
    body.innerHTML=table(['Element','C<sub>L</sub>','Est. C<sub>D</sub>','C<sub>m</sub>','C<sub>p,min</sub>','Moment about LE','Local Re'],r.parts.map((p,k)=>tr([tag(p,k),fmt(p.cl,5),fmt(r.interaction?.converged===false?null:p.cd,6),fmt(p.cm,5),fmt(p.cpmin,4),fmt(p.cmLE,5),Math.round(c.re*c.elements[k].chord).toLocaleString('en-US')])).join('')+total)+'<p class="prose">Loads use the common reference chord. Moments are positive nose-up about ('+fmt(c.refX)+', '+fmt(c.refY)+'). The leading-edge column uses each element’s own leading edge.</p>';
    if(pin)body.innerHTML+='<div class="info">Current assembly minus pinned '+esc(pin.parts.map(p=>p.name).join(' + '))+' at α = '+fmt(pin.alpha,2)+'° &nbsp; · &nbsp; ΔC<sub>L</sub> '+fmt(r.cl-pin.cl,4)+' &nbsp; ΔC<sub>m</sub> '+fmt(r.cm-pin.cm,4)+(pin.cd&&r.cd?' &nbsp; ΔC<sub>D</sub> '+fmt(r.cd-pin.cd,5):'')+'</div>';
    if(r.parts.length>1){
      const main=c.elements.reduce((m,e,i)=>e.chord>c.elements[m].chord?i:m,0);
      body.insertAdjacentHTML('beforeend','<h3>Compare a subset of the assembly</h3><p class="smallprint muted">Choose the elements in the baseline. The solver keeps the same angle, positions and reference chord. Pinning adds this baseline to the pressure plot.</p><div class="row subset"><div class="legend">'+c.elements.map((e,k)=>'<label><input type="checkbox" data-base="'+k+'" '+(k===main?'checked':'')+'> '+esc(e.name)+'</label>').join('')+'</div><button class="outline" id="compare">'+icon('pin',16)+'Solve and pin</button></div>');
      $('compare').onclick=()=>{
        const subset=all('[data-base]:checked').map(el=>c.elements[+el.dataset.base]);
        if(!subset.length)return toast('Select at least one baseline element.');
        compute('compare',{},d=>{pin=d;renderAnalysis();toast('Pinned '+d.parts.map(p=>p.name).join(' + ')+'.')},{...c,elements:subset});
      };
    }
    return;
  }
  if(plot==='bl'&&!c.viscous){body.innerHTML='<p class="prose">Enable boundary-layer estimates in Solver settings to see this view.</p>';return}
  const key=plot==='bl'?blVar:'cp',series=[];
  const legend=r.parts.map((p,k)=>swatch(p.name,color(k))).join('');
  body.innerHTML='<div class="row plotopts"><div class="legend">'+legend+(pin&&plot==='cp'?swatch('Pinned · '+pin.parts.map(p=>p.name).join(' + '),'#94a3ba'):'')+'</div><div class="legend">'+swatch('Upper','#566b88')+swatch('Lower','#566b88',true)+(plot==='bl'?'<select id="blValue" style="width:auto">'+opt(blOpts,key)+'</select>':'')+'</div></div>'+chartArea('surfaceChart');
  if($('blValue'))$('blValue').onchange=()=>{blVar=$('blValue').value;plotPart()};
  function addSet(result,pinned){
    result.parts.forEach((p,k)=>{
      for(let side of ['U','L']){
        const ps=result.surfaces.filter(t=>t.k===k&&(plot==='bl'?(t.blSide||t.side):t.side)===side);
        series.push({label:(pinned?'Pinned · ':'')+p.name+(side==='U'?' upper':' lower'),dash:side==='L',col:pinned?'#97a8bd':color(k),width:pinned?1.45:2.15,
          data:ps.map(t=>({x:t.x,y:t[key],sample:pinned?null:t,mark:plot==='bl'&&t.event?(t.event==='transition'?'#e4a10b':'#d93a42'):null,note:plot==='bl'?(t.event||t.state):'Local x/c '+fmt(t.u,4)}))});
      }
    });
  }
  if(pin&&plot==='cp')addSet(pin,true);addSet(r,false);
  lineChart('surfaceChart',series,{flip:key==='cp',y:key==='cp'?'Cₚ':blOpts.find(t=>t[0]===key)[1].split(' · ')[1],digits:plot==='bl'?6:4});
  if(plot==='bl'){
    let rows='';
    r.parts.forEach((p,k)=>{for(const side of ['U','L']){
      const z=p.bl?.[side];rows+=tr([tag(p,k),side==='U'?'Upper':'Lower',fmt(z?.transition?.x),esc(!z?'Unavailable':z.transition?.why||'None'),fmt(z?.amp,2),fmt(z?.lamSep?.x),fmt(z?.sep?.x),fmt(r.interaction?.converged===false?null:z?.drag,6)]);
    }});
    body.insertAdjacentHTML('beforeend','<div class="legend" style="margin:8px 0"><span><i class="dot" style="--col:#e4a10b"></i>Transition</span><span><i class="dot" style="--col:#d93a42"></i>Turbulent separation indicator</span></div>'+table(['Element','Surface','Transition x/c','Trigger','Final N','Laminar sep. x/c','Turbulent sep. x/c','Est. C<sub>D</sub>'],rows)+'<p class="smallprint muted">'+(r.interaction?.converged===false?'Unconverged. Last iterate shown for diagnosis only. ':'')+'Table stations use local chord. Chart positions use the assembly chord. Laminar separation triggers immediate transition by assumption.</p>');
  }
  if(r.warnings.length||r.cautions.length){
    body.insertAdjacentHTML('beforeend','<button class="text" style="color:#9c570d;white-space:normal;text-align:left" id="cautionLink">'+icon('warn',16)+esc((r.warnings[0]||r.cautions[0]))+'</button>');$('cautionLink').onclick=()=>choosePlot('checks');
  }
}
new ResizeObserver(()=>all('.chart').forEach(el=>el.repaint?.())).observe(document.querySelector('main'));
