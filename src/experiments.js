const variables={alpha:'Angle of attack (°)',cl:'Target CL',re:'Reynolds (millions)',mach:'Mach number',angle:'Deflection (°)',gap:'Gap (% c)',overlap:'Overlap (% c)',n:'Panels per element'};
const traces={cl:'Lift · CL',cd:'Estimated drag · CD',cm:'Pitching moment · Cm',ld:'Efficiency · L/D',cpmin:'Minimum Cp',alpha:'Solved α (°)',drag:'Drag polar · CL vs CD',cdp:'Pressure drag diagnostic',clGamma:'Circulation lift · M = 0'};
let polarY='cl',polarIdx=-1;
function polarView(){
  const o=polar?.o||{key:'alpha',k:active>=0?active:c.elements.length-1,start:-4,end:12,step:1};
  $('polars').innerHTML='<div class="row viewhead"><h1>Polars</h1><button class="outline" id="polarExport" '+(!polar?'disabled':'')+'>'+icon('download')+'Export CSV</button></div>'+
    '<div class="card pad"><h2>Parameter sweep</h2><div class="formline">'+select('sweepKey','Variable',Object.entries(variables).filter(([v])=>c.elements.length>1||!['overlap','gap'].includes(v)),o.key)+
    select('sweepEl','Element',elementOptions(),o.k)+num('from','Start',o.start,-1000,1000)+num('to','End',o.end,-1000,1000)+num('step','Increment',o.step,.00001,1000)+
    '<button class="primary" id="sweepRun">'+icon('play',16)+'Run sweep</button></div><p class="muted smallprint" id="sweepNote" style="margin-top:13px"></p></div>'+
    '<div id="polarBody" style="display:contents"></div>';
  $('sweepKey').onchange=sweepDefaults;$('sweepEl').onchange=sweepDefaults;sweepNote();
  $('sweepRun').onclick=()=>guard(()=>{
    const key=$('sweepKey').value,k=+$('sweepEl').value;
    const options={key,k,start:numVal('from'),end:numVal('to'),step:numVal('step')};
    if(key==='n'&&[options.start,options.step,options.end].some(v=>v%2))throw Error('Panel counts and increments must be even.');
    compute('sweep',options,d=>{polar=d;polarIdx=-1;polarY=key==='cl'?'alpha':key==='n'?'cl':key==='re'&&c.viscous?'cd':'cl';if(tab==='polars')polarView()});
  });
  $('polarExport').onclick=()=>polarCSV();
  polarBody();
}
function sweepNote(){
  const key=$('sweepKey').value;
  $('sweepEl').closest('label').hidden=!['angle','gap','overlap'].includes(key);
  $('sweepNote').textContent=({gap:'Moves the selected element vertically at fixed overlap to its neighbour.',overlap:'Changes longitudinal position at fixed minimum gap to the neighbouring element.',angle:'Rotation is about the selected leading edge. Positive angles move the trailing edge down.',n:'Use even panel counts. Check load convergence before comparing configurations.',cl:'The solver varies incidence to reach each target lift. No stall constraint is imposed.',re:!c.viscous?'Turn on boundary layers for Reynolds-number effects.':c.coupled?'Reynolds number changes the boundary layer and the displacement feedback.':'Reynolds number changes only the one-way boundary-layer calculation.'})[key]||'Each point uses the current geometry. Only the selected variable changes.';
}
function sweepDefaults(){
  const k=+$('sweepEl').value,a=c.elements[k].angle;
  const ranges={alpha:[-4,12,1],cl:[.2,2,.1],re:[.2,4,.2],mach:[0,.4,.025],angle:[raw(Math.max(-85,a-10)),raw(Math.min(85,a+10)),2],gap:[.5,5,.5],overlap:[.5,5,.5],n:[40,Math.min(200,20*Math.floor(48/c.elements.length)),20]};
  const v=ranges[$('sweepKey').value];['from','to','step'].forEach((id,i)=>$(id).value=v[i]);sweepNote();
}
function statusText(d){
  if(d.error)return 'Invalid';
  if(d.reason)return 'Unconverged';
  if(d.warn)return 'Outside model';
  if(d.flags.length)return 'Caution';
  return 'Solved';
}
function grade(d){return d.warn?'#af3a2a':d.flags.length?'#985309':'#08755e'}
function polarBody(){
  const body=$('polarBody');
  if(!polar){
    body.innerHTML='<div class="card pad"><h2>Compare operating points</h2><p class="prose">Run the sweep above to plot the results. Pin a curve, change the geometry and run the same variable again to compare both cases.</p><div class="info">A rising lift curve at high incidence is the attached-flow solution. It cannot establish maximum lift or stall angle.</div></div>';return;
  }
  const {rows,c:base,o}=polar,key=o.key;
  const isEl=['angle','gap','overlap'].includes(key);
  const title=variables[key]+(isEl?' · '+esc(base.elements[o.k].name):'');
  let flagCount=rows.filter(p=>p.flags.length).length;
  body.innerHTML='<div class="card pad studychart"><div class="row"><h2>'+title+'</h2><div class="row"><select id="trace" style="width:auto" aria-label="Polar quantity">'+opt(Object.entries(traces),polarY)+'</select><button id="pinCurve" class="outline">'+icon('pin',16)+(reference?'Clear baseline':'Pin polar')+'</button></div></div>'+
    '<div class="legend" id="curveLegend" style="margin:8px 0"></div>'+chartArea('polarChart')+
    '<p class="muted smallprint">'+rows.length+' operating points · '+flagCount+' flagged. Select a point to inspect it. Missing drag indicates an unavailable estimate.</p></div>'+
    '<div class="card pad"><div class="row"><h2>Operating points</h2><button class="primary" id="usePoint" disabled>Open point in analysis</button></div><div id="polarInfo" style="margin:9px 0"></div><div id="polarTable" class="studytable tablewrap"></div></div>';
  $('trace').onchange=()=>{polarY=$('trace').value;paintPolar()};
  $('pinCurve').onclick=()=>{reference=reference?null:polar;polarBody()};
  $('polarTable').innerHTML=table([variables[key],'α (°)','CL','CD est.','L/D','Cm','Cp,min','Status'],rows.map((d,i)=>
    tr([fmt(d.x,key==='n'?0:3),fmt(d.alpha,3),fmt(d.cl,5),fmt(d.cd,6),fmt(d.ld,1),fmt(d.cm,5),fmt(d.cpmin),'<span style="color:'+grade(d)+'">'+statusText(d)+'</span>'],'data-index="'+i+'" tabindex="0"')).join(''));
  all('[data-index]').forEach(el=>{el.onclick=()=>polarSelect(+el.dataset.index);el.onkeydown=e=>{if(e.key==='Enter')el.click()}});
  $('usePoint').onclick=()=>guard(()=>{
    const d=rows[polarIdx];const z=key==='cl'?{...base,alpha:d.alpha}:S.setParam(base,o.k,key,d.x);
    apply(z,true);
  });
  paintPolar();if(polarIdx>=0&&polarIdx<rows.length)polarSelect(polarIdx);
}
function polarSelect(i){
  const d=polar.rows[i];polarIdx=i;
  all('[data-index]').forEach(el=>el.classList.toggle('chosen',+el.dataset.index===i));
  $('usePoint').disabled=!!d.error;
  $('polarInfo').innerHTML='<div class="'+(d.warn?'bad':d.flags.length?'warn':'info')+'"><b>'+variables[polar.o.key]+' '+fmt(d.x)+' &nbsp; · &nbsp; CL '+fmt(d.cl,4)+'</b> '+esc(d.flags.join(' '))+' '+esc(d.notes.join(' '))+'</div>';
  paintPolar();
}
function paintPolar(){
  const drag=polarY==='drag',key=polar.o.key,arr=[];
  function add(p,col,label){
    arr.push({col,label,dash:p===reference&&p!==polar,dots:true,data:p.rows.map((d,i)=>({x:drag?d.cd:d.x,y:d[drag?'cl':polarY],idx:label==='Current'?i:null,note:statusText(d),mark:label!=='Current'?null:polarIdx===i?'#102542':d.warn?'#c23833':d.flags.length?'#e99433':null}))});
  }
  if(reference&&(reference.o.key===key||drag))add(reference,'#8c9eb6','Pinned');
  add(polar,'#1d60eb','Current');
  $('curveLegend').innerHTML=arr.map(s=>swatch(s.label,s.col,s.dash)).join('')+swatch('Caution','#e99433')+swatch('Outside model','#c23833')+(reference&&arr.length<2?'Baseline uses a different variable.':'');
  lineChart('polarChart',arr,{x:drag?'CD (est.)':variables[key],y:drag?'CL':traces[polarY].split(' · ').at(-1),onClick:polarSelect,digits:6});
}
const objectives={cl:'Highest CL',ld:'Highest L/D',cd:'Lowest estimated CD',moment:'Smallest |Cm|',cpmin:'Least suction peak'};
function designView(){
  if(c.elements.length===1)design='inv';
  $('design').innerHTML='<div class="row viewhead"><h1>Design</h1><div class="seg"><button id="desRig" class="'+(design==='rig'?'active':'')+'" '+(c.elements.length<2?'disabled':'')+'>Rigging study</button><button id="desInv" class="'+(design==='inv'?'active':'')+'">Pressure matching</button></div></div><div id="desBody" style="display:contents"></div>';
  $('desRig').onclick=()=>{design='rig';designView()};$('desInv').onclick=()=>{design='inv';designView()};
  if(design==='rig')rigView();else inverseView();
}
function rigView(){
  const o=study?.o,k=o?.k??(active>=0?active:c.elements.length-1),a=c.elements[k].angle,d=S.getPair(c,k);
  const g0=raw(Math.max(.1,d.gap*100-1.5),2);
  $('desBody').innerHTML='<div class="card pad"><h2>Gap and deflection</h2><p class="prose">Compare element positions at fixed overlap and α = '+fmt(c.alpha,2)+'°. Gaps and overlaps are percentages of the common reference chord.</p>'+
    '<div class="forms">'+select('moveEl','Moving element',elementOptions(),k)+select('anchorEl','Reference',elementOptions().filter(t=>t[0]!==k),o?.j??d.other)+select('objective','Objective',Object.entries(objectives),o?.objective||'cl')+'</div>'+
    '<div class="forms">'+num('first','First angle (°)',o?.first??raw(Math.max(-85,a-8),2),-85,85)+num('last','Last angle (°)',o?.last??raw(Math.min(85,a+8),2),-85,85)+num('g0','Min gap (%)',o?.g0??g0,.02,50)+num('g1','Max gap (%)',o?.g1??raw(g0+3,2),.02,50)+num('ov','Overlap (%)',o?.overlap??raw(d.overlap*100,3),-100,100)+select('samples','Grid',[[3,'3 × 3'],[5,'5 × 5'],[7,'7 × 7'],[9,'9 × 9'],[11,'11 × 11']],o?.count??5)+'</div>'+
    '<div class="row"><div class="smallprint muted">Each cell solves the full assembly. Rankings exclude failed cases and strong separation flags.</div><button id="runStudy" class="primary">'+icon('play',16)+'Run study</button></div></div><div id="studyResult" class="card pad"></div>';
  $('moveEl').onchange=()=>{
    const t=+$('moveEl').value,e=c.elements[t],d=S.getPair(c,t);
    $('anchorEl').innerHTML=opt(elementOptions().filter(v=>v[0]!==t),d.other);
    $('first').value=raw(Math.max(-85,e.angle-8),2);$('last').value=raw(Math.min(85,e.angle+8),2);$('ov').value=raw(100*d.overlap,3);
    $('g0').value=raw(Math.max(.1,d.gap*100-1.5),2);$('g1').value=raw(+$('g0').value+3,2);
  };
  $('runStudy').onclick=()=>guard(()=>{
    const obj={k:+$('moveEl').value,j:+$('anchorEl').value,first:numVal('first'),last:numVal('last'),g0:numVal('g0'),g1:numVal('g1'),overlap:numVal('ov'),count:+$('samples').value,objective:$('objective').value};
    compute('rigStudy',obj,d=>{study=d;selected=study.best>=0?study.best:study.rows.findIndex(t=>!t.error);if(tab==='design'&&design==='rig')rigView()});
  });
  if(!study){$('studyResult').innerHTML='<h2>Reading the map</h2><p class="prose">Columns vary the gap. Rows vary deflection. Select a result to see its aerodynamic coefficients and warnings before applying it.</p><div class="warn">Lift comes from pressure integration. The study cannot determine stall. Check the local flow and refine the panels before using a candidate.</div>';return}
  const vals=study.rows.map(t=>t.value).filter(Number.isFinite),lo=Math.min(...vals),hi=Math.max(...vals),n=o.count;
  let map='<span>° / % c</span>'+study.rows.slice(0,n).map(p=>'<span>'+fmt(p.gap,2)+'</span>').join('');
  study.rows.forEach((p,i)=>{
    if(i%n===0)map+='<span>'+fmt(p.angle,1)+'°</span>';
    const u=(p.value-lo)/(hi-lo||1),v=['cd','moment'].includes(o.objective)?1-u:u;
    const bg=p.error?'#d6dfea':p.warn||!Number.isFinite(p.value)?'#677892':'hsl('+(222-49*v)+' 71% '+(43-15*v)+'%)';
    map+='<button class="'+(selected===i?'sel':'')+'" data-cell="'+i+'" title="'+esc(p.flags.join(' ')||'Select case')+'" style="background:'+bg+'">'+fmt(p.value,o.objective==='cd'?5:3)+(p.flags.length?' *':'')+'</button>';
  });
  $('studyResult').innerHTML='<div class="row"><h2>'+esc(c.elements[o.k].name)+' · '+objectives[o.objective]+'</h2><button id="studyExport" class="outline">'+icon('download')+'CSV</button></div><p class="prose">Deflection (rows) and minimum gap (columns). Teal indicates a better value. Grey cells are excluded. An asterisk marks a warning.</p><div class="tablewrap" style="padding:4px"><div class="map" style="grid-template-columns:70px repeat('+n+',minmax(56px,1fr))">'+map+'</div></div><div id="candidate"></div>';
  $('studyExport').onclick=studyCSV;
  all('[data-cell]').forEach(el=>el.onclick=()=>showCandidate(+el.dataset.cell));
  if(selected>=0)showCandidate(selected);else $('candidate').innerHTML='<p class="warn">No valid placements in this region. Change the range or the overlap.</p>';
}
function showCandidate(i){
  selected=i;const p=study.rows[i],o=study.o;
  all('[data-cell]').forEach(el=>el.classList.toggle('sel',+el.dataset.cell===i));
  $('candidate').innerHTML='<hr><div class="row"><h3>'+(study.best===i?'Best eligible sample':'Selected sample')+' · '+fmt(p.angle,2)+'° · '+fmt(p.gap,2)+'% gap</h3><button id="accept" class="primary" '+(p.error?'disabled':'')+'>Apply geometry</button></div>'+
    '<p class="prose">CL '+fmt(p.cl,4)+' &nbsp; · &nbsp; CD est. '+fmt(p.cd,5)+' &nbsp; · &nbsp; L/D '+fmt(p.ld,2)+' &nbsp; · &nbsp; Cm '+fmt(p.cm,4)+'</p>'+
    (p.flags.length?'<div class="warn">'+esc(p.flags.join(' '))+'</div>':'')+
    '<div class="row"><p class="smallprint muted">'+(study.best<0?'No eligible sample for this objective.':'Attached-flow ranking on this grid only.')+'</p>'+(study.best>=0&&study.best!==i?'<button class="text" id="best">Select best sample</button>':'')+'</div>';
  if($('best'))$('best').onclick=()=>showCandidate(study.best);
  $('accept').onclick=()=>{let z=copy(study.c);z.elements[o.k]=p.element;pin=r;apply(z)};
}
function inverseView(){
  const o=inv?.o,k=o?.k??(active>=0?active:Math.max(0,c.elements.findIndex(e=>e.name==='Main')));
  $('desBody').innerHTML='<div class="card pad"><h2>Pressure matching</h2><p class="prose">Set target pressure coefficients for a surface at the current angle of attack. The solver fits five bounded Hicks-Henne shape modes while keeping all elements in the flow solution.</p>'+
    '<div class="forms">'+select('invK','Element',elementOptions(),k)+select('invSide','Surface',[['U','Upper'],['L','Lower']],o?.side??'U')+num('invLimit','Mode limit (% local c)',o?o.limit*100:1,.05,3)+'</div>'+
    '<div class="row"><label for="targets">Local x/c and target Cp, one pair per line</label><button id="currentTargets" class="text">Read current Cp</button></div><textarea rows="7" id="targets" spellcheck="false"></textarea>'+
    '<div class="row"><p class="smallprint muted">Use 2 to 60 stations between 0.02 and 0.98. Edit the second column to set a target.</p><button class="primary" id="match">'+icon('play',16)+'Fit shape</button></div></div><div id="invResult" class="card pad"></div>';
  function load(){
    if(!r){$('targets').value='';$('invResult').textContent='Run the current geometry in Analysis first.';return}
    $('targets').value=[.08,.15,.25,.4,.55,.7,.85,.93].map(x=>x.toFixed(3)+'   '+S.valueAt(r,+$('invK').value,$('invSide').value,x).toFixed(5)).join('\n');
  }
  $('currentTargets').onclick=load;$('invK').onchange=load;$('invSide').onchange=load;
  if(o)$('targets').value=o.targets.map(t=>t.join('   ')).join('\n');else load();
  $('match').onclick=()=>guard(()=>{
    const targets=$('targets').value.trim().split(/\n+/).map(l=>l.trim().split(/[\s,;]+/).map(Number)).sort((a,b)=>a[0]-b[0]);
    const params={targets,k:+$('invK').value,side:$('invSide').value,limit:numVal('invLimit')/100};
    compute('inverse',params,d=>{inv=d;if(tab==='design'&&design==='inv')inverseView()});
  });
  if(inv){
    const b=inv.best;
    $('invResult').innerHTML='<div class="row"><h2>RMS pressure error &nbsp; '+fmt(inv.zero.rms,6)+' to '+fmt(b.rms,6)+'</h2><button id="acceptShape" class="primary" '+(inv.zero.rms-b.rms<1e-7?'disabled':'')+'>Apply shape</button></div>'+
      '<div class="legend">'+swatch('Initial','#96a7be')+swatch('Target','#dc7327')+swatch('Fit','#1a64ed')+'</div>'+chartArea('matchChart')+
      '<p class="prose">Fitted CL '+fmt(b.r.cl,4)+' · Cm '+fmt(b.r.cm,4)+' · '+(inv.history.length-1)+' iterations. Applying the shape pins the original analysis.</p>'+(b.r.flags.length?'<p class="warn">'+esc(b.r.flags.join(' '))+'</p>':'')+
      (inv.zero.rms-b.rms<1e-7?'<p class="info">No measurable improvement. Change the target pressures or limits.</p>':'');
    const set=(ys,col,label,dash)=>({col,label,dots:true,dash,data:ys.map((y,i)=>({x:o.targets[i][0],y}))});
    lineChart('matchChart',[set(inv.zero.samples,'#96a7be','Initial'),set(b.samples,'#1a64ed','Fit'),set(o.targets.map(t=>t[1]),'#dc7327','Target',true)],{x:'Local x/c',flip:true});
    $('acceptShape').onclick=()=>{pin=r;apply(b.z)};
  }else if(r)$('invResult').innerHTML='<h2>Starting pressures</h2><p class="prose">The initial table comes from the selected surface. For a first trial, change Cp at x/c = 0.40 by −0.05 and choose Fit shape. The fit stays separate until you apply it.</p>';
}
