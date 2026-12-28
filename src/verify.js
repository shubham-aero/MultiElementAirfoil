'use strict';
const F=require('./solver.js'), S=require('./studies.js'),fs=require('node:fs'),assert=require('node:assert/strict');
const cp=x=>JSON.parse(JSON.stringify(x));
const nice=v=>Number.isFinite(v)?v.toFixed(7):'withheld';
let n=0,bad=0;
function check(ok,why,detail=''){
  console.log((ok?'PASS':'FAIL')+' | '+why+' | '+detail);n++;if(!ok)bad++;
}
function csvline(d){return [d.cl,d.clGamma,d.cm,d.cd,d.cpmin,d.residual].map(nice).join(', ')}
let c=F.preset('symmetric');Object.assign(c,{alpha:0,mach:0,n:160});
let r=F.solve(c);
check(Math.abs(r.cl)<1e-10&&Math.abs(r.cm)<1e-10,'NACA 0012 at zero incidence',csvline(r));
check(Math.abs(r.parts[0].bl.U.drag-r.parts[0].bl.L.drag)<1e-10,'BL symmetry',nice(r.cd));
const a=F.solve({...c,alpha:4}),b=F.solve({...c,alpha:-4});
check(Math.abs(a.cl+b.cl)<1e-10&&a.cl>.46&&a.cl<.51&&Math.abs(a.cd-b.cd)<1e-10,'NACA 0012 at +/- 4 deg',nice(a.cl)+' '+nice(b.cl));
const z=F.solve({...c,alpha:4,refX:.5});
check(Math.abs(z.cm-a.cm-.25*a.parts[0].fy)<1e-10,'Moment transport to x/c = 0.5');
const ratio=F.solve({...c,alpha:4,re:4e6});
check(ratio.cl===a.cl&&ratio.cd!==a.cd,'One-way Reynolds dependence',nice(a.cd)+' -> '+nice(ratio.cd));
const trip=cp(c);trip.elements[0].tripU=.05;let tp=F.solve(trip).parts[0].bl.U.transition;
check(tp.why==='trip'&&Math.abs(tp.x-.05)<.02,'Forced upper trip',nice(tp.x));
// Exact conformal map with a single cusp. Unit map constant, circle centre -d.
const d=.1,R=1+d,ch=2+(1+2*d)+1/(1+2*d),alpha=5;
const jou=Array.from({length:1201},(_,i)=>{const t=2*Math.PI*i/1200,x=R*Math.cos(t)-d,y=R*Math.sin(t),r2=x*x+y*y;return [x+x/r2,y-y/r2]});
const je=F.parse(F.coords(jou)).elements[0];je.x=je.y=je.angle=0;je.chord=1;
const jr=F.solve({...c,alpha,n:220,elements:[je]});
const exact=8*Math.PI*R*Math.sin(alpha*Math.PI/180)/ch;
check(Math.abs(jr.cl/exact-1)<.005,'Symmetric Joukowski, alpha 5 deg, M 0, 220 panels, analytic vs pressure',nice(exact)+' vs '+nice(jr.cl)+' ('+(100*(jr.cl/exact-1)).toFixed(4)+'%)');
for(const t of ['single','two','three','four']){
  let cfg=F.preset(t);cfg.mach=0;
  const coarse=F.solve({...cfg,n:60}),med=F.solve(cfg),fine=F.solve({...cfg,n:160});
  check(Math.abs(med.cl/fine.cl-1)<.003&&Math.abs(med.cl-fine.cl)<Math.abs(coarse.cl-fine.cl),t+' preset lift convergence 60/100/160', [coarse,med,fine].map(p=>nice(p.cl)).join(' / '));
  check(Math.abs(med.cl/med.clGamma-1)<.003&&med.residual<1e-9,t+' pressure / circulation / normal residual',nice(med.cl)+' / '+nice(med.clGamma)+' / '+med.residual.toExponential(3));
  check(Math.abs(med.parts.reduce((t,p)=>t+p.cl,0)-med.cl)<1e-10&&med.surfaces.every(p=>Number.isFinite(p.cp)),t+' finite Cp and additive loads');
}
c=F.preset();r=F.solve(c);
check(r.cautions.length&&r.cd>0&&r.parts[2].bl.U.sep?.x>=.95,'Default late-separation flag, drag estimate',nice(r.cd));
const extreme=cp(c);extreme.elements[2].angle=24;const high=F.solve(extreme);
check(high.cd===null&&high.ld===null&&high.warnings.length>0,'Earlier separation withholds drag / L/D');
check(Math.abs(high.parts[1].cl-r.parts[1].cl)>.05,'Mutual interaction from rotating flap',nice(r.parts[1].cl)+' -> '+nice(high.parts[1].cl));
const target=F.target(c,1.4);
check(Math.abs(target.cl-1.4)<1e-5&&Math.abs(F.solve({...c,alpha:target.alpha}).cl-1.4)<1e-5,'Target CL = 1.4, solved alpha',nice(target.alpha));
const reg=cp(c);F.rig(reg,2,1,.025,.0165);const g=S.getPair(reg,2);
check(Math.abs(g.gap-.0165)<1e-6&&Math.abs(g.overlap-.025)<1e-6,'Minimum-distance rigging with fixed overlap',nice(g.gap)+' / '+nice(g.overlap));
const err=cp(c);err.elements[2].x=.5;err.elements[2].y=.01;
assert.throws(()=>F.solve(err),/touch|overlap/);check(true,'Block intersecting contours');
assert.throws(()=>F.parse('Example\n1 0\n0 0'));check(true,'Block malformed data');
const md=F.parse(F.blade(c)),again=F.solve({...c,elements:md.elements});
check(md.elements.length===3&&Math.abs(again.cl-r.cl)<.01,'Blade re-import, original and repanelled CL',nice(r.cl)+' / '+nice(again.cl));
const profile=F.naca('0012',120);
const lc=F.parse('Test\n 61. 61.\n'+F.coords(profile.slice(0,61).reverse())+'\n\n'+F.coords(profile.slice(60)));
check(lc.elements.length===1&&lc.elements[0].custom.length===121,'Lednicer import');
const speed=F.flowAt(r,1e5,1e5,true);
check(Math.abs(speed[0]-r.vx)+Math.abs(speed[1]-r.vy)<1e-5,'Freestream recovery');
let maxErr=0;for(let i=0;i<200;i++){
  const x=1.65*(i%20)/20-.25,y=Math.floor(i/20)*.068-.3;
  if(r.gs.some(g=>F.inside([x,y],g.G)))continue;
  const a=F.flowAt(r,x,y),b=F.flowAt(r,x,y,true);
  maxErr=Math.max(maxErr,Math.hypot(a[0]-b[0],a[1]-b[1]));
}
check(maxErr<.01,'Display field vs analytic kernel, max sampled absolute velocity error',nice(maxErr));
const s=S.sweep(c,{key:'alpha',k:0,start:5,end:-4,step:1});
check(s.rows.length===10&&s.rows.every(x=>Number.isFinite(x.cl)),'Descending incidence sweep');
const study=S.rigStudy({...c,n:60},{k:2,j:1,first:9,last:21,g0:1,g1:3,overlap:2,count:3,objective:'cl'});
check(study.best>=0&&!study.rows[study.best].warn&&study.rows.some(d=>d.warn),'Rigging map excludes severe warnings',study.best);
const ic={...F.preset('single'),n:80,mach:0},ir=F.solve(ic);
const it=[.08,.15,.25,.4,.55,.7,.85,.93].map(x=>[x,S.valueAt(ir,0,'U',x)-(x===.4?.05:0)]);
const inv=S.inverse(ic,{k:0,side:'U',limit:.01,targets:it});
check(inv.best.rms<inv.zero.rms*.85,'Pressure matching RMS improvement',nice(inv.zero.rms)+' -> '+nice(inv.best.rms));
const html=fs.readFileSync(__dirname+'/dist/index.html','utf8');
const scripts=Array.from(html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)).map(m=>m[1]);
new Function(scripts[0]+scripts[1]+scripts[2]);new Function(scripts[0]+scripts[1]+scripts[3]);
check(scripts.length===4&&!html.includes('<script src')&&!html.includes('<link rel="stylesheet"')&&!html.includes('fetch('),'Bundle syntax and offline dependency check');
// Section interaction, machine-independent checks, and user-facing edge cases.
const cpair=F.preset('symmetric');cpair.n=80;cpair.mach=0;cpair.alpha=0;
cpair.elements=[F.element('High','0012',1,0,.25,0),F.element('Low','0012',1,0,-.25,0)];
const mirror=F.solve(cpair);
check(Math.abs(mirror.cl)<1e-7&&Math.abs(mirror.parts[0].cl)>.01&&Math.abs(mirror.parts[0].cl+mirror.parts[1].cl)<1e-7,'Two mirrored elements have equal and opposite lift',mirror.parts.map(q=>nice(q.cl)).join(' / '));
const group=F.preset('three');group.n=80;group.mach=0;
const original=F.solve(group),permuted=F.solve({...group,elements:group.elements.slice().reverse()});
check(Math.abs(original.cl-permuted.cl)<1e-8&&Math.abs(original.cm-permuted.cm)<1e-8,'Element order independence');
const rigid=cp(group);rigid.alpha+=6;
const turn=(x,y,a=6*Math.PI/180)=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];
for(const e of rigid.elements){[e.x,e.y]=turn(e.x,e.y);e.angle-=6}
[rigid.refX,rigid.refY]=turn(rigid.refX,rigid.refY);
const rot=F.solve(rigid);
check(Math.abs(original.cl-rot.cl)<1e-7&&Math.abs(original.cm-rot.cm)<1e-7,'Rigid rotation of geometry, wind and reference point');
const sub=F.solve({...group,elements:[group.elements[1]]});
check(Math.abs(sub.cl-original.parts[1].cl)>.1,'Isolated main element differs from installed main',nice(sub.cl)+' / '+nice(original.parts[1].cl));
const six=F.preset('symmetric');six.elements=Array.from({length:6},(_,i)=>F.element('E'+i,'0012',.2,i*.225,i*.025,0));six.n=60;
const combined=F.solve(six);
check(combined.parts.length===6&&combined.residual<1e-8&&Number.isFinite(combined.cl),'Six-element system, 360 panels',nice(combined.cl));
const blunt=F.naca('0012',100);blunt[0][1]=.001;blunt[100][1]=-.001;
const repaired=F.parse(F.coords(blunt));
check(repaired.notes.length===1&&repaired.elements[0].custom[0][1]===0,'Finite trailing edge closure is recorded');
const basic={...c,n:60};
for(const key of ['gap','overlap','angle','mach','re','n','cl']){
  const x=({gap:2,overlap:2,angle:11,mach:.1,re:2,n:60,cl:1.4})[key];
  const step=({gap:.5,overlap:.5,angle:1,mach:.05,re:.25,n:20,cl:.1})[key];
  const sweep=S.sweep(basic,{key,k:2,start:x,end:x+2*step,step});
  check(sweep.rows.length===3&&sweep.rows.every(r=>Number.isFinite(r.cl)),key+' sweep');
}
const flow=F.field(original,{left:-.25,w:1.6,h:.55,top:.275},120);
check(flow.q.every(Number.isFinite)&&flow.lines.length>=10,'Velocity grid and integrated streamlines',flow.lines.length);
const {runInNewContext}=require('node:vm');
const mock={postMessage:m=>{mock.output=m}};
runInNewContext(scripts[0]+'\n'+scripts[1]+'\n'+scripts[2],mock);
mock.onmessage({data:{id:1,task:'solve',c:group,o:{}}});
check(Math.abs(mock.output.result.cl-original.cl)<1e-10,'Bundled Web Worker matches module outputs');
mock.onmessage({data:{id:2,task:'solve',c:{...group,alpha:1},o:{trim:true,goal:1.22}}});
check(Math.abs(mock.output.result.cl-1.22)<1e-5,'Bundled worker trim with reused geometry');
// Displacement interaction and transition regression tests.
const visc={...F.preset('symmetric'),n:120,mach:0,alpha:0,transition:'en',ncrit:9,coupled:true};
const prep=F.prepare(visc),vc=F.solve(visc,prep),vb=vc.parts[0].bl;
const near=(a,b,tol=1e-9)=>Math.abs(a-b)<tol;
const rejects=fn=>{try{fn();return false}catch{return true}};
check(vc.interaction.converged&&vc.interaction.defect<.0005&&vc.residual<1e-8,'Converged displacement iteration and panel residual',vc.interaction.defect.toExponential(3));
check(near(vc.cl,0)&&near(vc.cm,0)&&near(vb.U.transition.x,vb.L.transition.x)&&near(vb.U.drag,vb.L.drag),'Symmetric coupled BL and loads at zero incidence',nice(vc.cd));
const pos=F.solve({...visc,alpha:4},prep),neg=F.solve({...visc,alpha:-4},prep);
check(near(pos.cl,-neg.cl)&&near(pos.cm,-neg.cm)&&near(pos.cd,neg.cd)&&pos.cd>0,'Coupled symmetry at opposite angles');
check(pos.surfaces.every(p=>Number.isFinite(p.sigma))&&pos.surfaces.some(p=>Math.abs(p.sigma)>.001)&&
  near(pos.cl,pos.interaction.baseCL,.08)&&Math.abs(pos.cm-pos.interaction.baseCm)>1e-4,'Source perturbations affect pressure and moment',nice(pos.interaction.baseCL)+' -> '+nice(pos.cl));
const early=F.solve({...visc,ncrit:3},prep),low=F.solve({...visc,alpha:4,re:1e6},prep);
check(vb.U.transition.why==='e^N'&&vb.U.transition.amp>=9&&early.parts[0].bl.U.transition.x<vb.U.transition.x&&early.cd>vc.cd,'Lower Ncrit moves upper transition upstream',nice(early.parts[0].bl.U.transition.x)+' / '+nice(vb.U.transition.x));
check(Math.abs(low.cl-pos.cl)>1e-5&&Math.abs(low.cd-pos.cd)>.00001,'Iterative loads and drag respond to Reynolds number');
const nofeedback=F.solve({...visc,alpha:4,coupled:false},prep);
check(near(nofeedback.cl,pos.interaction.baseCL)&&!nofeedback.interaction&&nofeedback.surfaces.every(p=>p.sigma===0),'One-way model preserves initial circulation solution');
const breakaway=F.solve({...visc,alpha:14,coupled:false},prep);
const branch=breakaway.parts[0].bl.U;
check(branch.transition.why==='laminar separation'&&near(branch.lamSep.x,branch.transition.x)&&branch.sep.x<.95&&branch.sep.x>branch.lamSep.x&&breakaway.cd==null&&breakaway.ld==null,'Laminar and turbulent separation are distinct and early separation withholds drag',nice(branch.lamSep.x)+' / '+nice(branch.sep.x));
const limited=F.solve({...visc,maxIter:2},prep);
check(!limited.interaction.converged&&limited.cd===null&&limited.ld===null&&limited.parts[0].cd===null&&limited.warnings.length>0,'Failure to converge withholds drag and L/D');
check(rejects(()=>F.target({...visc,maxIter:2},0,prep)),'Reject unconverged lift target');
check(rejects(()=>F.solve({...visc,ncrit:-1}))&&rejects(()=>F.solve({...visc,transition:'invalid'})),'Validate boundary-layer settings');
const multi={...F.preset('three'),coupled:true,transition:'en',ncrit:9};
const mj=F.solve(multi),mr=F.solve({...multi,elements:[...multi.elements].reverse()});
check(mj.interaction.converged&&mj.cd>0&&near(mj.cl,mr.cl)&&near(mj.cm,mr.cm)&&near(mj.cd,mr.cd),'Coupled slat, main and flap are order independent',nice(mj.cl)+' / '+nice(mj.cd));
check(Math.hypot(...F.flowAt(mj,.5,0,true))<.002,'Interior velocity near zero with vortex and source sheets');
const vals=[[.14,.135],[.5,-.14],[.9,-.2],[1.35,.1]].map(([x,y])=>{
  const [u,v]=F.flowAt(mj,x,y),[a,b]=F.flowAt(mj,x,y,true);
  return Math.hypot(u-a,v-b);
});
check(Math.max(...vals)<.01,'Displacement field expansion agrees with analytic panel kernels',nice(Math.max(...vals)));
const vo={mode:'both',re:[1e6,2e6],start:4,end:0,step:2,coupled:true,transition:'en',ncrit:9,maxIter:32,trips:[{U:.04,L:.08}]};
const before=JSON.stringify(visc),progress=[];
const vs=S.viscousPolar(visc,vo,(i,n)=>progress.push(i/n));
check(vs.rows.length===12&&vs.groups.length===4&&progress.length===12&&progress.at(-1)===1&&vs.rows.every(d=>d.solved&&d.cd>0),'Descending multi-Re free and tripped sweep with progress');
check(JSON.stringify(visc)===before&&vs.rows[0].alpha===4&&vs.rows.at(-1).alpha===0,'Polar leaves original geometry and settings unchanged');
const candidate=vs.rows.at(-1),rebuilt=S.viscousConfig(visc,vo,candidate),replayed=F.solve(rebuilt);
check(near(candidate.cl,replayed.cl)&&near(candidate.cd,replayed.cd)&&candidate.re===rebuilt.re&&rebuilt.coupled&&rebuilt.elements[0].tripU===.04,'Reopening a tripped point reproduces the analysis');
check(['U','L'].every(side=>{const t=candidate.parts[0].bl[side].transition;return t.why==='trip'&&t.x>=vo.trips[0][side]}),'Upper and lower trips are independent');
const vt=S.viscousTable(vs),col=k=>vt[0].indexOf(k);
check(vt.length===25&&vt.every(row=>row.length===vt[0].length)&&vt.at(-1)[col('trigger')]==='trip'&&vt.at(-1)[col('Re_ref')]===2e6&&vt.at(-1)[col('CD_est')]===candidate.cd,'CSV schema, both surfaces and all operating points');
const vfail=S.viscousPolar(visc,{...vo,mode:'natural',re:[1e6],maxIter:2});
check(vfail.rows.every(d=>!d.solved&&d.reason)&&S.viscousTable(vfail).slice(1).every(a=>a[col('CL')]==null&&a[col('CD_est')]==null&&a[col('messages')]),'Failed points retain messages and omit polar coefficients');
check(rejects(()=>S.viscousPolar(visc,{...vo,re:[0]}))&&rejects(()=>S.viscousPolar(visc,{...vo,step:.01}))&&rejects(()=>S.viscousPolar(visc,{...vo,trips:[{U:2,L:.1}]})),'Sweep rejects invalid Re, run size and trips');
const vGroup=S.viscousPolar(multi,{...vo,mode:'natural',re:[2e6],start:3,end:4,step:1});
check(vGroup.rows[0].parts.length===3&&near(vGroup.rows[0].cl,mj.cl)&&S.viscousTable(vGroup).length===13,'Multi-element sweep exports six branch rows per point');
mock.onmessage({data:{id:3,task:'viscousPolar',c:visc,o:vo}});
check(mock.output.result?.rows.length===vs.rows.length&&near(mock.output.result.rows.at(-1).cd,candidate.cd),'Standalone Web Worker reproduces the viscous study');
// Independent Euler checks, including the standalone worker and export schemas.
{
  const E=require('./euler.js'),foil=F.preset('symmetric'),three=F.preset('three');
  const o={mach:.8,alpha:1.25,level:1,steps:2600},original=JSON.stringify(foil);
  const fractions=[],study=E.run(foil,o,(i,n)=>fractions.push(i/n)),{geom:g,cases:[p]}=study;
  const up=p.events.find(e=>e.side==='Upper'),low=p.events.find(e=>e.side==='Lower');
  check(p.converged&&p.norm<1e-6&&p.step>=160&&fractions.at(-1)===1&&fractions.every((u,i)=>!i||u>=fractions[i-1]),
    'Euler residual convergence and progress',p.step+' steps RMS '+p.norm.toExponential(3));
  check(Math.abs(p.cl-.347)<.02&&Math.abs(p.cdp-.02221)<.002,'NACA 0012 Euler at Mach 0.8, 1.25 deg vs published coefficients',nice(p.cl)+' '+nice(p.cdp));
  check(up?.u>.58&&up.u<.68&&up.m1>1&&up.m2<1&&up.ratio>1.4&&up.dcp>0&&up.width<.02&&p.strongest===up,
    'Upper compression near x/c 0.64',nice(up?.u)+' p2/p1 '+nice(up?.ratio));
  check(low?.status==='Weak candidate'&&low.u<up.u&&low.ratio<up.ratio,'Weaker lower compression is labelled separately',nice(low?.u));
  check([p.cp,p.M,p.pt,p.P,p.U,p.V,p.D].every(a=>a.length===g.x.length&&a.every(Number.isFinite))&&
    p.D.every(d=>d>0)&&p.P.every(v=>v>0)&&near(p.pt[g.nw],1)&&near(p.M[g.nw],o.mach)&&near(p.cp[g.nw],0),
    'Finite states, positive pressure and density, free-stream normalisation');
  check(JSON.stringify(foil)===original&&p.surfaces.every(s=>s.row[0].u<.001&&s.row.at(-1).u>.999),'Local chord orientation and unchanged panel case');
  const fine=E.run(foil,{...o,level:2}).cases[0];
  check(fine.converged&&Math.abs(fine.strongest.u-up.u)<.025&&Math.abs(fine.cl-p.cl)<.02&&Math.abs(fine.cdp-p.cdp)<.002,
    'NACA 0012 Standard to Fine refinement',nice(fine.cl)+' '+nice(fine.cdp)+' x/c '+nice(fine.strongest?.u));
  const sub=E.run(foil,{...o,mach:.5,alpha:0,level:0}).cases[0];
  check(sub.converged&&Math.abs(sub.cl)<.003&&Math.abs(sub.cdp)<.003&&sub.peak<1&&!sub.events.length&&!sub.pockets.length,
    'Subcritical symmetric section has no shock',nice(sub.cl)+' '+nice(sub.cdp));
  const set=E.run(three,{...o,level:0,alpha:0,mach:.64}),q=set.cases[0];
  check(q.converged&&q.loads.length===3&&q.surfaces.length===6&&q.strongest?.k===1&&q.strongest?.side==='Upper'&&q.strongest?.u>.65&&q.strongest?.u<.82,
    'Three-element main upper shock at Mach 0.64',nice(q.strongest?.u));
  check(['cl','cdp','cm'].every(k=>near(q[k],q.loads.reduce((s,d)=>s+d[k],0))),'All pressure loads add to the assembly in reference coordinates');
  const incomplete=E.run(foil,{...o,steps:100,level:0,sweep:true,end:.78,increment:.02});
  check(incomplete.cases.length===2&&incomplete.cases[1].mach===.78&&incomplete.cases.every(a=>!a.converged&&!a.events.length&&a.history?.length)
    &&E.table(incomplete).slice(1).every(a=>a[9]==null)&&E.table(incomplete,'loads').length===1,'Descending sweep retains diagnostics and suppresses unconverged loads and candidates');
  check(['summary','loads','surfaces','shocks','history'].every(k=>{const rows=E.table(study,k);return rows.length>1&&rows.every(row=>row.length===rows[0].length)}),
    'Euler CSV columns and populated rows');
  const vtk=E.vtk(g,p);
  check(vtk.includes('CELLS '+g.tri.length/3+' '+g.tri.length/3*4)&&vtk.includes('POINT_DATA '+g.x.length)&&vtk.includes('VECTORS velocity_ainf')&&!/NaN|undefined/.test(vtk),
    'Unstructured VTK topology and nodal data');
  const overlap=F.preset('two');overlap.elements[1]={...overlap.elements[0]};
  check(rejects(()=>E.run(overlap,o))&&rejects(()=>E.plan(foil,{...o,mach:1}))&&rejects(()=>E.plan(foil,{...o,sweep:true,end:.9,increment:.001}))
    &&rejects(()=>E.plan(foil,{...o,alpha:16}))&&rejects(()=>E.plan(foil,{...o,level:-1})),'Mesh, operating bounds and sweep-size guards');
  mock.onmessage({data:{id:4,task:'euler',c:foil,o:{...o,steps:100,level:0}}});
  const last=mock.output.result?.cases[0];
  check(!last?.converged&&near(last?.norm,incomplete.cases[0].norm)&&!!last?.history,'Bundled Euler worker agrees with direct module at step limit');
}
// The design regressions use reproducible synthetic targets, not measured data.
{
  const D=require('./design.js'),foil=F.preset('single'),three=F.preset('three');
  foil.n=72;three.n=60;
  const original=JSON.stringify(foil),opts=D.defaults(foil,'inverse');
  opts.variables=[D.variable(foil,0,'U',.26),D.variable(foil,0,'L',.49),D.variable(foil,0,'B',.73)];
  opts.points.push({...opts.points[0],value:1,weight:2,re:1.5e6});
  const target=D.build(foil,opts,[.25,-.17,.1]);
  opts.targets=opts.points.flatMap((p,point)=>['U','L'].map(side=>({k:0,point,side,rows:[.06,.12,.23,.33,.51,.67,.8,.94].map(x=>[x,0,x===.33?3:1])})));
  opts.targets=D.read(target,opts);
  const inverseStudy=D.run(foil,opts),fit=inverseStudy.rows[inverseStudy.best];
  check(fit.value<.001&&fit.value<.1*inverseStudy.rows[0].value&&fit.samples.length===4,'Two-point upper and lower pressure recovery',nice(inverseStudy.rows[0].value)+' -> '+nice(fit.value));
  check(fit.b.every((x,j)=>Math.abs(x-[.25,-.17,.1][j])<.03),'Synthetic shape coefficients recovered',fit.b.map(nice).join(', '));
  const pressure=D.pressures(inverseStudy,fit.index);
  check(pressure.length===33&&pressure.every(t=>t.length===9)&&pressure.slice(1).every(t=>near(t[7]-t[4],t[8])),'Pressure export contains weighted station targets and residuals');
  const text=D.parseTargets('x_local,Cp,weight\n0.4, -1.2, 2\n0.1 -0.6');
  check(text[0][0]===.1&&text[0][2]===1&&text[1][2]===2&&rejects(()=>D.parseTargets('.1 0\n.1 .2'))&&rejects(()=>D.parseTargets('.1,2\n.2,,1')),'Target import sorts stations and rejects duplicates and missing values');
  const q=D.defaults(three,'optimise');q.budget=24;q.objective='cl';q.limits.cl=1.5;q.limits.cm=.24;
  const before=JSON.stringify(three),m=[],s=D.run(three,q,(i,n)=>m.push(i/n)),a=s.rows[s.best];
  check(s.rows.length<=q.budget&&a?.feasible&&a.value>s.rows[0].value+.001&&a.gap>=q.limits.gap,'Three-element lift search with shape and slot constraints',nice(s.rows[0].cl)+' -> '+nice(a?.cl));
  check(m.at(-1)===1&&m.every((v,i)=>v>=0&&v<=1&&(!i||v>=m[i-1]))&&JSON.stringify(three)===before&&JSON.stringify(foil)===original,'Design progress, budget and immutable baselines');
  check(s.rows.every(a=>a.b.every((x,i)=>x>=q.variables[i].min&&x<=q.variables[i].max))&&s.rows.every(a=>a.best<0||s.rows[a.best].feasible),'Search respects all variable bounds and only ranks feasible points');
  const applied=F.solve(D.candidate(s,s.best));
  check(near(applied.cl,a.cl)&&near(applied.cm,a.cm)&&near(applied.cd,a.cd),'Reopening a selected geometry reproduces its loads');
  const refined=D.checkResolution(three,q,a.b),rerun=F.solve({...D.candidate(s,s.best),n:90});
  check(refined.n===90&&near(refined.rows[1].cl,rerun.cl)&&near(refined.rows[0].cl,F.solve({...three,n:90}).cl),'Refinement preserves the exact selected assembly and checks both cases');
  check(rejects(()=>D.checkResolution({...foil,n:260},opts,fit.b)),'Maximum resolution prevents a redundant refinement');
  const front=s.rows.filter(a=>a.feasible&&a.cd!=null);
  check(s.front.length>0&&s.front.every(i=>!front.some(b=>b.cd<=s.rows[i].cd&&b.cl>=s.rows[i].cl&&(b.cd<s.rows[i].cd||b.cl>s.rows[i].cl))),'Sampled lift and drag frontier is non-dominated');
  const blank=D.run(foil,{...D.defaults(foil,'optimise'),budget:5,limits:{...opts.limits,cl:5}});
  check(blank.best===-1&&!blank.front.length&&blank.rows.every(a=>!a.feasible)&&rejects(()=>D.candidate(blank,0)),'Infeasible study leaves no winner or applicable geometry');
  const multi=D.defaults(foil,'optimise');
  multi.points=[{mode:'cl',value:.55,re:2e6,mach:.12,weight:2},{mode:'cl',value:.8,re:3e6,mach:.16,weight:1}];
  multi.objective='cd';multi.budget=14;
  const pol=D.run(foil,multi),win=pol.rows[pol.best],tbl=D.table(pol);
  check(win.feasible&&win.cases.every((a,i)=>near(a.cl,multi.points[i].value,1e-5))&&near(win.value,(2*win.cases[0].cd+win.cases[1].cd)/3),'Constrained multi-point drag objective at fixed lift',nice(win.cd));
  check(near(F.solve(D.candidate(pol,pol.best,1)).cl,.8,1e-5)&&tbl.length===1+pol.rows.length*2&&tbl.every(row=>row.length===tbl[0].length),'Selected point, solved incidence and trial export agree');
  const shape=D.build(foil,{variables:[D.variable(foil,0,'T',.4,2)]},[-2]);
  check(D.metrics(shape.elements[0]).widths[39]<D.metrics(foil.elements[0]).widths[39]-.019,'Symmetric thickness delta changes full local thickness');
  const narrow=D.run(foil,{...D.defaults(foil,'optimise'),budget:6,limits:{...opts.limits,thickness:100,area:100},variables:[D.variable(foil,0,'T',.4,2)]});
  check(narrow.rows.some(a=>a.valid&&!a.feasible&&a.thickness<99&&a.area<100)&&narrow.rows[narrow.best].feasible,'Section area and station thickness guards reject thinning');
  const variable=(k,type,j)=>({...D.variable(three,k,type),j});
  check(rejects(()=>D.validate(three,{...q,variables:[variable(1,'gap',2),variable(2,'gap',1)]}))&&
    rejects(()=>D.validate(three,{...q,variables:[variable(2,'gap',1),variable(2,'y')]}))&&
    rejects(()=>D.validate(foil,{...multi,objective:'cl'}))&&rejects(()=>D.validate(foil,{...opts,budget:4000}))&&
    rejects(()=>D.validate(foil,{...opts,targets:opts.targets.concat(opts.targets)})),'Reject cyclic and conflicting controls, fixed lift objectives, excess budgets and duplicate curves');
  const baseline=F.preset('three'),choose=[D.variable(baseline,2,'angle'),D.variable(baseline,2,'gap'),D.variable(baseline,2,'overlap')];
  const shifted=D.build(baseline,{variables:choose},[2,.5,-.3]);
  const old=S.getPair(baseline,2),now=S.getPair(shifted,2);
  check(near(now.gap-old.gap,.005,1e-6)&&near(now.overlap-old.overlap,-.003)&&shifted.elements[2].angle===17,'Simultaneous gap, overlap and deflection adjustments');
  const trialOpts={...D.defaults(foil,'optimise'),budget:6,objective:'cl'};
  mock.onmessage({data:{id:5,task:'designRun',c:foil,o:trialOpts}});
  const wk=mock.output.result,nd=D.run(foil,trialOpts);
  check(wk?.best===nd.best&&near(wk.rows[wk.best].cl,nd.rows[nd.best].cl),'Standalone design worker agrees with direct search');
  mock.onmessage({data:{id:6,task:'readTargets',c:target,o:opts}});
  check(near(mock.output.result?.[1].rows[2][1],opts.targets[1].rows[2][1]),'Worker samples the requested pressure stations');
  mock.onmessage({data:{id:7,task:'designCheck',c:foil,o:{settings:trialOpts,b:nd.rows[nd.best].b}}});
  check(mock.output.result?.n===108&&mock.output.result.rows.length===2,'Standalone refinement worker returns both designs');
  const transOpts={...D.defaults(foil,'optimise'),flow:'euler',level:0,steps:100,objective:'cd',budget:4,points:[{mode:'alpha',value:1.25,mach:.8,re:2e6,weight:1}]};
  const unconverged=D.run(foil,transOpts);
  check(unconverged.best<0&&unconverged.rows.every(t=>!t.valid&&t.reasons[0].includes('converge')),'Non-converged Euler trials cannot enter rankings');
}
console.log(n+' tests, '+bad+' failures. These are numerical checks, not wind-tunnel validation.');process.exitCode=bad?1:0;
