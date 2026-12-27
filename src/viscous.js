// Independent multi-Reynolds-number study. A selection always refers to an
// absolute row in the worker response, even when the visible curve changes.
let visSaved=null,visStudy=null,visIdx=0,visElement=0,visQuantity='drag',visEvent='transition';
const visPalette=['#205ad9','#008882','#a350ad','#dc621e','#4a7827'];
const visTraces={drag:['Drag polar','CL'],cl:['Lift','CL'],cd:['Profile drag','CD est.'],ld:['Lift / drag','L/D'],cm:['Moment','Cm'],cdF:['Friction integral','CD,f'],cpmin:['Minimum pressure','Cp,min']};
const branchName=s=>s==='U'?'Upper':'Lower';
const visLabel=g=>raw(g.re/1e6,6)+' M · '+(g.tripped?'Trips':'Free');
function resetViscous(){
  visSaved=null;visStudy=null;visIdx=0;visEvent='transition';$('viscous').replaceChildren();
}
function viscousCSV(){if(visStudy)csv('MultiElementAirfoil_viscous_polars',S.viscousTable(visStudy))}
function viscousView(auto=true){
  if($('vSetup')){
    if(visStudy)visResults();
    return;
  }
  const re=c.re/1e6,values=[...new Set([re/2,re,re*2].filter(x=>x>=.01&&x<=100).map(v=>raw(v,6)))];
  const tripped=c.elements.some(e=>e.tripU<1||e.tripL<1);
  visElement=c.elements.reduce((best,e,k)=>e.chord>c.elements[best].chord?k:best,0);
  $('viscous').innerHTML='<div class="row viewhead"><h1>Viscous polars</h1><button class="outline" id="vExport" disabled>'+icon('download')+'Export CSV</button></div>'+
    '<div class="card pad" id="vSetup"><div class="vGrid">'+
    '<label>Reynolds numbers (M)<input type="text" id="vRe" value="'+values.join(', ')+'" maxlength="90" aria-describedby="vHint"></label>'+
    '<div class="vAngles">'+num('vFrom','α from (°)',-2,-30,30)+num('vTo','To (°)',10,-30,30)+num('vStep','Step (°)',1,.01,60)+'</div>'+
    select('vMode','Surface trips',[['natural','Free transition'],['tripped','Prescribed trips'],['both','Compare both']],tripped?'both':'natural')+
    select('vModel','Transition model',[['en','Simplified e^N'],['michel','Michel']],c.transition||'en')+
    num('vCrit','Ncrit',c.ncrit??9,1,18)+
    select('vFeedback','Displacement',[['iter','Iterative'],['one','One-way']],c.coupled===false?'one':'iter')+
    num('vLimit','Iteration limit',c.maxIter??32,2,100,1)+'</div>'+
    '<div id="vTrips" hidden><div class="vTripGrid">'+c.elements.map((e,k)=>
      '<div><b>'+esc(e.name)+'</b><div class="formgrid">'+num('vU'+k,'Upper x/c',tripped?e.tripU:.05,0,1)+num('vL'+k,'Lower x/c',tripped?e.tripL:.05,0,1)+'</div></div>').join('')+
      '</div><div class="smallprint muted">Use 1 for a free surface. Earlier natural or separation triggers take precedence. The trip uses the first matching panel on each element.</div></div>'+
    '<div class="row vRunRow"><div id="vHint" class="muted smallprint">Up to five Re values in millions. This sweep uses its own settings with Mach '+fmt(c.mach,3)+' and '+c.n+' panels per element.</div>'+
    '<button id="vRun" class="primary">'+icon('play',16)+'Run viscous polars</button></div></div><div id="vBody"></div>';
  if(visSaved){
    const a=visSaved;
    $('vFrom').value=a.start;$('vTo').value=a.end;$('vStep').value=a.step;
    $('vRe').value=a.re.map(v=>v/1e6).join(', ');
    $('vMode').value=a.mode;$('vModel').value=a.transition;$('vCrit').value=a.ncrit;
    $('vFeedback').value=a.coupled?'iter':'one';$('vLimit').value=a.maxIter??32;
    if(a.mode!=='natural')a.trips.forEach((t,k)=>{$('vU'+k).value=t.U;$('vL'+k).value=t.L});
  }
  function sync(){
    $('vTrips').hidden=$('vMode').value==='natural';
    $('vCrit').disabled=$('vModel').value!=='en';
    $('vLimit').disabled=$('vFeedback').value==='one';
  }
  function empty(){
    $('vExport').disabled=true;
    $('vBody').innerHTML='<div class="card pad"><h2>'+icon('chart')+'Compare transition and drag</h2><p class="prose">Run a sweep to plot lift, profile drag and transition across Reynolds numbers. Choose <b>Compare both</b> to overlay free and tripped polars for the same geometry.</p><p class="muted smallprint">Iterative mode feeds back displacement thickness. One-way mode holds the pressure field fixed. Both modes estimate attached flow and flag possible separation.</p></div>';
  }
  sync();empty();
  $('vSetup').oninput=()=>{
    visSaved=null;sync();
    if(task==='viscousPolar'){abort();msg('')}
    if(visStudy){visStudy=null;empty()}
  };
  $('vExport').onclick=viscousCSV;
  $('vRun').onclick=()=>guard(()=>{
    const o=visInputs();
    S.viscousPlan(c,o);
    runStudy(o);
  });
  function runStudy(o){
    compute('viscousPolar',o,d=>{
      visSaved=d.o;
      visStudy=d;
      let score=Infinity;
      for(const a of d.rows){
        const v=(a.cd!=null?0:a.solved?100:1000)+Math.abs(a.alpha-d.c.alpha)+Math.abs(Math.log(a.re/d.c.re))+(a.tripped?0.01:0);
        if(v<score){visIdx=a.idx;score=v}
      }
      if(tab==='viscous')visResults();
    });
  }
  if(auto&&!visSaved&&!task&&$('live').checked&&c.elements.length*c.n<=400)$('vRun').click();
}
function visInputs(){
    const mode=$('vMode').value,transition=$('vModel').value,coupled=$('vFeedback').value==='iter';
    return {start:numVal('vFrom'),end:numVal('vTo'),step:numVal('vStep'),mode,transition,coupled,
      re:$('vRe').value.trim().split(/[,;\s]+/).map(t=>+t*1e6),
      trips:mode==='natural'?[]:c.elements.map((e,k)=>({U:numVal('vU'+k),L:numVal('vL'+k)})),
      ncrit:transition==='en'?numVal('vCrit'):9,maxIter:coupled?numVal('vLimit'):32};
}
function visResults(){
  const {rows,groups,c:base}=visStudy;
  const good=rows.filter(d=>d.cd!=null).length,failed=rows.filter(d=>!d.solved).length;
  $('vExport').disabled=false;
  $('vBody').innerHTML='<div class="row vSummary"><span><b>'+good+' / '+rows.length+'</b> drag estimates'+
    (failed?' &nbsp; · &nbsp; '+failed+' unsolved':'')+(rows.length-good-failed?' &nbsp; · &nbsp; '+(rows.length-good-failed)+' early separation':'')+
    '</span><span>Choose a point in either plot or the table to inspect it.</span></div>'+
    '<div class="vCharts"><div class="card pad"><div class="row"><h2>Performance</h2><select aria-label="Performance curve" id="vTrace">'+
    opt(Object.entries(visTraces).map(([k,v])=>[k,v[0]]),visQuantity)+'</select></div><div class="legend vKeys">'+
    groups.map(g=>swatch(visLabel(g),visPalette[g.k],g.tripped)).join('')+'</div>'+chartArea('vPerformance')+'</div>'+
    '<div class="card pad"><div class="row"><h2>Surface events</h2><select aria-label="Element for surface events" id="vElement">'+opt(base.elements.map((e,k)=>[k,e.name]),visElement)+'</select></div>'+
    '<div class="row vKeys"><div class="legend">'+swatch('Upper','#1261df')+swatch('Lower','#008981',true)+'</div>'+
    '<select aria-label="Surface event" id="vEvent">'+opt([['transition','Transition'],['lamSep','Laminar separation'],['sep','Turbulent separation']],visEvent)+'</select></div>'+
    chartArea('vStations')+'</div></div>'+
    '<div id="vDetails" class="card pad"><div class="row"><h2>Operating point</h2><div class="row"><select id="vGroup" aria-label="Curve to inspect">'+opt(groups.map((g,i)=>[i,visLabel(g)]),rows[visIdx].group)+'</select>'+
    '<select id="vAngle" aria-label="Angle to inspect"></select><button class="outline" id="vOpen">'+icon('flow',16)+'Open in Analysis</button></div></div>'+
    '<div id="vPoint"></div></div><div class="card pad"><div class="row"><h2 id="vListTitle"></h2><span class="muted smallprint">Local chord positions</span></div><div class="studytable tablewrap" id="vTable"></div>'+
    '<p class="prose">Gaps indicate missing estimates. Unsolved rows retain diagnostic events from the last iterate when available. Laminar separation triggers an immediate switch to turbulent flow. Early turbulent separation suppresses drag. These indicators cannot predict stall or maximum lift.</p></div>';
  $('vGroup').onchange=()=>visSelect(rows.find(d=>d.group===+$('vGroup').value&&d.alpha===rows[visIdx].alpha).idx);
  $('vAngle').onchange=()=>visSelect(+$('vAngle').value);
  $('vElement').onchange=()=>{visElement=+$('vElement').value;visSelect(visIdx)};
  $('vEvent').onchange=()=>{visEvent=$('vEvent').value;visPlots()};
  $('vTrace').onchange=()=>{visQuantity=$('vTrace').value;visPlots()};
  $('vOpen').onclick=()=>{
    const z=S.viscousConfig(base,visStudy.o,rows[visIdx]);
    apply(z,false,true);choosePlot('bl');
    if(window.innerWidth<=810)window.scrollTo(0,0);
  };
  visSelect(visIdx);
}
function visPlots(){
  const {groups,rows}=visStudy,group=rows[visIdx].group;
  const drag=visQuantity==='drag',small=['cd','cdF'].includes(visQuantity);
  const msgFor=d=>'α '+fmt(d.alpha,2)+'° · '+visLabel(groups[d.group])+' · '+statusText(d);
  const marker=d=>({idx:d.idx,note:msgFor(d),selected:d.idx===visIdx,mark:d.idx===visIdx?'#102542':d.warn?'#be3528':null});
  const curves=groups.map((g,k)=>({col:visPalette[g.k],dots:true,dash:g.tripped,label:visLabel(g),width:k===group?2.7:1.7,
    data:rows.filter(d=>d.group===k).map(d=>({x:drag?d.cd:d.alpha,y:d.solved&&d.cd!=null?d[drag?'cl':visQuantity]:null,...marker(d)}))}));
  lineChart('vPerformance',curves,{x:drag?'CD (est.)':'α (°)',y:visTraces[visQuantity][1],xdigits:drag?6:2,digits:small?6:4,wideY:small,wideX:drag,onClick:visSelect});
  const shown=rows.filter(d=>d.group===group),angles=shown.map(d=>d.alpha);
  const events=['U','L'].map(s=>({col:s==='U'?'#1261df':'#008981',dots:true,dash:s==='L',label:branchName(s)+' · '+visLabel(groups[group]),
    data:shown.map(d=>{
      const b=d.parts?.[visElement].bl?.[s];
      return {x:d.alpha,y:d.solved?b?.[visEvent]?.x:null,...marker(d),note:'α '+fmt(d.alpha,2)+'° · '+(visEvent==='transition'?b?.transition?.why:statusText(d))};
    })}));
  lineChart('vStations',events,{x:'α (°)  ·  '+visLabel(groups[group]),y:'Local x/c',ymin:0,ymax:1,xmin:Math.min(...angles),xmax:Math.max(...angles),digits:4,onClick:visSelect,
    empty:visEvent==='transition'?'No transition found for this selection.':'No separation event in solved points.'});
}
function visSelect(i){
  const {rows,groups,c:base}=visStudy,d=rows[i],p=base.elements[visElement];
  visIdx=i;
  $('vGroup').value=d.group;
  const shown=rows.filter(q=>q.group===d.group);
  $('vAngle').innerHTML=opt(shown.map(q=>[q.idx,'α '+raw(q.alpha,6)+'°']),i);
  $('vOpen').disabled=!!d.error;
  $('vListTitle').textContent=p.name+' · '+visLabel(groups[d.group]);
  const prev=$('vTable').scrollTop;
  $('vTable').innerHTML=table(['α (°)','CL','CD est.','L/D','Cm','Tr U','Tr L','Lam. sep U','Lam. sep L','Turb. sep U','Turb. sep L','Status'],shown.map(q=>{
    const b=q.parts?.[visElement].bl;
    const events=['transition','lamSep','sep'].flatMap(key=>['U','L'].map(s=>fmt(b?.[s][key]?.x)));
    return tr([fmt(q.alpha,2),fmt(q.solved?q.cl:null,4),fmt(q.cd,5),fmt(q.ld,1),fmt(q.solved?q.cm:null,4),...events,
      '<span class="'+(q.warn?'red':q.flags.length?'vAmber':'')+'">'+(!q.solved&&!q.error&&!q.reason?'Outside model':q.solved&&q.cd==null?'No drag':statusText(q))+'</span>'],
      'tabindex="0" data-vpoint="'+q.idx+'" class="'+(q.idx===i?'chosen':'')+'"');
  }).join(''));
  $('vTable').scrollTop=prev;
  all('[data-vpoint]').forEach(el=>{
    el.onclick=()=>visSelect(+el.dataset.vpoint);
    el.onkeydown=e=>{if(e.key==='Enter'){el.click();document.querySelector('tr.chosen[data-vpoint]').focus()}};
  });
  const metrics=[['CL',fmt(d.solved?d.cl:null,4)],['CD est.',fmt(d.cd,5)],['L/D',fmt(d.ld,1)],['Cm',fmt(d.solved?d.cm:null,4)],
    ['CD,f',fmt(d.solved?d.cdF:null,5)],['Iterations',d.iterations??(visStudy.o.coupled?'–':'One-way')],['Residual',d.defect?.toExponential(1)??'–']];
  $('vPoint').innerHTML='<div class="vMetrics">'+metrics.map(([key,v])=>'<div><span>'+key+'</span><b>'+v+'</b></div>').join('')+'</div>'+
    (d.flags.length?'<div class="'+(d.warn?'bad':'warn')+'">'+esc(d.flags.join(' '))+'</div>':'')+
    (d.parts?visBranches(d):'');
  visPlots();
}
function visBranches(d){
  let rows='';
  for(const [k,p] of d.parts.entries())for(const s of ['U','L']){
    const b=p.bl?.[s],t=b?.transition;
    // The bar represents x/c, not distance travelled along a streamline.
    const end=100*F.clamp(b?.sep?.x??b?.end??0,0,1),trX=Math.min(100*F.clamp(t?.x??1,0,1),end);
    const bar=b?'<div class="vTrack" style="--tr:'+trX+'%;--end:'+end+'%;--tail:'+(b.sep?'#d7513c':'#dfe7f0')+'"></div>':'–';
    rows+=tr([tag(p,k),branchName(s),bar,fmt(t?.x),esc(!b?'Unavailable':t?.why||'None'),fmt(b?.amp,2),fmt(b?.lamSep?.x),fmt(b?.sep?.x),fmt(d.solved?b?.drag:null,6)],'class="'+(visElement===k?'vFocus':'')+'"');
  }
  return '<div class="legend vKeys">'+swatch('Laminar','#18a99e')+swatch('Turbulent','#366ce0')+swatch('Separated','#d7513c')+swatch('Unresolved','#dfe7f0')+'</div>'+
    table(['Element','Surface','Local x/c · 0 to 1','Transition','Trigger','Final N','Lam. sep.','Turb. sep.','Branch CD'],rows)+
    '<div class="smallprint muted vFoot">Stations use local chord. The bars show approximate chordwise regimes. Final N is the amplification at the last laminar calculation. The residual is the maximum change in source strength before relaxation.</div>';
}
