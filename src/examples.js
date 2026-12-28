/* Reproduce the included inputs and a separate RANS comparison with Node.js. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const F=require('./solver.js'),S=require('./studies.js');
const folder=path.join(__dirname,'examples');fs.mkdirSync(folder,{recursive:true});
const write=(f,t)=>fs.writeFileSync(path.join(folder,f),t);
function save(name,c) {
  write(name+'.json',JSON.stringify({format:'MultiElementAirfoil/1',config:c,trim:false,goal:1,importNotes:[]},null,2)+'\n');
}
const single=F.preset('symmetric'),three=F.preset('three');
save('NACA0012',single);save('Slat_Main_Flap',three);
write('blade.three',F.blade(three));write('NACA2412.dat','NACA 2412 (closed TE)\n'+F.coords(F.naca('2412',200))+'\n');
const clean=F.preset('three');clean.elements[2].angle=11;
save('Mild_Flap',clean);
let rows=[['alpha_deg','CL','CD_est','L_over_D_est','Cm','Cp_min','CL_slat','CL_main','CL_flap','flags']];
for(const p of S.sweep(three,{key:'alpha',k:2,start:-4,end:12,step:1}).rows){
  rows.push([p.x,p.cl,p.cd,p.ld,p.cm,p.cpmin,...p.parts.map(q=>q.cl),'"'+p.flags.join(' ')+'"']);
}
write('Three_element_sweep.csv',rows.map(a=>a.join(',')).join('\n')+'\n');
const rg=S.rigStudy(three,{k:2,j:1,first:7,last:23,g0:1.43,g1:4.43,overlap:2.2,count:5,objective:'cl'});
rows=[['deflection_deg','gap_pct','overlap_pct','CL','CD_est','L_over_D_est','Cm','Cp_min','warnings','best_eligible']];
rg.rows.forEach((p,i)=>rows.push([p.angle,p.gap,rg.o.overlap,p.cl,p.cd,p.ld,p.cm,p.cpmin,'"'+p.flags.join(' ')+'"',i===rg.best?'yes':'no']));
write('Flap_rigging.csv',rows.map(a=>a.join(',')).join('\n')+'\n');
// Use the TMR definition at https://tmbwg.github.io/turbmodels/naca0012_val.html
// Compare with https://tmbwg.github.io/turbmodels/naca0012_val_sa.html
// The turbulent RANS reference is an external comparison, not an acceptance criterion.
const c={...F.preset('symmetric'),n:200,mach:.15,re:6000000,alpha:10};
const E=c.elements[0];E.name='TMR 0012';E.code='DAT';E.tripU=E.tripL=.01;
E.custom=Array.from({length:1001},(_,i)=>{
  const x=(1+Math.cos(2*Math.PI*i/1000))/2;
  const y=.594689181*(.298222773*Math.sqrt(x)-.127125232*x-.357907906*x*x+.291984971*x**3-.105174606*x**4);
  return [x,(i===0||i===1000)?0:i<500?y:-y];
});
save('TMR0012_comparison',c);
const refs=[[0,0,.00819],[10,1.0909,.01231],[15,1.5461,.02124]];
rows=[['alpha_deg','MultiElementAirfoil_CL','CFL3D_SA_CL','CL_difference_pct','MultiElementAirfoil_CD_est','CFL3D_SA_CD','CD_difference_pct','flags']];
for(const [alpha,cl,cd] of refs){
  const r=F.solve({...c,alpha});
  rows.push([alpha,r.cl,cl,cl?(r.cl/cl-1)*100:null,r.cd,cd,r.cd?(r.cd/cd-1)*100:null,'"'+[...r.warnings,...r.cautions].join(' ')+'"']);
}
write('TMR0012_comparison.csv',rows.map(a=>a.join(',')).join('\n')+'\n');
console.table(rows);

// Reproduce the structured comparisons available in the viscous polar tab.
const putCSV=(name,table)=>write(name,table.map(row=>row.map(v=>v==null?'':typeof v==='number'?v:
  '"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n')+'\n');
const visInputs={mode:'both',re:[1e6,2e6,4e6],start:-2,end:10,step:1,coupled:true,
  transition:'en',ncrit:9,maxIter:32,trips:three.elements.map(()=>({U:.05,L:.05}))};
const hl={...three,coupled:true,transition:'en',ncrit:9,maxIter:32};
write('Viscous_high_lift.json',JSON.stringify({format:'MultiElementAirfoil/1',config:hl,
  trim:false,goal:1,importNotes:[],viscousPolar:visInputs},null,2)+'\n');
const polar=S.viscousPolar(hl,visInputs);
putCSV('Viscous_high_lift.csv',S.viscousTable(polar));
const comparison=[['alpha_deg','converged','CL_one_way','CL_iterative','CL_CFL3D','CL_difference_pct',
  'CD_one_way','CD_iterative','CD_CFL3D','CD_difference_pct','iterations','defect','notes']];
for(const [alpha,cl,cd] of refs){
  const f=F.solve({...c,alpha,transition:'en',ncrit:9,coupled:true});
  const ini=F.solve({...c,alpha,transition:'en',ncrit:9,coupled:false});
  const ok=f.interaction.converged;
  comparison.push([alpha,String(ok),ini.cl,ok?f.cl:null,cl,ok&&cl?100*(f.cl/cl-1):null,ini.cd,f.cd,
    cd,f.cd?100*(f.cd/cd-1):null,f.interaction.iterations,f.interaction.defect,[...f.warnings,...f.cautions,...f.notes].join(' ')]);
}
putCSV('TMR0012_viscous.csv',comparison);

// The Euler study has independent free-stream inputs. Keep the panel case usable.
const Euler=require('./euler.js');
for(const [name,config,options] of [
  ['Transonic_NACA0012',F.preset('symmetric'),{mach:.8,alpha:1.25,level:1,sweep:false,end:.84,increment:.02}],
  ['Transonic_three',F.preset('three'),{mach:.6,alpha:0,level:0,sweep:true,end:.68,increment:.04}]
]){
  const transonic={...options,demo:false,steps:2600};
  write(name+'.json',JSON.stringify({format:'MultiElementAirfoil/1',config,trim:false,goal:1,
    activeStudy:'transonic',transonic},null,2)+'\n');
  const study=Euler.run(config,transonic);
  if(!study.cases.every(a=>a.converged))throw Error('Example did not converge '+name);
  putCSV(name+'.csv',Euler.table(study));
  putCSV(name+'_shocks.csv',Euler.table(study,'shocks'));
}

// Reproducible design projects and trial archives for offline use.
const D=require('./design.js');
function designCase(name,config,designStudy){
  write(name+'.json',JSON.stringify({format:'MultiElementAirfoil/1',config,trim:false,goal:1,
    activeStudy:'design',designStudy},null,2)+'\n');
  const result=D.run(config,designStudy);
  if(result.best<=0)throw Error('Design example has no improving trial '+name);
  const best=result.rows[result.best];
  putCSV(name+'_trials.csv',D.table(result));
  if(designStudy.mode==='inverse')putCSV(name+'_pressures.csv',D.pressures(result,result.best));
  const check=D.checkResolution(config,designStudy,best.b);
  const report=[['panels','trial','feasible','objective','CL','CD','Cm','LD','notes']];
  for(const [n,rows] of [[config.n,[result.rows[0],best]],[check.n,check.rows]]){
    rows.forEach((a,i)=>report.push([n,i?result.best:0,a.feasible,a.value,a.cl,a.cd,a.cm,a.ld,a.reasons.concat(a.flags).join(' ')]));
  }
  putCSV(name+'_check.csv',report);
  write(name+'_candidate.json',JSON.stringify({format:'MultiElementAirfoil/1',config:D.candidate(result,result.best),
    trim:false,goal:1,activeStudy:'analysis'},null,2)+'\n');
}
{
  const c=F.preset('single'),o=D.defaults(c,'inverse');
  o.variables=[D.variable(c,0,'U',.26),D.variable(c,0,'L',.49),D.variable(c,0,'B',.73)];
  o.points.push({...o.points[0],value:1,weight:2,re:1.5e6});
  const target=D.build(c,o,[.25,-.17,.1]);
  o.targets=o.points.flatMap((p,point)=>['U','L'].map(side=>({k:0,point,side,
    rows:[.06,.12,.23,.33,.51,.67,.8,.94].map(x=>[x,0,x===.33?3:1])})));
  o.targets=D.read(target,o);
  putCSV('Inverse_target.csv',[['x_local','Cp','weight'],...o.targets[0].rows]);
  designCase('Inverse_two_points',c,o);
}
{
  const c=F.preset('three'),o=D.defaults(c,'optimise');
  designCase('Optimise_slat_main_flap',c,o);
}
