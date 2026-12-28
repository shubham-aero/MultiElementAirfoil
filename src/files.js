// Local-only data exchange. No remote code, uploads, or persistence services.
function saveFile(name,body,type='text/plain'){
  const blob=body instanceof Blob?body:new Blob([body],{type}),a=document.createElement('a');
  a.download=name;a.href=URL.createObjectURL(blob);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function csv(name,rows){
  const cell=v=>{if(v==null)return '';if(typeof v==='number')return Number.isFinite(v)?String(v):'';
    const t=String(v);return '"'+(/^[\s]*[=@+\-]/.test(t)?"'":'')+t.replaceAll('"','""')+'"'};
  saveFile(name+'.csv',rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n','text/csv;charset=utf-8');
}
function surfaceCSV(){
  if(!r)return;
  csv('MultiElementAirfoil_surfaces',[['element','panel','geometry_surface','BL_branch','x_ref','y_ref','x_local','ds_ref','Vt_over_Vinf','Cp','s_ref','Cf_edge','theta_ref','dstar_ref','H','Re_theta','regime','N_laminar','lambda','sigma_over_Vinf','event','transition_trigger','alpha_deg','Re_ref','Mach','status'],
    ...r.surfaces.map(p=>[r.parts[p.k].name,p.j+1,p.side,p.blSide,p.x,p.y,p.u,p.ds,p.vt,p.cp,p.s,p.cf,p.theta,p.dstar,p.H,p.ret,p.state,p.amp,p.lambda,p.sigma,p.event,p.event==='transition'?r.parts[p.k].bl?.[p.blSide]?.transition?.why:null,c.alpha,c.re,c.mach,[...r.warnings,...r.cautions,...r.notes].join(' ')])]);
}
function loadsCSV(){
  const cols=['element','alpha_deg','Re_ref','Mach','moment_x','moment_y','CL','CD_est','LD_est','Cm','Cp_min','Fx_pressure','Fy_pressure','Cm_LE','CD_friction_integral','CD_pressure_diagnostic','transition_upper','transition_lower','sep_upper','sep_lower','notes'];
  const data=(p,tag)=>[tag,c.alpha,c.re,c.mach,c.refX,c.refY,p.cl,p.cd,p.cd?p.cl/p.cd:null,p.cm,p.cpmin,p.fx,p.fy,p.cmLE,p.cdF,p.cdp,p.bl?.U.transition?.x,p.bl?.L.transition?.x,p.bl?.U.sep?.x,p.bl?.L.sep?.x,[...r.warnings,...r.cautions,...r.notes].join(' ')];
  csv('MultiElementAirfoil_loads',[cols,...r.parts.map(p=>data(p,p.name)),data({...r,fx:r.parts.reduce((x,p)=>x+p.fx,0),fy:r.parts.reduce((x,p)=>x+p.fy,0),cdF:r.parts.every(p=>p.cdF!=null)?r.parts.reduce((x,p)=>x+p.cdF,0):null},'Assembly')]);
}
function polarCSV(){
  if(!polar)return;const {rows,o,c}=polar;
  const labels=c.elements.flatMap((e,k)=>['CL','CD_est','Cm','xtr_U','xtr_L','xsep_U','xsep_L'].map(v=>'E'+(k+1)+'_'+v));
  csv('MultiElementAirfoil_polar',[['sweep_variable','value','element','alpha_deg','Re_ref','Mach','panels_per_element','CL','CD_est','LD_est','Cm','Cp_min','CL_circulation_M0','CD_pressure_diagnostic','residual','status','messages',...labels],
    ...rows.map(d=>[variables[o.key],d.x,['angle','gap','overlap'].includes(o.key)?c.elements[o.k].name:'',d.alpha,o.key==='re'?d.x*1e6:c.re,o.key==='mach'?d.x:c.mach,o.key==='n'?d.x:c.n,d.cl,d.cd,d.ld,d.cm,d.cpmin,d.clGamma,d.cdp,d.residual,statusText(d),[...d.flags,...d.notes].join(' '),...(d.parts?.flatMap(p=>[p.cl,p.cd,p.cm,p.bl?.U.transition?.x,p.bl?.L.transition?.x,p.bl?.U.sep?.x,p.bl?.L.sep?.x])||Array(labels.length).fill(null))])]);
}
function studyCSV(){
  const {rows,c,o,best}=study;
  csv('MultiElementAirfoil_rigging',[['element','reference','alpha_deg','Re_ref','Mach','angle_deg','gap_pct','overlap_pct','x_LE','y_LE','CL','CD_est','LD_est','Cm','Cp_min','objective','best_eligible','status','messages'],...rows.map((p,i)=>[c.elements[o.k].name,c.elements[o.j].name,c.alpha,c.re,c.mach,p.angle,p.gap,o.overlap,p.element?.x,p.element?.y,p.cl,p.cd,p.ld,p.cm,p.cpmin,o.objective,i===best?'yes':'no',statusText(p),[...p.flags,...(p.notes||[])].join(' ')])]);
}
function fieldCSV(){
  if(!mesh||!r)return;
  const {q,nx,ny,bounds:b}=mesh,out=[['x_ref','y_ref','speed_ratio_M0','Cp','inside_body']];
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=b.left+b.w*i/(nx-1),y=b.top-b.h*j/(ny-1),v=q[j*nx+i],body=r.gs.some(g=>F.inside([x,y],g.G));
    out.push([x,y,body?null:v,body?null:F.pressure(v,c.mach),+body]);
  }
  csv('MultiElementAirfoil_view_field',out);
}
function picture(){
  const out=document.createElement('canvas');out.width=canvas.width;out.height=canvas.height;
  const ctx=out.getContext('2d');ctx.drawImage(canvas,0,0);
  const s=out.width/canvas.clientWidth;ctx.scale(s,s);
  ctx.fillStyle='#0b213edb';ctx.fillRect(0,0,canvas.clientWidth,30);
  ctx.fillStyle='white';ctx.font='13px Arial';
  ctx.fillText('MultiElementAirfoil   ·   '+({cp:'Cp  [−3, 1]',speed:'V/V∞  [0, 2]',geom:'Geometry'})[view]+'   ·   α '+fmt(c.alpha,2)+'°   ·   Re '+fmt(c.re/1e6,2)+' M   ·   M '+fmt(c.mach,2),12,20);
  if(view!=='geom'){
    const W=Math.min(canvas.clientWidth*.38,240),y=canvas.clientHeight-33;
    for(let i=0;i<W;i++){ctx.fillStyle='rgb('+rgb(ramp(i/W)).join(',')+')';ctx.fillRect(12+i,y,1.2,7)}
    ctx.fillStyle='#fff';ctx.fillText(view==='cp'?'−3':'0',12,y+24);ctx.fillText(view==='cp'?'1':'2',W+5,y+24);
  }
  out.toBlob(blob=>saveFile('MultiElementAirfoil_'+view+'.png',blob),'image/png');
}
function chooseFile(types,cb){
  const input=$('file');input.value='';input.accept=types;
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    if(file.size>12000000){toast('Choose a file smaller than 12 MB.');return}
    try{const t=await file.text();guard(()=>cb(t,file.name))}catch(e){toast(e.message)}
  };input.click();
}
function importDialog(k=-1){
  modal(k<0?'Import geometry':'Replace '+c.elements[k].name+' profile',
    '<p>Use Selig DAT, Lednicer or a blade file. Enter x and y from trailing edge around the nose and back. Separate multiple contours with <b>999 999</b>.</p>'+
    '<button id="browse" class="outline">'+icon('folder')+'Choose a file</button><span id="filename" class="muted smallprint" style="margin-left:10px"></span>'+
    '<textarea id="coordinates" aria-label="Airfoil coordinates" spellcheck="false" rows="9" placeholder="Paste x, y columns here" style="margin-top:12px"></textarea>'+
    '<p>'+(k<0?'A single contour becomes a unit-chord section. Multi-element files keep their global coordinates, so use reference-chord units. This replaces the current assembly.':'The new profile keeps the current position, chord and deflection. Existing shape modes on this element are cleared.')+' Finite trailing edges are tapered closed.</p>'+
    '<button class="primary wide" id="loadGeom">Import geometry</button>');
  $('browse').onclick=()=>chooseFile('',(t,name)=>{$('filename').textContent=name;$('coordinates').value=t});
  $('loadGeom').onclick=()=>guard(()=>{
    const obj=F.parse($('coordinates').value),z=copy(c),es=obj.elements;
    if(k<0){
      if(es.length===1)Object.assign(es[0],{x:0,y:0,angle:0,chord:1,name:'Main'});
      z.elements=es;
    }else{
      if(es.length!==1)throw Error('Choose a single contour to replace this profile.');
      Object.assign(z.elements[k],{code:'DAT',custom:es[0].custom,shape:[]});
    }
    z.n=Math.min(z.n,2*Math.floor(480/z.elements.length));
    const err=F.inspect(F.geometry(z)).errors;if(err.length)throw Error(err[0]);
    importNotes=obj.notes;$('dialog').close();apply(z);if(importNotes.length)toast(importNotes[0]);
  });
}
function loadProject(t){
  const p=JSON.parse(t);
  if(!/^[a-z][a-z0-9_-]{0,63}\/1$/i.test(p?.format)||!p.config||typeof p.config.viscous!=='boolean')throw Error('Choose a MultiElementAirfoil project JSON file.');
  F.check(p.config);
  if(p.config.elements.some(e=>typeof e.code!=='string'))throw Error('Invalid section code.');
  const err=F.inspect(F.geometry(p.config)).errors;if(err.length)throw Error(err[0]);
  importNotes=Array.isArray(p.importNotes)?p.importNotes.slice(0,6).map(String):[];pin=null;reference=null;
  if(p.viscousPolar)S.viscousPlan(p.config,p.viscousPolar);
  if(p.transonic)txValidate(p.transonic,p.config);
  if(p.designStudy)Designer.validate(p.config,p.designStudy);
  apply(p.config);
  if(p.viscousPolar){
    visSaved=p.viscousPolar;
    if(!p.activeStudy||p.activeStudy==='viscous'){activate('viscous');toast('Viscous polar inputs restored. Run the sweep to regenerate results.')}
  }
  if(p.trim&&Number.isFinite(p.goal)&&Math.abs(p.goal)<=6){trim=true;goal=p.goal;conditions();solve()}
  if(p.transonic){
    txSaved=p.transonic;
    if(p.activeStudy==='transonic'){activate('transonic');toast('Transonic inputs restored. Run the solver to regenerate results.')}
  }
  if(p.designStudy){
    dsDraft[p.designStudy.mode]=p.designStudy;
    if(p.activeStudy==='design'){design=p.designStudy.mode;activate('design');toast('Design inputs restored. Run the study to regenerate the results.')}
  }
}
function saveProject(){
  F.check(c);
  const err=F.inspect(F.geometry(c)).errors;if(err.length)throw Error(err[0]);
  const viscousPolar=tab==='viscous'&&$('vSetup')?visInputs():visSaved;
  if(viscousPolar)S.viscousPlan(c,viscousPolar);
  const transonic=tab==='transonic'?txInputs():txSaved;
  if(transonic)txValidate(transonic,c);
  const designStudy=tab==='design'&&design!=='rig'?dsInputs():null;
  saveFile('MultiElementAirfoil_project.json',JSON.stringify({format:'MultiElementAirfoil/1',config:c,trim,goal,importNotes,viscousPolar,transonic,designStudy,activeStudy:tab},null,2),'application/json');
}
function exportProfile(){
  modal('Export a profile',select('datElt','Element',elementOptions(),active>=0?active:0)+'<p>Exports the panelled section with unit local chord, before translation and rotation. The full assembly is available in blade format.</p><button class="primary" id="getDAT">Save DAT</button>');
  $('getDAT').onclick=()=>{const k=+$('datElt').value;saveFile('MultiElementAirfoil_element_'+(k+1)+'.dat','MultiElementAirfoil '+(k+1)+'\n'+F.coords(F.geometry(c)[k].P)+'\n');$('dialog').close()};
}
function menu(btn,options){
  const m=$('menu'),rect=btn.getBoundingClientRect();
  if(!m.hidden&&m.dataset.which===btn.id){m.hidden=true;return}
  m.dataset.which=btn.id;
  m.innerHTML=options.map(([i,t,fn,off],k)=>'<button data-option="'+k+'" '+(off?'disabled':'')+'>'+icon(i,16)+esc(t)+'</button>').join('');
  m.hidden=false;m.style.top=Math.max(5,Math.min(rect.bottom+7,window.innerHeight-m.offsetHeight-8))+'px';
  m.style.right=Math.max(8,Math.min(window.innerWidth-m.offsetWidth-8,window.innerWidth-rect.right))+'px';
  all('[data-option]').forEach(b=>b.onclick=()=>{m.hidden=true;guard(options[+b.dataset.option][2])});
}
document.addEventListener('click',e=>{if(!e.target.closest('#menu,#export,#project,#dsSave'))$('menu').hidden=true});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('menu').hidden=true});
$('chartExport').onclick=surfaceCSV;
$('import').onclick=()=>importDialog();
$('project').onclick=()=>menu($('project'),[['folder','Open project',()=>chooseFile('.json',loadProject)],['save','Save project JSON',saveProject],['upload','Import coordinates',()=>importDialog()],['help','Methods and help',()=>help()]]);
$('export').onclick=()=>menu($('export'),tab==='transonic'?txExports():tab==='design'&&design!=='rig'?dsExports():[
  ['table','Surface and BL · CSV',surfaceCSV,!r],['layers','Element loads · CSV',loadsCSV,!r],['flow','Visible field · CSV',fieldCSV,!mesh||!r],
  ['chart','Polar · CSV',polarCSV,!polar],['chart','Viscous polars · CSV',viscousCSV,!visStudy],['design','Rigging study · CSV',studyCSV,!study],['photo','Flow view · PNG',picture,!r||tab!=='analysis'||(!mesh&&view!=='geom')],
  ['download','Element profile · DAT',exportProfile],['download','Assembly · blade',()=>saveFile('blade.MultiElementAirfoil',F.blade(c))]]);
function help(){
  modal('MultiElementAirfoil · Methods and help',
    '<div class="info" style="margin-top:14px">These independent models support preliminary comparisons. It has no dependency on MIT MSES. All calculations and files stay in your browser.</div>'+
    '<h3>Set up a case</h3><p>Choose a preset or import coordinates. Click a section name to change its NACA code, chord, leading edge, deflection, trips or shape. You can drag any element. Drag the background to pan, use the wheel to zoom and select the ruler to measure slots. Use the fit button to recentre.</p>'+
    '<p>All coordinates and loads use a fixed reference chord of 1. The example sections are illustrative. Deflection is positive trailing-edge down. Set the moment centre in Solver settings. Re is in millions. A trip at 1 permits natural transition.</p>'+
    '<h3>Compare and design</h3><p>Pin a case for a pressure overlay. In Element loads, select the main element alone and use Solve and pin to quantify the combined change due to the slat and flap. In Polars, select a sweep and click a point to open it in Analysis. Choose Design to vary gap and deflection together or edit target pressures on a surface. Use Project to save and restore inputs. Export results separately as CSV, DAT, blade or PNG.</p>'+
    '<h3>Inverse design</h3><p>In Design, adjust the target Cp stations by dragging orange points or editing their values. Use separate curves for each surface, element and flow point. Choose shape variables and bounds, then fit the geometry. The solver minimises weighted RMS pressure error.</p>'+
    '<h3>Geometry optimisation</h3><p>Choose the objective, operating points, variable bounds and constraints. The direct search compares complete assemblies. Bounds are changes from the starting shape. Panel estimates can use fixed lift or incidence. Euler design uses fixed incidence and inviscid pressure drag. Inspect the geometry overlay, trial log and loads for each point before applying a result. Export the trial history or candidate geometry. Project saves the current study inputs.</p>'+
    '<h3>Viscous polars</h3><p>Enter angles and up to five Reynolds numbers in millions. Compare free transition with trips on each surface. The simplified e<sup>N</sup> model accumulates an amplification envelope until Ncrit. A lower threshold tends to move transition upstream. Michel uses a local Reynolds-number criterion. A trip or laminar separation can trigger earlier transition. Click a curve or row to inspect the corresponding element stations, then open the point in Analysis.</p>'+
    '<p>Iterative mode feeds the change in boundary-layer mass deficit back through a source sheet. One-way mode keeps pressure fixed. Unconverged points have no drag or L/D estimate. Inspect flags before interpreting a curve. The surface table can still show the last iterate for diagnosis.</p>'+
    '<h3>Transonic flow and shock prediction</h3><p>Choose your assembly or the NACA 0012 benchmark. The Euler solver uses independent Mach, incidence and mesh settings. Select a Mach sweep to compare points on one mesh. The white sonic line bounds locally supersonic regions. Shock markers indicate sharp surface compressions near Mach 1 crossings. Review pressure jumps, convergence and grid sensitivity. Wheel to zoom, drag to pan, and use Export for the full field or surface data.</p>'+
    '<p>Euler pressure drag includes numerical dissipation. Slip walls exclude viscous drag and shock-induced separation. Reynolds number, boundary layers and trips apply only to the low-speed studies. A steady calculation cannot predict buffet.</p>'+
    '<h3>Low-speed flow model</h3><p>Linear-strength vortex panels enforce no penetration and one Kutta condition per element. Pressure integration supplies lift and nose-up moment. Nonzero Mach applies a Kármán-Tsien pressure correction. The velocity view is incompressible. Colours saturate at the displayed limits. Tracers illustrate a steady velocity field.</p>'+
    '<p>Boundary layers are marched from the stagnation region with Thwaites and Head integral methods. The current transition model, trips or laminar separation trigger transition. Immediate turbulent reattachment after laminar separation is assumed. Estimated profile drag sums Squire-Young extrapolations near the trailing edges. The last 1.5% of each chord is omitted. Turbulent separation at or beyond 95% uses the last attached point. Earlier separation suppresses total drag and L/D.</p>'+
    '<div class="warn">Displacement feedback is approximate. The low-speed model omits wake mixing, resolved bubbles, stall, shocks, full stability analysis and a coupled Euler solution. Check panel sensitivity and compare high-lift results with measurements or higher-fidelity CFD.</div>'+
    '<h3>Numerical checks and limits</h3><p>The incompressible, 220-panel symmetric Joukowski test at 5° gave C<sub>L</sub> = 0.59749 against the analytic 0.59740. The three-element example at Mach 0 gave 1.67788 and 1.67771 with 100 and 160 panels per element.</p>'+
    '<p>In one-way mode with Michel transition, for the <a target="_blank" rel="noopener" href="https://tmbwg.github.io/turbmodels/naca0012_val.html">TMR modified NACA 0012</a> at Mach 0.15, Re = 6 million and trips at 1%, lift was 12.3% higher at 10° and 19.2% higher at 15° than the <a target="_blank" rel="noopener" href="https://tmbwg.github.io/turbmodels/naca0012_val_sa.html">CFL3D Spalart-Allmaras results</a>. This is a single-section comparison. There is no experimental multi-element calibration.</p>'+
    '<h3>Further reading</h3><p><a target="_blank" rel="noopener" href="https://www.engapplets.vt.edu/fluids/vpm/vpminfo.html">Vortex panels</a> · <a target="_blank" rel="noopener" href="https://elth.ucv.ro/fisiere/anale/2011/14.pdf">Integral boundary layers</a> · <a target="_blank" rel="noopener" href="https://www.iag.uni-stuttgart.de/dateien/pdf/arbeitsgruppe-laminarwindkanal/stab96.pdf">Amplification envelope</a> · <a target="_blank" rel="noopener" href="https://web.mit.edu/drela/Public/web/mses/mses.pdf">MSES file conventions</a>. These optional links require internet access.</p>');
}
$('help').onclick=help;
