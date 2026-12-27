/* Numerical experiments. This module runs in a local Web Worker. */
'use strict';
const Studies=(()=>{
const F=typeof Aero==='undefined'?require('./solver.js'):Aero;
const copy=c=>JSON.parse(JSON.stringify(c));
const flags=r=>[...r.warnings,...r.cautions];
function row(r){
  return {alpha:r.alpha,cl:r.cl,cm:r.cm,cd:r.cd,ld:r.ld,cpmin:r.cpmin,cdp:r.cdp,clGamma:r.clGamma,
    reason:r.interaction?.reason,residual:r.residual,flags:flags(r),notes:r.notes,warn:r.warnings.length,parts:r.parts};
}
function getPair(c,k){
  if(c.elements.length<2)throw Error('Add a second element to adjust a slot.');
  const j=F.adjacent(c,k),pairs=F.inspect(F.geometry(c)).pairs;
  return {...pairs.find(d=>d.i===Math.min(k,j)&&d.j===Math.max(k,j)),other:j};
}
function setParam(c,k,key,x){
  const z=copy(c),e=z.elements[k];
  if(key==='n')z.n=Math.round(x/2)*2;
  else if(key==='angle')e.angle=x;
  else if(key==='gap'||key==='overlap'){
    const d=getPair(c,k);F.rig(z,k,d.other,key==='overlap'?x/100:d.overlap,key==='gap'?x/100:d.gap);
  }else if(key==='re')z.re=x*1e6;
  else if(key==='cl')z.alpha=F.target(z,x).alpha;
  else if(['alpha','mach'].includes(key))z[key]=x;
  else throw Error('Unknown sweep parameter.');
  return z;
}
function sweep(c,o,progress=()=>{}){
  const {k,key,start,end,step}=o;
  if(![start,end,step].every(Number.isFinite)||step===0||start===end)throw Error('Set two different endpoints and a nonzero increment.');
  const count=Math.floor(Math.abs((end-start)/step)+1e-7)+1;
  if(count<2||count>151)throw Error('Choose a sweep with 2 to 151 points.');
  const pre=['alpha','re','mach','cl'].includes(key)?F.prepare(c):null;
  const rows=[];
  for(let i=0;i<count;i++){
    const x=+(start+i*Math.abs(step)*Math.sign(end-start)).toFixed(8);
    try{
      let z=key==='cl'?c:setParam(c,k,key,x);
      const r=key==='cl'?F.target(z,x,pre):F.solve(z,pre);
      rows.push({...row(r),x:key==='n'?z.n:x});
    }catch(e){rows.push({x,error:e.message,flags:[e.message],notes:[],warn:1})}
    progress(i+1,count);
  }
  return {rows,c,o};
}
function rigStudy(c,o,progress=()=>{}){
  let {k,j,first,last,g0,g1,overlap,count,objective}=o;
  if(k===j||!c.elements[j])throw Error('Select two different elements.');
  if(![first,last,g0,g1,overlap,count].every(Number.isFinite)||first>=last||g0>=g1||g0<.02||g1>50||first< -85||last>85||!Number.isInteger(count)||count<2||count>11)throw Error('Use increasing deflections and gaps between 0.02 and 50%.');
  const rows=[];let best=-1;
  for(let a=0;a<count;a++)for(let b=0;b<count;b++){
    const angle=first+(last-first)*a/(count-1),gap=g0+(g1-g0)*b/(count-1);
    const z=copy(c);z.elements[k].angle=angle;
    try{
      F.rig(z,k,j,overlap/100,gap/100);
      const r=F.solve(z),p={...row(r),angle,gap,element:z.elements[k]};
      p.value=objective==='moment'?Math.abs(r.cm):r[objective];
      const minimize=['cd','moment'].includes(objective);
      const candidate=Number.isFinite(p.value)&&!r.warnings.length;
      if(candidate&&(best<0||(minimize?p.value<rows[best].value:p.value>rows[best].value)))best=rows.length;
      rows.push(p);
    }catch(e){rows.push({angle,gap,error:e.message,flags:[e.message],warn:1})}
    progress(rows.length,count*count);
  }
  return {c,o,rows,best};
}
function valueAt(r,k,side,u){
  let v=r.surfaces.filter(p=>p.k===k&&p.side===side);
  if(side==='U')v.reverse();
  for(let i=1;i<v.length;i++)if(v[i].u>=u){
    const t=F.clamp((u-v[i-1].u)/(v[i].u-v[i-1].u||1),0,1);
    return v[i-1].cp*(1-t)+v[i].cp*t;
  }
  return v.at(-1).cp;
}
function inverse(c,o,progress=()=>{}){
  const {k,side,targets,limit}=o;
  if(!targets||targets.length<2||targets.length>60||!targets.every(t=>t.length===2&&t.every(Number.isFinite)&&t[0]>=.02&&t[0]<=.98&&t[1]<1.4&&t[1]>-50))throw Error('Supply 2 to 60 target pairs. Use local x/c between 0.02 and 0.98.');
  if(!(limit>=.0005&&limit<=.03))throw Error('Set a mode limit between 0.05 and 3%.');
  const pos=[.08,.23,.45,.67,.86],m=pos.length;
  if(c.elements[k].shape.length+m>24)throw Error('Clear or consolidate existing shape modes first.');
  function evaluate(b){
    let z=copy(c);z.elements[k].shape.push(...b.map((a,i)=>({a,x:pos[i],side})));
    const r=F.solve(z);
    if(r.interaction&&!r.interaction.converged)throw Error('Pressure matching needs a converged solution. Reduce incidence or switch to one-way mode.');
    if(r.cpmin<=r.critical)throw Error('Sonic limit reached. Reduce Mach.');
    const samples=targets.map(([u])=>valueAt(r,k,side,u)),d=samples.map((x,i)=>x-targets[i][1]);
    return {d,b,samples,rms:Math.sqrt(d.reduce((s,v)=>s+v*v,0)/d.length),z,r:row(r)};
  }
  const zero=evaluate(pos.map(()=>0));let best=zero;const history=[best.rms];
  for(let iter=0;iter<7;iter++){
    const J=pos.map((_,i)=>{
      let b=best.b.slice(),h=.00012;b[i]+=h;
      let trial;
      try{trial=evaluate(b)}catch{b[i]-=2*h;h=-h;trial=evaluate(b)}
      return trial.d.map((v,k)=>(v-best.d[k])/h);
    });
    const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
    const A=J.map((v,i)=>J.map((w,j)=>dot(v,w)+(i===j?1.5:0)));
    const step=F.factor(A)(J.map(v=>-dot(v,best.d)));
    let improved=false;
    for(const f of [1,.5,.25,.125,.0625]){
      const b=best.b.map((v,i)=>F.clamp(v+f*step[i],-limit,limit));
      try{let t=evaluate(b);if(t.rms<best.rms-1e-7){best=t;improved=true;break}}catch{}
    }
    history.push(best.rms);progress(iter+1,7);
    if(!improved||best.rms<.0001)break;
  }
  return {c,o,zero,best,history};
}
// A series combines one reference Reynolds number and one trip schedule.
// Use this same constructor when opening a saved operating point in Analysis.
function viscousConfig(c,o,{alpha,re,tripped}){
  const z={...c,viscous:true,coupled:o.coupled,transition:o.transition,ncrit:o.ncrit,
    maxIter:o.maxIter??32,alpha,re};
  z.elements=c.elements.map((e,k)=>({...e,tripU:tripped?o.trips[k].U:1,tripL:tripped?o.trips[k].L:1}));
  return z;
}
function viscousPlan(c,o){
  const {start,end,step,re,mode,trips}=o;
  if(![start,end,step].every(Number.isFinite)||Math.max(Math.abs(start),Math.abs(end))>30||step<.01||start===end)
    throw Error('Set two different angles from −30° to 30° and a positive step of at least 0.01°.');
  if(!(Array.isArray(re)&&re.length>=1&&re.length<=5&&new Set(re).size===re.length&&
    re.every(x=>Number.isFinite(x)&&x>=10000&&x<=1e8)))
    throw Error('Enter 1 to 5 distinct Reynolds numbers between 0.01 and 100 million.');
  if(!['natural','tripped','both'].includes(mode)||!['en','michel'].includes(o.transition)||
     typeof o.coupled!=='boolean'||!Number.isFinite(o.ncrit))throw Error('Check the transition and displacement settings.');
  if(mode!=='natural'){
    if(!Array.isArray(trips)||trips.length!==c.elements.length||
      !trips.every(p=>p&&[p.U,p.L].every(x=>Number.isFinite(x)&&x>=0&&x<=1)))
      throw Error('Each upper and lower trip must be between 0 and 1 local chord.');
    if(trips.every(t=>t.U===1&&t.L===1))throw Error('Choose a trip below 1 on at least one surface or select natural transition.');
  }
  const groups=re.flatMap((v,k)=>(mode==='both'?[false,true]:[mode==='tripped']).map(tripped=>({re:v,k,tripped})));
  const count=1+Math.floor(Math.abs(end-start)/step+1e-8),total=count*groups.length;
  if(count<2||total>450)throw Error('Use at least two angles and at most 450 operating points across all curves.');
  const initial=viscousConfig(c,o,{...groups[0],alpha:start});
  F.check(initial);
  return {groups,count,total,initial};
}
function viscousPolar(c,o,progress=()=>{}){
  const {groups,count,total,initial}=viscousPlan(c,o);
  const {start,end,step}=o;
  const pre=F.prepare(initial),rows=[];
  for(const [group,g] of groups.entries())for(let j=0;j<count;j++){
    const alpha=+(start+Math.sign(end-start)*step*j).toFixed(8);
    const key={alpha,group,re:g.re,tripped:g.tripped,idx:rows.length};
    try{
      const run=F.solve(viscousConfig(c,o,key),pre);
      const t=run.interaction;
      const solved=(!t||t.converged)&&run.cpmin>run.critical&&run.parts.every(p=>p.bl);
      rows.push({...key,...row(run),solved,cdF:run.cdF,iterations:t?.iterations,
        defect:t?.defect,reason:t?.reason,baseCL:t?.baseCL,baseCm:t?.baseCm});
    }catch(e){rows.push({...key,solved:false,error:e.message,flags:[e.message],notes:[],warn:1})}
    progress(rows.length,total);
  }
  return {c,o,groups,rows};
}
function viscousTable({c,o,rows}){
  const data=[['alpha_deg','Re_ref','Mach','panels_per_element','interaction','iteration_limit',
    'iterations','max_source_defect','status','transition_model','Ncrit','trip_schedule',
    'CL','CD_est','LD_est','Cm','CD_friction_integral','Cp_min','CL_initial','Cm_initial',
    'element_number','element','Re_element','branch','trip_xc','transition_xc','trigger','transition_Re_theta',
    'N_end_laminar','laminar_sep_xc','turbulent_sep_xc','last_attached_xc','CD_branch_est',
    'CD_friction_branch','peak_H','normal_residual','messages']];
  for(const d of rows){
    const status=d.error?'error':!d.solved?d.reason||'outside model':d.cd==null?'no drag':
      d.flags.length?'caution':'solved';
    for(const [k,e] of c.elements.entries())for(const side of ['U','L']){
      const b=d.parts?.[k].bl?.[side],t=b?.transition;
      data.push([d.alpha,d.re,c.mach,c.n,o.coupled?'iterative':'one-way',o.coupled?(o.maxIter??32):null,
        d.iterations,d.defect,status,o.transition,o.transition==='en'?o.ncrit:null,d.tripped?'prescribed':'free',
        d.solved?d.cl:null,d.cd,d.ld,d.solved?d.cm:null,d.solved?d.cdF:null,d.solved?d.cpmin:null,d.baseCL,d.baseCm,
        k+1,e.name,d.re*e.chord,side==='U'?'upper':'lower',d.tripped?o.trips[k][side]:1,
        t?.x,t?.why,t?.rt,b?.amp,b?.lamSep?.x,b?.sep?.x,b?.end,d.solved?b?.drag:null,d.solved?b?.cdF:null,
        b?.peakH,d.residual,[...d.flags,...d.notes].join(' ')]);
    }
  }
  return data;
}
return {viscousPlan,viscousPolar,viscousConfig,viscousTable,sweep,rigStudy,inverse,getPair,valueAt,setParam};
})();
if(typeof module!=='undefined')module.exports=Studies;
