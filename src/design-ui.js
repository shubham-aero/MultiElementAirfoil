// Design studies are separate from the Analysis case until a candidate is applied.
const D=Designer,dsModes={inverse:'Inverse design',optimise:'Geometry optimisation',rig:'Rigging study'};
let dsDraft={},dsStudies={},dsBackup=null,dsCurve=0,dsTrial=0,dsPoint=0,dsPlot='history',dsImported='',dsInvalid=false;
const dsJob=t=>t==='designRun'||t==='readTargets'||t==='designCheck';
const dsOpt=()=>dsDraft[design],dsStudy=()=>dsStudies[design];
const dsName=k=>esc(c.elements[k].name);
const dsRound=x=>+x.toFixed(6);
const dsText=rows=>rows.map(a=>a.map(dsRound).join('   ')).join('\n');
const dsSide=s=>s==='U'?'Upper':'Lower';
const dsColours=['#175bdd','#008883','#c46217','#914abb'];
const dsPoints=o=>o.points.map((p,i)=>[i,'P'+(i+1)+' · '+(p.mode==='alpha'?'α '+fmt(p.value,2)+'°':'CL '+fmt(p.value))+' · M '+fmt(p.mach)]);
function dsNewCurve(k,side,point){
  return {k,side,point,rows:[.05,.1,.18,.26,.35,.45,.55,.65,.78,.89,.95].map(x=>[x,0,1])};
}
function dsReset(keepInputs=false){
  dsBackup=null;$('dsRestore').hidden=true;
  if(!keepInputs){dsDraft={};dsCurve=0;dsImported=''}
  else if(dsDraft.inverse)dsImported='Targets retained. Use Read current Cp to reset the active curve.';
  dsStudies={};dsTrial=0;dsPoint=0;dsInvalid=false;
}
function dsClear(){
  if(dsJob(task)){abort();msg('Design inputs changed. Calculation cancelled.')}
  else if(!task)msg('');
  if(dsStudy()){delete dsStudies[design];if($('dsResult'))$('dsResult').innerHTML=''}
}
function dsBusy(busy){
  if(!$('dsRun'))return;
  $('dsRun').disabled=busy;
  if($('dsCheck'))$('dsCheck').disabled=busy;
  $('dsRun').innerHTML=busy?'Computing…':icon('play',16)+(design==='inverse'?'Fit geometry':'Optimise geometry');
  $('dsBar').hidden=!busy;
  if(busy)$('dsBar').value=0;
}
function dsProgress(d){
  const h=d.detail;
  if(!$('dsBar'))return;
  $('dsBar').value=d.progress;
  const name=task==='designCheck'?'Resolution check '+((h?.index??0)+1)+' / 2':task==='designRun'?'Trial '+((h?.index??0)+1)+' of '+d.total:'Reading target pressures';
  const status=name+(h?.step!=null?' · Euler point '+(h.point+1)+' · Step '+h.step:'')+
    (Number.isFinite(h?.best)?' · Best '+fmt(h.best,6):'');
  if($('cancel'))$('notice').firstElementChild.textContent=status;
  else msg(status,'info',true);
}
function dsInputs(){
  if(dsInvalid)throw Error('Correct the pressure station table before proceeding.');
  const o=dsOpt();D.validate(c,o);return copy(o);
}
function dsField(id,ref,key,kind='number',rerender=false,fn=null){
  const input=$(id);
  input[kind==='number'||kind==='optional'?'oninput':'onchange']=()=>{
    dsClear();
    const v=kind==='text'?input.value:kind==='int'?+input.value:kind==='optional'&&input.value===''?null:input.valueAsNumber;
    ref[key]=v;
    if(fn)fn(v);
    if(rerender)dsRender();
  };
}
function dsNumber(id,label,x,min,max,step='any'){
  return num(id,label,Number.isFinite(x)?x:'',min,max,step);
}
function dsAutofill(){
  if(design!=='inverse'||!dsDraft.inverse||dsDraft.inverse.targets.length||!r||dirty)return;
  const o=dsOpt(),k=D.main(c),t=dsNewCurve(k,'U',0);
  for(const a of t.rows)a[1]=S.valueAt(r,k,t.side,a[0]);
  o.targets=[t];dsExample(t);dsRender();
}
function dsExample(t){
  for(const a of t.rows)a[1]=dsRound(a[1]-.08*Math.exp(-((a[0]-.4)**2)/.043));
  dsImported='Example target · Extra suction centred at x/c 0.40';
}
function designView(){
  if(c.elements.length===1&&design==='rig')design='inverse';
  document.body.classList.toggle('dsActive',design!=='rig');
  $('design').innerHTML='<div class="row viewhead dsHead"><h1>Design</h1><div class="seg">'+
    Object.entries(dsModes).map(([id,name])=>'<button data-design="'+id+'" class="'+(id===design?'active':'')+'" '+(id==='rig'&&c.elements.length<2?'disabled':'')+'>'+name+'</button>').join('')+
    '</div></div><div id="desBody" style="display:contents"></div>';
  all('[data-design]').forEach(b=>b.onclick=()=>guard(()=>{
    if(design===b.dataset.design)return;
    if(dsJob(task)||task==='rigStudy'){abort();msg('')}
    if(dsInvalid)throw Error('Correct the target stations or read the current Cp before switching studies.');
    design=b.dataset.design;designView();
  }));
  if(design==='rig'){rigView();return}
  if(!dsOpt())dsDraft[design]=D.defaults(c,design);
  dsTrial=dsStudy()?Math.max(0,dsStudy().best):0;dsPoint=0;
  if(design==='inverse'&&!dsOpt().targets.length){
    dsCurve=0;
    if(r&&!dirty){dsAutofill();return}
    if(!task){
      const t=dsNewCurve(D.main(c),'U',0);
      dsOpt().targets=[t];dsRender();dsRead(true);return;
    }
  }
  dsRender();
}
function dsRender(){
  const o=dsOpt(),inv=design==='inverse',eu=o.flow==='euler',s=dsStudy();
  const goals=Object.entries(D.objectives).filter(([k])=>!(eu&&k==='ld')).map(([k,v])=>[k,k==='cd'&&eu?'Minimise pressure drag':v]);
  const wasOpen=$('dsLimits')?.open;
  $('desBody').innerHTML='<div class="card dsPad"><div class="dsSetup">'+
    select('dsFlow','Flow model',[['panel',c.viscous?'Viscous panels':'Inviscid panels'],['euler','Transonic Euler']],o.flow)+
    (!inv?select('dsObjective','Objective',goals,o.objective)+(o.objective==='target'?dsNumber('dsTargetCL','Target CL',o.targetCL,-6,6):''):'')+
    (eu?select('dsMesh','Mesh',txLevels.map((t,i)=>[i,t]),o.level)+dsNumber('dsSteps','Step limit',o.steps,100,8000,1):'')+
    dsNumber('dsBudget','Trial budget',o.budget,4,250,1)+'<button class="primary" id="dsRun"></button></div>'+
    '<progress max="1" value="0" id="dsBar" hidden></progress><div id="dsConditions"></div>'+
    '<div class="row dsRow"><button id="dsAddPoint" class="text" '+(o.points.length>=4?'disabled':'')+'>'+icon('plus',15)+'Operating point</button>'+
    '<span class="muted smallprint">'+(eu?'Each trial runs a full Euler solve per point. Pressure drag excludes friction.':
      c.n+' panels per element · '+(c.viscous?(c.coupled?'Iterative displacement':'One-way boundary layers'):'Inviscid')+' · '+(inv?'Weighted Cp RMS':'Weighted mean objective'))+'</span></div></div>'+
    '<div id="dsResult"></div>'+(inv?'<div class="card dsPad" id="dsTarget"></div>':'')+
    '<div class="card dsPad" id="dsVars"></div><details class="card dsPad" id="dsLimits" '+(wasOpen?'open':'')+'><summary>Geometry and aerodynamic constraints</summary><div id="dsBounds"></div></details>'+
    '<p class="smallprint muted">This local search compares sampled geometries. Inspect solver warnings and repeat promising designs at finer resolution. The model does not establish maximum lift or stall.</p>';
  dsField('dsFlow',o,'flow','text',true,v=>{
    if(v==='euler'){
      if(o.objective==='ld')o.objective='cd';
      o.points.forEach(p=>{p.value=p.mode==='alpha'?F.clamp(p.value,-15,15):0;p.mode='alpha';if(p.mach<.35)p.mach=c.elements.length>1?.64:.78});
      o.budget=Math.min(o.budget,12);
    }else o.points.forEach(p=>{if(p.mach>.6)p.mach=c.mach});
    if(inv)dsImported='Targets retained. Check Cp against the new flow conditions.';
  });
  if(!inv)dsField('dsObjective',o,'objective','text',true);
  if($('dsTargetCL'))dsField('dsTargetCL',o,'targetCL');
  if(eu){dsField('dsMesh',o,'level','int');dsField('dsSteps',o,'steps')}
  dsField('dsBudget',o,'budget');
  $('dsConditions').innerHTML=o.points.map((p,i)=>'<div class="dsCondition"><b>P'+(i+1)+'</b>'+
    (eu?'':select('dsMode'+i,'Control',[['alpha','Fixed α'],['cl','Target CL']],p.mode))+
    dsNumber('dsValue'+i,p.mode==='alpha'?'Angle α (°)':'Target CL',p.value,p.mode==='cl'?-6:eu?-15:-30,p.mode==='cl'?6:eu?15:30)+
    dsNumber('dsMach'+i,'Mach',p.mach,eu?.35:0,eu?.95:.6)+
    (eu?'':dsNumber('dsRe'+i,'Re (millions)',p.re/1e6,.01,100))+
    dsNumber('dsWeight'+i,'Weight',p.weight,.001,1000)+
    '<button class="plain" id="dsDelPoint'+i+'" title="Remove point '+(i+1)+'" '+(o.points.length===1?'disabled':'')+'>'+icon('x',16)+'</button></div>').join('');
  o.points.forEach((p,i)=>{
    if(!eu){
      dsField('dsMode'+i,p,'mode','text',true,v=>{p.value=v==='cl'?(r?+r.cl.toFixed(3):1):c.alpha});
      $('dsRe'+i).oninput=()=>{dsClear();p.re=$('dsRe'+i).valueAsNumber*1e6};
    }
    for(const [name,key] of [['Value','value'],['Mach','mach'],['Weight','weight']])dsField('ds'+name+i,p,key,'number',false,()=>{
      if($('dsOp')&&inv&&o.targets[dsCurve])$('dsOp').innerHTML=opt(dsPoints(o),o.targets[dsCurve].point);
    });
    $('dsDelPoint'+i).onclick=()=>guard(()=>{
      if(o.targets.some(t=>t.point===i))throw Error('Reassign or remove curves using this operating point first.');
      dsClear();o.points.splice(i,1);o.targets.forEach(t=>{if(t.point>i)t.point--});dsRender();
    });
  });
  $('dsAddPoint').onclick=()=>{
    dsClear();const p=copy(o.points.at(-1));p.value=dsRound(p.value+(p.mode==='alpha'?1:.1));o.points.push(p);dsRender();
  };
  $('dsRun').onclick=()=>guard(()=>{
    const params=dsInputs();
    dsClear();dsPoint=0;dsPlot=inv?'pressure':'history';
    document.querySelector('main').scrollTop=0;
    compute('designRun',params,(result,ms)=>{
      result.ms=ms;dsStudies[design]=result;dsTrial=Math.max(0,result.best);dsResult();
      $('dsResult').scrollIntoView({block:'start',behavior:'smooth'});
    });
  });
  dsBusy(dsJob(task));
  if(inv)dsTargets();
  dsVariables();dsLimits();
  if(s)dsResult();
}
function dsLimits(){
  const l=dsOpt().limits;
  const fields=[['thickness','Thickness retained (%)',0,100],['area','Section area retained (%)',0,100],
    ...(c.elements.length>1?[['gap','Min. gap (% ref c)',0,50]]:[]),['cl','Min. CL',-6,6],
    ['cd',dsOpt().flow==='euler'?'Max. CD,p':'Max. CD',0,4],['cm','Max. |Cm|',0,10],['cpmin','Min. allowable Cp',-100,0]];
  $('dsBounds').innerHTML='<div class="forms">'+fields.map(([k,t,a,b])=>dsNumber('dsLimit'+k,t,l[k],a,b)).join('')+'</div>'+
    '<p class="smallprint muted">Retain a fraction of each starting section’s local thickness at 1% to 99% chord and its normalised area. Gaps use the common reference chord. Aerodynamic limits apply at every point. Leave them blank to omit.</p>';
  for(const [k] of fields)dsField('dsLimit'+k,l,k,['cl','cd','cm','cpmin'].includes(k)?'optional':'number');
}
function dsRead(example=false){
  guard(()=>{
    const o=dsOpt(),t=o.targets[dsCurve];
    D.validatePoints(c,o);
    dsClear();
    const accept=data=>{
      t.rows=data[0].rows;dsInvalid=false;
      dsImported='Baseline Cp loaded for this curve';
      if(example)dsExample(t);
      dsTargets();
    };
    // Use an already solved matching panel case when it is available.
    const p=o.points[t.point];
    if(r&&!dirty&&o.flow==='panel'&&p.mode==='alpha'&&p.value===r.alpha&&p.mach===r.mach&&p.re===r.re&&!r.warnings.length){
      accept([{rows:t.rows.map(([x,,w])=>[x,S.valueAt(r,t.k,t.side,x),w])}]);return;
    }
    compute('readTargets',{...o,targets:[t]},accept);
  });
}
function dsTargets(){
  const o=dsOpt(),curves=o.targets;
  if(!curves.length){$('dsTarget').innerHTML='<p>Waiting for the baseline pressure distribution.</p>';return}
  dsCurve=Math.min(dsCurve,curves.length-1);
  const t=curves[dsCurve];
  const options=curves.map((a,i)=>[i,'P'+(a.point+1)+' · '+c.elements[a.k].name+' '+dsSide(a.side).toLowerCase()]);
  $('dsTarget').innerHTML='<div class="row dsRow"><h2>'+icon('chart')+'Pressure targets</h2><div class="row dsRow">'+
    '<select aria-label="Active curve" id="dsCurve">'+opt(options,dsCurve)+'</select><button id="dsAddCurve" class="outline" '+(curves.length>=Math.min(o.points.length*c.elements.length*2,12)?'disabled':'')+'>'+icon('plus',15)+'Add curve</button>'+
    '<button class="plain" id="dsDropCurve" title="Delete selected curve" '+(curves.length<=1?'disabled':'')+'>'+icon('x',16)+'</button></div></div>'+
    '<div class="dsTargetGrid"><div><div class="dsTools">'+select('dsEntity','Element',elementOptions(),t.k)+select('dsSide','Surface',[['U','Upper'],['L','Lower']],t.side)+
    select('dsOp','Operating point',dsPoints(o),t.point)+'</div>'+
    '<div class="legend">'+swatch('Target Cp','#dd741c')+'<span>Drag a marker vertically to edit</span></div>'+chartArea('dsEditor')+
    '</div><div class="dsStations"><div class="row"><label for="dsText">x/c &nbsp; · &nbsp; Cp &nbsp; · &nbsp; Weight</label><button class="text" id="dsImport">'+icon('upload',15)+'CSV</button></div>'+
    '<textarea id="dsText" spellcheck="false" aria-label="Target stations" rows="9"></textarea>'+
    '<p class="muted smallprint">2 to 80 rows · x/c from 0.02 to 0.98 · Weight defaults to 1</p></div></div>'+
    '<div class="row dsRow"><div class="row dsRow"><button id="dsRead" class="outline">Read current Cp</button><button class="text" id="dsExample">Example target</button></div><span id="dsNote" class="smallprint muted"></span></div>';
  const text=$('dsText'),note=$('dsNote');
  text.value=dsText(t.rows);note.textContent=dsImported;
  dsInvalid=false;
  function plot(){
    const series={label:'Target Cp',col:'#dd741c',dots:true,editable:true,data:t.rows.map(([x,y,w],idx)=>({x,y,idx,note:'Weight '+fmt(w,2)}))};
    lineChart('dsEditor',[series],{x:'Local x / c',y:'Target Cp',xmin:0,xmax:1,flip:true,onDrag:(i,y)=>{
      dsClear();t.rows[i][1]=dsRound(F.clamp(y,-50,2));text.value=dsText(t.rows);dsInvalid=false;
      note.textContent=dsImported='x/c '+fmt(t.rows[i][0])+' · Cp '+fmt(t.rows[i][1],5);
      return t.rows[i][1];
    }});
  }
  plot();
  text.oninput=()=>{
    dsClear();
    try{
      t.rows=D.parseTargets(text.value);dsInvalid=false;note.textContent=dsImported='Custom target · '+t.rows.length+' stations';plot();
    }catch(e){dsInvalid=true;note.textContent=e.message}
    text.setAttribute('aria-invalid',String(dsInvalid));
  };
  $('dsImport').onclick=()=>chooseFile('.csv,.txt,.dat',s=>{text.value=s;text.oninput()});
  $('dsRead').onclick=()=>dsRead();
  $('dsExample').onclick=()=>dsRead(true);
  $('dsCurve').onchange=()=>{
    if(task==='readTargets'){abort();msg('')}
    dsCurve=+$('dsCurve').value;dsImported='';dsTargets();
    if(dsStudy()&&dsPlot==='pressure')dsResult();
  };
  function addModes(a){
    if(o.variables.some(v=>v.k===a.k&&D.isShape(v)&&(v.type===a.side||['T','B'].includes(v.type))))return;
    if(o.variables.length+5<=18)for(const x of [.08,.23,.45,.67,.86])o.variables.push(D.variable(c,a.k,a.side,x,1));
  }
  function update(k,side,point){
    if(curves.some(a=>a!==t&&a.k===k&&a.side===side&&a.point===point)){
      dsTargets();msg('This curve already exists. Select it in the curve list.','bad');return;
    }
    dsClear();
    if(curves.length===1&&o.variables.every(v=>v.type===t.side&&v.k===t.k))o.variables.forEach(v=>{v.type=side;v.k=k});
    Object.assign(t,{k,side,point});addModes(t);dsImported='';dsTargets();dsVariables();dsRead();
  }
  $('dsEntity').onchange=()=>update(+$('dsEntity').value,t.side,t.point);
  $('dsSide').onchange=()=>update(t.k,$('dsSide').value,t.point);
  $('dsOp').onchange=()=>update(t.k,t.side,+$('dsOp').value);
  $('dsDropCurve').onclick=()=>{
    dsClear();curves.splice(dsCurve,1);dsCurve=0;dsImported='';dsTargets();
  };
  $('dsAddCurve').onclick=()=>{
    for(const point of new Set([t.point,...o.points.keys()]))for(const k of new Set([t.k,...c.elements.keys()]))for(const side of ['U','L']){
      if(curves.some(a=>a.point===point&&a.k===k&&a.side===side))continue;
      dsClear();const a=dsNewCurve(k,side,point);
      dsCurve=curves.push(a)-1;addModes(a);dsImported='';dsTargets();dsVariables();dsRead();return;
    }
  };
}
function dsVariables(){
  const o=dsOpt(),vars=o.variables;
  const types=Object.entries(D.types).filter(([v])=>c.elements.length>1||!['gap','overlap'].includes(v));
  const choices=elementOptions();
  const marker=(v,i)=>D.isShape(v)?dsNumber('dsX'+i,'Peak x/c',v.x,.02,.98):
    D.isSlot(v)?select('dsAnchor'+i,'Reference',choices.filter(([j])=>j!==v.k),v.j):
    '<span class="dsUnit">'+(v.type==='angle'?'°':'% ref c')+'</span>';
  const varRows=vars.map((v,i)=>{
    const m=D.isShape(v)?4:v.type==='angle'?45:60;
    return '<div class="dsVar">'+select('dsK'+i,'Element',choices,v.k)+select('dsType'+i,'Variable',types,v.type)+marker(v,i)+
      dsNumber('dsMin'+i,'Min Δ',v.min,-m,0)+dsNumber('dsMax'+i,'Max Δ',v.max,0,m)+
      '<button class="plain" id="dsRemove'+i+'" title="Remove variable '+(i+1)+'">'+icon('x',15)+'</button></div>';
  }).join('');
  $('dsVars').innerHTML='<div class="row dsRow"><h2>'+icon('sliders')+'Design variables · '+vars.length+'</h2>'+
    '<div class="row dsRow"><button class="text" id="dsDefault">Reset variables</button><button id="dsAddVar" class="outline" '+(vars.length>=18?'disabled':'')+'>'+icon('plus',16)+'Add variable</button></div></div>'+
    '<p class="muted smallprint">Bounds are changes from the original geometry. Bumps, camber and full thickness use % of local chord. Positions, chord and slot changes use % of reference chord. Positive deflection rotates the trailing edge down.</p>'+
    (design==='optimise'?'<div id="dsPreview"></div>':'')+'<div class="dsVarList">'+varRows+'</div>';
  if($('dsPreview'))$('dsPreview').innerHTML=dsGeometry(c,null);
  for(const [i,v] of vars.entries()){
    dsField('dsK'+i,v,'k','int',true,k=>{if(D.isSlot(v))v.j=F.adjacent(c,k)});
    $('dsType'+i).onchange=()=>{
      dsClear();vars[i]=D.variable(c,v.k,$('dsType'+i).value,v.x??.4);dsVariables();
    };
    if(D.isShape(v))dsField('dsX'+i,v,'x');
    if(D.isSlot(v))dsField('dsAnchor'+i,v,'j','int');
    dsField('dsMin'+i,v,'min');dsField('dsMax'+i,v,'max');
    $('dsRemove'+i).onclick=()=>{dsClear();vars.splice(i,1);dsVariables()};
  }
  $('dsAddVar').onclick=()=>{
    dsClear();
    const k=design==='inverse'?(o.targets[dsCurve]?.k??D.main(c)):D.main(c);
    const x=[.4,.6,.25,.75,.5,.15,.85,.32,.68].find(x=>!vars.some(v=>v.type==='B'&&v.k===k&&v.x===x));
    vars.push(D.variable(c,k,x?'B':'T',x??.33));dsVariables();
  };
  $('dsDefault').onclick=()=>{
    dsClear();o.variables=D.defaults(c,design).variables;
    if(design==='inverse'&&o.targets.length){
      const t=o.targets[dsCurve];for(const v of o.variables){v.k=t.k;v.type=t.side}
    }
    dsVariables();
  };
}
// Equal scales for original and candidate, including deflection and translation.
function dsGeometry(base,z){
  const orig=F.geometry(base),other=z?F.geometry(z):[],allPts=[...orig,...other].flatMap(a=>a.G);
  const x=allPts.map(p=>p[0]),y=allPts.map(p=>p[1]);
  const cx=(Math.min(...x)+Math.max(...x))*.5,cy=(Math.min(...y)+Math.max(...y))*.5;
  const span=Math.max(Math.max(...x)-Math.min(...x),(Math.max(...y)-Math.min(...y))*4.4);
  const path=g=>g.G.map(([x,y],j)=>(j?'L':'M')+(480+(x-cx)*866/span).toFixed(2)+','+(127-(y-cy)*866/span).toFixed(2)).join('')+'Z';
  const style='stroke-width="1.7" vector-effect="non-scaling-stroke"';
  return '<svg class="dsGeom" viewBox="0 0 960 250" role="img" aria-label="'+(z?'Initial and proposed contours at equal scale':'Current airfoil assembly')+'">'+
    Array.from({length:19},(_,i)=>'<path d="M'+(i+1)*48+' 0v250" stroke="#e4ecf6"/>').join('')+
    Array.from({length:5},(_,i)=>'<path d="M0 '+(127+48*(i-2))+'h960" stroke="#e4ecf6"/>').join('')+
    (z?other:orig).map((g,k)=>'<path d="'+path(g)+'" stroke="'+color(k,base)+'" '+style+' fill="'+color(k,base)+'" fill-opacity=".12"/>').join('')+
    (z?orig.map(g=>'<path d="'+path(g)+'" stroke="#485e7e" '+style+' stroke-dasharray="6,4" fill="none"/>').join(''):'')+
    '</svg><div class="legend">'+(z?swatch('Original','#485e7e',true):'')+base.elements.map((e,k)=>swatch(e.name,color(k,base))).join('')+'</div>';
}
function dsResult(){
  const s=dsStudy();if(!s||!$('dsResult'))return;
  const {o,rows,best,front}=s,inv=o.mode==='inverse',eu=o.flow==='euler',a=rows[dsTrial],base=rows[0],eligible=rows.filter(t=>t.feasible);
  const title=inv?'Weighted Cp RMS':o.objective==='cd'&&eu?'Minimise pressure drag':D.objectives[o.objective];
  const z=a.feasible?D.candidate(s,dsTrial,dsPoint):null;
  const digits=inv||o.objective==='cd'?6:4;
  const metric=(label,k,d)=>'<div><span>'+label+'</span><strong>'+fmt(a[k],d)+'</strong><small>Start '+fmt(base[k],d)+'</small></div>';
  const canRefine=eu?o.level<3:s.c.n<Math.min(260,2*Math.floor(480/s.c.elements.length));
  const cnt=eligible.length,warning=!cnt?'No feasible design found. Check the trial log, constraints and solver settings.':
    best===0?'The starting design is the best feasible trial. No improvement was found within these bounds.':'';
  const links=[...(inv?[['pressure','Pressure fit']]:[]),['history','Search history'],...(front.length?[['trade','Lift vs drag']]:[]),
    ['points','Operating points'],['changes','Variables'],['log','Trial log']];
  if(!links.some(v=>v[0]===dsPlot))dsPlot='history';
  $('dsResult').innerHTML='<div class="card dsPad"><div class="row dsRow"><h2>'+esc(title)+'</h2>'+
    '<span class="muted smallprint">'+cnt+' / '+rows.length+' feasible · '+fmt(s.ms/1000,1)+' s · '+esc(s.stop)+'</span></div>'+
    (warning?'<p class="warn">'+warning+'</p>':'')+
    '<div class="dsMetrics">'+metric(inv?'Cp RMS':'Objective','value',digits)+metric('Lift CL','cl',4)+metric(eu?'Pressure CD,p':'Est. CD','cd',6)+
    metric('Moment Cm','cm',4)+(eu?metric('Min. Cp','cpmin',3):metric('L/D','ld',2))+'</div>'+
    (o.points.length>1?'<p class="smallprint muted">Coefficients are weighted means. The constraints are checked separately at each operating point.</p>':'')+
    (z?dsGeometry(s.c,z):'')+
    '<div class="row dsRow dsAction"><div class="row dsRow"><select aria-label="Trial" id="dsTrial">'+opt(rows.map(t=>[t.index,'#'+t.index+(t.index===best?' · Best':'')+(!t.index?' · Start':'')+' · '+(t.feasible?fmt(t.value,digits):'Excluded')]),dsTrial)+'</select>'+
    (dsTrial!==best&&cnt?'<button class="text" id="dsBest">Show best</button>':'')+
    (o.points.length>1?'<select aria-label="Point to apply" id="dsPoint">'+opt(dsPoints(o),dsPoint)+'</select>':'')+'</div>'+
    '<div class="row dsRow">'+(canRefine&&dsTrial&&a.feasible?'<button class="outline" id="dsCheck">'+icon('nodes',16)+'Check resolution</button>':'')+'<button class="outline" id="dsSave">'+icon('download',16)+'Export</button><button class="primary" id="dsApply" '+(!a.feasible||!dsTrial?'disabled':'')+'>'+(eu?'Apply in Transonic':'Apply in Analysis')+'</button></div></div>'+
    (a.valid?'<p class="smallprint muted">Minimum thickness retained '+fmt(a.thickness,1)+'% · Minimum section area retained '+fmt(a.area,1)+'%'+(a.gap==null?'':' · Minimum gap '+fmt(a.gap,3)+'% c')+'</p>':'')+
    (a.reasons.length?'<p class="bad">'+esc(a.reasons.join(' '))+'</p>':'')+
    (a.flags.length?'<p class="warn">'+esc(a.flags.join(' '))+'</p>':'')+
    '<div id="dsFine"></div>'+
    '<div class="tabs dsTabs">'+links.map(([k,t])=>'<button data-dsplot="'+k+'" class="'+(dsPlot===k?'active':'')+'">'+t+'</button>').join('')+'</div>'+
    '<div id="dsPlot"></div></div>';
  function choose(i){dsTrial=i;dsResult()}
  if($('dsCheck')){
    const trial=dsTrial;
    $('dsCheck').disabled=dsJob(task);
    $('dsCheck').onclick=()=>{
      document.querySelector('main').scrollTop=0;
      compute('designCheck',{settings:s.o,b:a.b},result=>{
        (s.refined??={})[trial]=result;
        if(dsStudy()===s&&dsTrial===trial){dsRefined(result,s,trial);$('dsFine').scrollIntoView({block:'nearest'})}
      },s.c);
    };
    if(s.refined?.[dsTrial])dsRefined(s.refined[dsTrial],s,dsTrial);
  }
  $('dsSave').onclick=()=>menu($('dsSave'),dsExports());
  $('dsTrial').onchange=()=>choose(+$('dsTrial').value);
  if($('dsBest'))$('dsBest').onclick=()=>choose(best);
  if($('dsPoint'))$('dsPoint').onchange=()=>{dsPoint=+$('dsPoint').value;dsResult()};
  $('dsApply').onclick=()=>guard(()=>dsAccept(s,z));
  all('[data-dsplot]').forEach(b=>b.onclick=()=>{dsPlot=b.dataset.dsplot;dsResult()});
  const el=$('dsPlot');
  if(dsPlot==='pressure'){
    const t=o.targets[dsCurve];
    if(!a.samples){el.innerHTML='<p class="muted">No pressure solution for this trial.</p>';return}
    const set=(label,col,values,dash=false)=>({label,col,dash,dots:true,data:t.rows.map(([x,y,w],i)=>({x,y:values[i],note:'Weight '+w}))});
    const series=[set('Start','#899bb7',base.samples[dsCurve],true),set('Target','#dd741c',t.rows.map(v=>v[1]),true),
      set('Trial '+dsTrial,'#185be1',a.samples[dsCurve])];
    el.innerHTML='<div class="row dsRow"><div class="legend">'+series.map(p=>swatch(p.label,p.col,p.dash)).join('')+'</div>'+
      '<select aria-label="Pressure comparison" id="dsPlotCurve">'+opt(o.targets.map((v,i)=>[i,'P'+(v.point+1)+' · '+s.c.elements[v.k].name+' '+dsSide(v.side)]),dsCurve)+'</select></div>'+chartArea('dsChart');
    lineChart('dsChart',series,{x:'Local x / c',y:'Cp',flip:true});
    $('dsPlotCurve').onchange=()=>{dsCurve=+$('dsPlotCurve').value;dsImported='';dsTargets();dsResult()};
  }else if(dsPlot==='history'||dsPlot==='trade'){
    const trade=dsPlot==='trade';
    const sample=t=>({x:trade?t.cd:t.index,y:trade?t.cl:t.value,idx:t.index,mark:t===a?'#df6b22':null,selected:t===a,note:'Trial '+t.index+' · '+fmt(t.value,digits)});
    const series=[{label:'Feasible trials',col:'#728ab3',scatter:true,dots:true,data:eligible.map(sample)},
      {label:trade?'Sampled frontier':'Best so far',col:'#008578',dots:trade,data:trade?front.map(i=>sample(rows[i])).sort((a,b)=>a.x-b.x):
        rows.map(t=>({x:t.index,y:rows[t.best]?.value,idx:t.best>=0?t.best:null}))}];
    el.innerHTML='<div class="legend">'+series.map(p=>swatch(p.label,p.col)).join('')+swatch('Selected','#df6b22')+'</div>'+chartArea('dsChart')+
      '<p class="muted smallprint">Click a point to inspect the trial. '+(trade?'The frontier shows non-dominated lift and drag pairs among the sampled feasible designs.':'Only feasible designs are ranked.')+'</p>';
    lineChart('dsChart',series,{x:trade?(eu?'Pressure CD,p':'Est. CD'):'Trial',y:trade?'CL':inv?'Cp RMS':'Objective',digits,xdigits:trade?6:0,wideY:true,onClick:choose});
  }else if(dsPlot==='log'){
    el.innerHTML='<div class="dsLog">'+table(['Trial','State','Objective','CL',eu?'CD,p':'CD','Cm','Details'],
      rows.map(t=>tr(['<button class="text" data-dsrow="'+t.index+'">#'+t.index+'</button>',t.feasible?'Feasible':'Excluded',fmt(t.value,digits),
        fmt(t.cl,4),fmt(t.cd,6),fmt(t.cm,4),esc(t.reasons.concat(t.flags).join(' '))],t===a?'class="chosen"':'')).join(''))+'</div>';
    all('[data-dsrow]').forEach(b=>b.onclick=()=>choose(+b.dataset.dsrow));
  }else if(dsPlot==='points'){
    el.innerHTML=table(['Point','Mach','α (°)','Start CL','Trial CL',eu?'Start CD,p':'Start CD',eu?'Trial CD,p':'Trial CD','Cm','Min Cp',eu?'Shock x/c':'L/D'],
      o.points.map((p,i)=>{
        const b=base.cases[i],q=a.cases[i];return tr(['P'+(i+1),fmt(p.mach),fmt(q?.alpha),fmt(b?.cl,4),fmt(q?.cl,4),fmt(b?.cd,6),fmt(q?.cd,6),fmt(q?.cm,4),fmt(q?.cpmin),
          eu?(q?.shock!=null?dsName(q.shockElement)+' '+esc(q.shockSide)+' '+fmt(q.shock):'–'):fmt(q?.ld,2)]);
      }).join(''));
  }else{
    el.innerHTML=table(['Element','Variable','Lower Δ','Trial Δ','Upper Δ'],o.variables.map((v,i)=>
      tr([dsName(v.k),esc(D.label(v)),fmt(v.min,4),fmt(a.b[i],5),fmt(v.max,4)])).join(''));
  }
}
function dsRefined(result,s,i){
  const [start,test]=result.rows;
  const name=result.n?result.n+' panels per element':txLevels[result.level]+' Euler mesh';
  const original=s.rows[0],selected=s.rows[i];
  const ok=start.feasible&&test.feasible;
  const direction=ok?(test.cost<start.cost-1e-10?'The selected design still improves on the baseline.':
    test.cost>start.cost+1e-10?'The selected design performs worse at this resolution.':'The refined values are effectively tied.'):
    'At least one refined point is excluded. '+start.reasons.concat(test.reasons).join(' ');
  const title=ok&&test.cost<start.cost-1e-10?'ok':'warn';
  $('dsFine').innerHTML='<div class="'+title+'"><b>'+esc(name)+'</b> · '+esc(direction)+
    '<br>Objective at initial resolution &nbsp; '+fmt(original.value,6)+' → '+fmt(selected.value,6)+
    '<br>Objective at finer resolution &nbsp; '+fmt(start.value,6)+' → '+fmt(test.value,6)+
    (test.flags.length?'<br>'+esc(test.flags.join(' ')):'')+'</div>';
}
function dsEulerSettings(s){
  const o=s.o,p=o.points[dsPoint];
  return {...txDefaults(),mach:p.mach,alpha:p.value,steps:o.steps,level:o.level};
}
function dsAccept(s,z){
  const backup={config:copy(c),mode:design,study:s,trim,goal,pin,r,curve:dsCurve,trial:dsTrial,point:dsPoint,plot:dsPlot};
  const eu=s.o.flow==='euler',params=eu?dsEulerSettings(s):null;
  pin=!eu&&r&&!dirty&&r.mach===z.mach&&r.re===z.re&&Math.abs(r.alpha-z.alpha)<1e-6?r:null;
  apply(z);
  if(eu){txSaved=params;activate('transonic');toast('Geometry applied. Run Euler to inspect the field.')}
  dsBackup=backup;$('dsRestore').hidden=false;
}
$('dsUndo').onclick=()=>{
  const b=dsBackup;if(!b)return;
  pin=b.pin;apply(b.config);goal=b.goal;trim=b.trim;conditions();
  if(trim)solve();
  design=b.mode;dsDraft[design]=copy(b.study.o);dsStudies[design]=b.study;dsCurve=b.curve;
  activate('design');dsTrial=b.trial;dsPoint=b.point;dsPlot=b.plot;dsResult();
};
function dsExports(){
  const s=dsStudy(),a=s?.rows[dsTrial],blocked=!a?.feasible;
  const title='MultiElementAirfoil_'+design,config=()=>D.candidate(s,dsTrial,dsPoint);
  return [
    ['table','All trials · CSV',()=>csv(title+'_trials',D.table(s)),!s],
    ...(design==='inverse'?[
      ['chart','Pressure comparison · CSV',()=>csv(title+'_pressure',D.pressures(s,dsTrial)),!a?.samples],
      ['table','Active target · CSV',()=>csv(title+'_target',[['x_local','Cp','weight'],...dsInputs().targets[dsCurve].rows]),!dsOpt().targets.length]
    ]:[]),
    ...(s?.refined?.[dsTrial]?[['table','Resolution check · CSV',()=>{
      const d=s.refined[dsTrial];
      csv(title+'_check', [['trial','panels_per_element','Euler_mesh','feasible','objective','CL','CD','Cm','messages'],...
        d.rows.map((q,i)=>[i?dsTrial:0,d.n,d.level==null?'':txLevels[d.level],q.feasible,q.value,q.cl,q.cd,q.cm,q.reasons.concat(q.flags).join(' ')])]);
    }]]:[]),
    ['save','Design inputs · JSON',saveProject],
    ['save','Selected geometry · JSON',()=>{
      const eu=s.o.flow==='euler';
      saveFile(title+'_candidate.json',JSON.stringify({format:'MultiElementAirfoil/1',config:config(),trim:false,goal:1,
        activeStudy:eu?'transonic':'analysis',transonic:eu?dsEulerSettings(s):null},null,2),'application/json');
    },blocked],
    ['layers','Selected assembly · blade',()=>saveFile('blade.'+title,F.blade(config())),blocked],
    ['download','Selected profile · DAT',()=>{
      const z=config();
      modal('Export candidate profile',select('dsProfile','Element',elementOptions(),D.main(c))+'<p>Unit local chord, before translation and deflection.</p><button class="primary" id="dsDAT">Save DAT</button>');
      $('dsDAT').onclick=()=>{
        const k=+$('dsProfile').value;
        saveFile(title+'_E'+(k+1)+'.dat',title+' E'+(k+1)+'\n'+F.coords(F.local(z.elements[k],240))+'\n');$('dialog').close();
      };
    },blocked]
  ];
}
