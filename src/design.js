// Constrained section design. Each trial is built from the immutable starting geometry.
// The same implementation runs in Node.js, the UI and the local calculation worker.
'use strict';
const Designer=(()=>{
const F=typeof Aero==='undefined'?require('./solver.js'):Aero;
const S=typeof Studies==='undefined'?require('./studies.js'):Studies;
const E=typeof Euler==='undefined'?require('./euler.js'):Euler;
const copy=a=>JSON.parse(JSON.stringify(a)),clamp=F.clamp;
const shapeTypes=['U','L','B','T'],slotTypes=['gap','overlap'];
const types={U:'Upper bump',L:'Lower bump',B:'Camber',T:'Thickness',angle:'Deflection',chord:'Chord',x:'LE x',y:'LE y',gap:'Gap',overlap:'Overlap'};
const objectives={ld:'Maximise L/D',cd:'Minimise drag',cl:'Maximise lift',moment:'Minimise |Cm|',cpmin:'Reduce peak suction',target:'Match CL'};
const isShape=v=>shapeTypes.includes(v.type),isSlot=v=>slotTypes.includes(v.type);
const number=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const mean=(rows,w)=>rows.reduce((s,v,i)=>s+v*w[i],0)/w.reduce((s,v)=>s+v,0);
const validIndex=(i,a)=>Number.isInteger(i)&&i>=0&&i<a.length;
const panelPoint=c=>({mode:'alpha',value:c.alpha,re:c.re,mach:c.mach,weight:1});
const main=c=>c.elements.reduce((i,e,k)=>e.chord>c.elements[i].chord?k:i,0);
function variable(c,k,type,x=.4,limit=null){
  const span=limit??({angle:4,chord:2,x:1,y:1,gap:1,overlap:1}[type]??.65);
  const v={type,k,min:-span,max:span};
  if(isShape(v))v.x=x;
  if(isSlot(v))v.j=F.adjacent(c,k);
  return v;
}
function defaults(c,mode){
  const k=main(c),inverse=mode==='inverse',m=c.elements.length>1;
  const variables=inverse?[.08,.23,.45,.67,.86].map(x=>variable(c,k,'U',x,1)):
    [.18,.42,.72].map(x=>variable(c,k,'B',x));
  if(m&&!inverse){
    const j=c.elements.reduce((i,e,k)=>e.x>c.elements[i].x?k:i,0);
    for(const t of ['angle','gap','overlap'])variables.push(variable(c,j,t));
  }
  return {mode,flow:'panel',level:0,steps:2400,points:[panelPoint(c)],variables,targets:[],
    budget:inverse?44:48,objective:c.viscous?'ld':'cl',targetCL:1,
    limits:{thickness:85,area:90,gap:m?.5:0,cl:null,cd:null,cm:null,cpmin:null}};
}
function validatePoints(c,o){
  F.check(c);
  const euler=o.flow==='euler';
  if(!['panel','euler'].includes(o.flow)||!Array.isArray(o.points)||!number(o.points.length,1,4))
    throw Error('Choose a solver and one to four operating points.');
  for(const p of o.points){
    if(!p||!['alpha','cl'].includes(p.mode)||!number(p.weight,.001,1000)||!number(p.re,1e4,1e8))throw Error('Check the operating conditions and positive weights.');
    if(euler){
      if(p.mode!=='alpha')throw Error('Use fixed incidence for Euler design.');
      E.plan(c,{alpha:p.value,mach:p.mach,level:o.level,steps:o.steps});
    }else if(!number(p.mach,0,.6)||!(p.mode==='cl'?number(p.value,-6,6):number(p.value,-30,30)))
      throw Error('Use Mach 0 to 0.6 and α within ±30° or CL within ±6 for the panel solver.');
  }
}
function validateTargets(c,o){
  if(!Array.isArray(o.targets)||!number(o.targets.length,1,12))throw Error('Add 1 to 12 pressure curves.');
  const seen=new Set();
  for(const t of o.targets){
    if(!t||!validIndex(t.k,c.elements)||!validIndex(t.point,o.points)||!['U','L'].includes(t.side))throw Error('Check the target element, surface and operating point.');
    const key=[t.point,t.k,t.side].join('/');
    if(seen.has(key))throw Error('Each operating point, element and surface needs a unique curve.');
    seen.add(key);
    if(!Array.isArray(t.rows)||!number(t.rows.length,2,80)||!t.rows.every((a,i)=>Array.isArray(a)&&a.length===3&&number(a[0],.02,.98)&&number(a[1],-50,2)&&number(a[2],.001,1000)&&(!i||a[0]>t.rows[i-1][0])))
      throw Error('Give each curve 2 to 80 increasing, distinct x/c values from 0.02 to 0.98, Cp from −50 to 2 and positive weights.');
  }
}
function parseTargets(text){
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).map(s=>s.split('#')[0].trim()).filter(Boolean);
  if(/^["']?x(\s|\/|_|,|;)/i.test(lines[0]))lines.shift();
  const rows=lines.map(s=>{
    const cols=s.replace(/"/g,'').split(/\s*[,;]\s*|\s+/);
    if(cols.length<2||cols.length>3||cols.some(x=>x===''))throw Error('Use two or three columns per row for x/c, Cp and optional weight.');
    return [+cols[0],+cols[1],cols.length===3?+cols[2]:1];
  }).sort((a,b)=>a[0]-b[0]);
  validateTargets({elements:[{}]},{points:[{}],targets:[{point:0,k:0,side:'U',rows}]});
  return rows;
}
function validate(c,o){
  validatePoints(c,o);
  if(!['inverse','optimise'].includes(o.mode)||typeof o.objective!=='string'||!Object.hasOwn(objectives,o.objective)||!number(o.targetCL,-6,6))throw Error('Choose a design method and objective.');
  if(!Number.isInteger(o.budget)||!number(o.budget,4,250))throw Error('Use a budget from 4 to 250 trial geometries.');
  if(!Array.isArray(o.variables)||!number(o.variables.length,1,18))throw Error('Choose 1 to 18 design variables.');
  const counts=c.elements.map(e=>e.shape.length),keys=new Set(),anchors=new Map(),moves=new Set();
  for(const v of o.variables){
    if(!v||!validIndex(v.k,c.elements)||typeof v.type!=='string'||!Object.hasOwn(types,v.type))throw Error('Check the element and variable type.');
    const max=isShape(v)?4:v.type==='angle'?45:60;
    if(!number(v.min,-max,0)||!number(v.max,0,max)||v.max-v.min<.0001)throw Error('Bounds are changes from the baseline. Include zero and allow some movement within ±'+max+'.');
    const id=[v.k,v.type,isShape(v)?v.x:''].join('/');
    if(keys.has(id))throw Error('Remove duplicate variables or change a bump position.');
    keys.add(id);
    if(isShape(v)){
      if(!number(v.x,.02,.98))throw Error('Bump centres must be between 0.02 and 0.98 local chord.');
      counts[v.k]+=v.type==='T'?2:1;
    }else if(isSlot(v)){
      if(!validIndex(v.j,c.elements)||v.j===v.k||anchors.has(v.k)&&anchors.get(v.k)!==v.j)throw Error('Choose one distinct reference element per moving slot.');
      anchors.set(v.k,v.j);
    }else if(['x','y'].includes(v.type))moves.add(v.k);
  }
  if(counts.some(n=>n>24))throw Error('The trial would exceed 24 shape modes per element. Remove variables or clear existing modes.');
  for(const k of anchors.keys()){
    if(moves.has(k))throw Error('Use either gap and overlap or LE offsets on each element.');
    const path=new Set();let j=k;
    while(anchors.has(j)){
      if(path.has(j))throw Error('Slot references form a loop. Use a fixed reference or a chain of elements.');
      path.add(j);j=anchors.get(j);
    }
  }
  const l=o.limits;
  if(!l||!number(l.thickness,0,100)||!number(l.area,0,100)||!number(l.gap,0,50)||
    !['cl','cd','cm','cpmin'].every(k=>l[k]===null||number(l[k],{cl:-6,cd:0,cm:0,cpmin:-100}[k],{cl:6,cd:4,cm:10,cpmin:0}[k])))
    throw Error('Check thickness, area, clearance and aerodynamic limits.');
  if(o.mode==='inverse')validateTargets(c,o);
  if(o.mode==='optimise'&&o.points.every(p=>p.mode==='cl')&&['cl','target'].includes(o.objective))throw Error('Lift is fixed at every point. Select a different objective or release an incidence.');
  if(o.flow==='panel'&&!c.viscous&&(o.mode==='optimise'&&['cd','ld'].includes(o.objective)||l.cd!==null))
    throw Error('Enable boundary layers for drag and L/D in panel design, or choose a pressure-based objective.');
  if(o.flow==='euler'&&o.mode==='optimise'&&o.objective==='ld')throw Error('Euler pressure drag alone cannot support L/D optimisation.');
}
// Measure thickness on common x stations. Cambered NACA surfaces need
// independent x interpolation because their nodes are offset along the normal.
function metrics(e){
  const pts=F.local(e,240);
  function ordinate(P,u){
    for(let i=1;i<P.length;i++)if(P[i][0]>=u){
      const [x,y]=P[i-1],b=P[i];
      return y+(b[1]-y)*clamp((u-x)/(b[0]-x||1),0,1);
    }
    throw Error('Incomplete chordwise coverage on '+e.name+'.');
  }
  const top=pts.slice(0,121).reverse(),bottom=pts.slice(120);
  const widths=Array.from({length:99},(_,i)=>ordinate(top,(i+1)/100)-ordinate(bottom,(i+1)/100));
  if(widths.some(t=>!(t>0)))throw Error('Non-positive thickness on '+e.name+'.');
  return {widths,area:F.area(pts)};
}
function build(c,o,b,basePairs){
  if(!Array.isArray(b)||b.length!==o.variables.length)throw Error('Missing variable values.');
  const z=copy(c),slots=new Map();
  for(let i=0;i<b.length;i++){
    const v=o.variables[i],t=v.type,e=z.elements[v.k],d=b[i];
    if(!number(d,v.min-1e-10,v.max+1e-10))throw Error('Design value outside its bounds.');
    if(isSlot(v)){
      if(!slots.has(v.k)){
        const p=(basePairs||F.inspect(F.geometry(c)).pairs).find(p=>p.i===Math.min(v.j,v.k)&&p.j===Math.max(v.j,v.k));
        slots.set(v.k,{j:v.j,gap:p.gap,overlap:p.overlap});
      }
      slots.get(v.k)[t]+=d/100;
    }else if(d!==0){
      if(t==='T')e.shape.push({side:'U',a:d/200,x:v.x},{side:'L',a:-d/200,x:v.x});
      else if(isShape(v))e.shape.push({side:t,a:d/100,x:v.x});
      else e[t]+=t==='angle'?d:d/100;
    }
  }
  if(b.some(d=>d!==0)){
    while(slots.size){
      const entry=[...slots].find(([k,v])=>!slots.has(v.j));
      if(!entry)throw Error('Cyclic slot references.');
      const [k,v]=entry;
      F.rig(z,k,v.j,v.overlap,v.gap);
      slots.delete(k);
    }
  }
  F.check(z);return z;
}
function compact(r,point,euler){
  if(euler){
    if(!r?.converged)throw Error(r?.error||'Euler point did not converge.');
    return {alpha:point.value,cl:r.cl,cd:r.cdp,ld:null,cm:r.cm,cpmin:Math.min(...r.surfaces.flatMap(s=>s.row.map(a=>a.cp))),flags:[],
      shock:r.strongest?.u??null,shockElement:r.strongest?.k??null,shockSide:r.strongest?.side??null};
  }
  if(r.warnings.length||r.interaction?.converged===false||r.cpmin<=r.critical)throw Error(r.warnings.join(' ')||'Outside panel model limits.');
  return {alpha:r.alpha,cl:r.cl,cd:r.cd,ld:r.ld,cm:r.cm,cpmin:r.cpmin,flags:r.cautions};
}
function pointRun(z,o,p,pre,report){
  if(o.flow==='euler')return E.run(z,{mach:p.mach,alpha:p.value,level:o.level,steps:o.steps},report).cases[0];
  const config={...z,mach:p.mach,re:p.re};
  return p.mode==='cl'?F.target(config,p.value,pre):F.solve({...config,alpha:p.value},pre);
}
function sample(r,t,x,euler){
  if(!euler)return S.valueAt(r,t.k,t.side,x);
  const row=r.surfaces.find(s=>s.k===t.k&&s.side[0]===t.side).row;
  let j=1;while(j<row.length-1&&row[j].u<x)j++;
  const a=row[j-1],b=row[j];
  return a.cp+(b.cp-a.cp)*clamp((x-a.u)/(b.u-a.u||1),0,1);
}
function read(c,o,progress=()=>{}){
  validatePoints(c,o);validateTargets(c,o);
  const targets=copy(o.targets),euler=o.flow==='euler',pre=euler?null:F.prepare(c);
  for(const [i,p] of o.points.entries()){
    if(!targets.some(t=>t.point===i))continue;
    const r=pointRun(c,o,p,pre,(v,n,h)=>progress(i+v/n,o.points.length,h));
    compact(r,p,euler);
    for(const t of targets)if(t.point===i)for(const a of t.rows)a[1]=sample(r,t,a[0],euler);
    progress(i+1,o.points.length);
  }
  return targets;
}
function run(c,o,progress=()=>{}){return search(c,o,progress,null)}
function checkResolution(c,o,b,progress=()=>{}){
  validate(c,o);
  if(!Array.isArray(b)||b.length!==o.variables.length)throw Error('Select a trial before refining.');
  const n=Math.min(260,2*Math.floor(480/c.elements.length),2*Math.ceil(.75*c.n));
  const euler=o.flow==='euler';
  if(euler?o.level>=3:n<=c.n)throw Error('The selected model is already at its maximum resolution.');
  const fine={...o,level:euler?o.level+1:o.level};
  const result=search(c,fine,progress,{b,n:euler?c.n:n});
  return {n:euler?null:n,level:euler?fine.level:null,rows:result.rows};
}
function search(c,o,progress,check){
  validate(c,o);
  if(check)o={...o,budget:2};
  const inverse=o.mode==='inverse',euler=o.flow==='euler',limits=o.limits;
  const base=F.inspect(F.geometry(c));if(base.errors.length)throw Error(base.errors.join(' '));
  const initial=c.elements.map(metrics),weights=o.points.map(p=>p.weight),rows=[],memo=new Map();
  const offsets=o.variables.map(v=>v.max-v.min),n=offsets.length,zeros=offsets.map(()=>0);
  const stationWeights=inverse?o.targets.flatMap(t=>t.rows.map(a=>a[2]*weights[t.point])):[];
  const totalWeight=stationWeights.reduce((a,b)=>a+b,0);
  const goal=inverse?o.targets.flatMap(t=>t.rows.map(a=>a[1])):[];
  let best=-1,stop='Evaluation budget reached';
  function evaluate(vector){
    const b=vector.map((d,i)=>clamp(d,o.variables[i].min,o.variables[i].max));
    const key=b.map(x=>x.toFixed(9)).join(',');
    if(memo.has(key))return memo.get(key);
    if(rows.length>=o.budget)return null;
    const index=rows.length,a={index,b,cases:[],reasons:[],flags:[],violation:0,valid:false,feasible:false};
    const violation=(amount,scale,label)=>{
      if(amount>1e-9){a.violation+=amount/scale;a.reasons.push(label)}
    };
    try{
      const z=build(c,o,b,base.pairs);
      // Preserve the original slot placement during independent re-paneling.
      if(check)z.n=check.n;
      const newGeom=F.inspect(F.geometry(z));
      if(newGeom.errors.length)throw Error(newGeom.errors.join(' '));
      a.gap=newGeom.pairs.length?100*Math.min(...newGeom.pairs.map(p=>p.gap)):null;
      if(a.gap!==null)violation(limits.gap-a.gap,1,'Clearance below minimum');
      a.area=Infinity;a.thickness=Infinity;
      for(const [k,e] of z.elements.entries()){
        const m=metrics(e),ref=initial[k];
        const thickness=100*Math.min(...m.widths.map((v,j)=>v/ref.widths[j])),area=100*m.area/ref.area;
        a.thickness=Math.min(a.thickness,thickness);a.area=Math.min(a.area,area);
        violation(limits.thickness-thickness,10,e.name+' thickness below minimum');
        violation(limits.area-area,10,e.name+' area below minimum');
      }
      // Reuse the same influence matrix for all operating points on one candidate.
      const prepared=euler?null:F.prepare(z),predicted=[];
      for(const [i,p] of o.points.entries()){
        const r=pointRun(z,o,p,prepared,(step,total,detail)=>{
          if(detail?.meshing||detail?.step%100===0)progress(index+(i+step/total)/o.points.length,o.budget,{index,point:i,step:detail.step,best:rows[best]?.value});
        });
        const q=compact(r,p,euler),label='Point '+(i+1)+' · ';
        if(![q.cl,q.cm,q.cpmin].every(Number.isFinite)||((limits.cd!=null||!inverse&&['cd','ld'].includes(o.objective))&&!Number.isFinite(q.cd)))
          throw Error(label+'Incomplete flow result.');
        if(limits.cl!=null)violation(limits.cl-q.cl,.1,label+'lift below minimum');
        if(limits.cd!=null)violation(q.cd-limits.cd,.01,label+'drag above maximum');
        if(limits.cm!=null)violation(Math.abs(q.cm)-limits.cm,.05,label+'moment outside limit');
        if(limits.cpmin!=null)violation(limits.cpmin-q.cpmin,1,label+'suction exceeds limit');
        if(inverse)o.targets.forEach((t,j)=>{
          if(t.point===i)predicted[j]=t.rows.map(v=>sample(r,t,v[0],euler));
        });
        a.cases.push(q);a.flags.push(...q.flags.map(t=>label+t));
      }
      for(const k of ['cl','cd','ld','cm','cpmin']){
        const values=a.cases.map(p=>p[k]);
        a[k]=values.every(Number.isFinite)?mean(values,weights):null;
      }
      if(inverse){
        a.samples=predicted;
        a.residuals=predicted.flat().map((v,i)=>(v-goal[i])*Math.sqrt(stationWeights[i]/totalWeight));
        a.value=Math.hypot(...a.residuals);a.cost=a.value;
      }else{
        const f=o.objective;
        a.value=['moment','target'].includes(f)?mean(a.cases.map(p=>Math.abs(f==='target'?p.cl-o.targetCL:p.cm)),weights):a[f];
        a.cost=['ld','cl','cpmin'].includes(f)?-a.value:a.value;
      }
      if(!Number.isFinite(a.cost)||!Number.isFinite(a.value))throw Error('Objective unavailable at this point.');
      a.valid=true;a.feasible=!a.reasons.length;
    }catch(err){
      a.reasons.push(err.message);a.cases=[];a.value=null;
    }
    rows.push(a);memo.set(key,a);
    if(a.feasible&&(best<0||a.cost<rows[best].cost-1e-12))best=index;
    a.best=best;
    progress(rows.length,o.budget,{index,done:true,best:rows[best]?.value});
    return a;
  }
  function better(a,b){
    if(!a?.valid)return false;
    if(!b?.valid)return true;
    if(a.feasible!==b.feasible)return a.feasible;
    if(Math.abs(a.violation-b.violation)>1e-9)return a.violation<b.violation;
    return a.cost<b.cost-1e-10;
  }
  const shift=(a,j,h)=>a.b.map((v,i)=>v+(i===j?h*offsets[i]:0));
  let current=evaluate(zeros);
  if(check){
    const selected=evaluate(check.b);
    return {rows:[current,selected]};
  }
  if(inverse){
    if(!current.valid)throw Error('The baseline pressure solution failed. '+current.reasons.join(' '));
    // Gauss-Newton on weighted Cp residuals in scaled coordinates. Difference
    // probes count against the same evaluation budget as line-search trials.
    const dot=(u,v)=>u.reduce((s,x,i)=>s+x*v[i],0);
    for(let iter=0;iter<24&&rows.length<o.budget;iter++){
      if(current.feasible&&current.value<1e-5){stop='Pressure tolerance reached';break}
      const J=[];
      let probe=current;
      for(let j=0;j<n&&rows.length<o.budget;j++){
        let col=null;
        const size=euler?.06:.012;
        for(const h of [size,-size]){
          const v=evaluate(shift(current,j,h)),delta=v?(v.b[j]-current.b[j])/offsets[j]:0;
          if(!v?.valid||Math.abs(delta)<1e-6)continue;
          col=v.residuals.map((x,k)=>(x-current.residuals[k])/delta);
          if(better(v,probe))probe=v;
          break;
        }
        J.push(col||current.residuals.map(()=>0));
      }
      if(J.length<n||rows.length>=o.budget)break;
      const A=J.map((v,i)=>J.map((w,j)=>dot(v,w)+(i===j?(euler?1e-4:1e-5):0)));
      const step=F.factor(A)(J.map(v=>-dot(v,current.residuals)));
      let next=probe;
      for(const f of [1,.5,.25,.125,.0625,.03125]){
        const a=evaluate(current.b.map((u,i)=>u+step[i]*f*offsets[i]));
        if(better(a,next)){next=a;break}
      }
      if(next===current){stop='No improving bounded pressure step';break}
      current=next;if(iter===23)stop='Iteration limit reached';
    }
  }else{
    // Bounded pattern search. Poll a full coordinate set about the incumbent,
    // then test the combined improving move and a step along the best direction.
    let radius=.25,pass=0;
    while(rows.length<o.budget&&radius>=1/256){
      let next=current;
      const combined=current.b.slice();
      for(let j=0;j<n&&rows.length<o.budget;j++){
        const k=(j+pass)%n;
        let local=current;
        for(const sign of [1,-1]){
          const trial=evaluate(shift(current,k,sign*radius));
          if(better(trial,local))local=trial;
        }
        combined[k]=local.b[k];
        if(better(local,next))next=local;
      }
      if(next!==current){
        const joint=evaluate(combined);
        if(better(joint,next))next=joint;
        const extended=evaluate(next.b.map((x,i)=>2*x-current.b[i]));
        if(better(extended,next))next=extended;
        current=next;
      }else{
        // Diagonal poll can find a feasible combination when a single edit cannot.
        const d=current.b.map((x,i)=>x+radius*offsets[i]*Math.sin((pass+1)*(i+1)*2.4));
        for(const v of [d,current.b.map((x,i)=>2*x-d[i])]){
          const trial=evaluate(v);if(better(trial,next))next=trial;
        }
        if(next===current)radius*=.5;
        current=next;
      }
      pass++;
    }
    if(radius<1/256)stop='Search step below 0.4% of variable range';
  }
  const eligible=rows.filter(a=>a.feasible);
  const front=eligible.filter(a=>a.cd!=null&&!eligible.some(b=>b.cd!=null&&b.cd<=a.cd&&b.cl>=a.cl&&(b.cd<a.cd||b.cl>a.cl))).map(a=>a.index);
  progress(o.budget,o.budget,{done:true,index:rows.length-1,best:rows[best]?.value});
  return {c,o,rows,best,front,stop};
}
function candidate(study,i,point=0){
  const {c,o,rows}=study,a=rows[i],p=o.points[point];
  if(!a?.feasible||!p)throw Error('Select a feasible candidate and operating point.');
  const z=build(c,o,a.b);
  if(o.flow==='panel')Object.assign(z,{alpha:a.cases[point].alpha,mach:p.mach,re:p.re});
  return z;
}
function label(v){
  return 'E'+(v.k+1)+' '+types[v.type]+(isShape(v)?' @ '+v.x:isSlot(v)?' vs E'+(v.j+1):'')+' ('+(v.type==='angle'?'deg':isShape(v)?'% local c':'% ref c')+')';
}
function table(study){
  const {rows,o,front}=study;
  const data=[['trial','feasible','best_so_far','sampled_CL_CD_front','objective','value','min_gap_pct','retained_thickness_pct','retained_area_pct',
    'point','weight','Mach','Re','alpha_deg','CL',o.flow==='euler'?'CD_pressure':'CD_est','LD','Cm','Cp_min','shock_x_local','shock_element','shock_side','reasons','cautions',...o.variables.map(label)]];
  for(const a of rows)for(const [i,p] of o.points.entries()){
    const q=a.cases[i];
    data.push([a.index,a.feasible,a.best<0?null:a.best,front.includes(a.index),o.mode==='inverse'?'Cp RMS':o.objective,a.value,a.gap,a.thickness,a.area,
      i+1,p.weight,p.mach,o.flow==='panel'?p.re:null,q?.alpha,q?.cl,q?.cd,q?.ld,q?.cm,q?.cpmin,q?.shock,q?.shockElement==null?null:q.shockElement+1,q?.shockSide,
      a.reasons.join(' '),a.flags.join(' '),...a.b]);
  }
  return data;
}
function pressures(study,i){
  const {o,rows,c}=study,table=[['point','element','side','x_local','target_Cp','weight','baseline_Cp','candidate_Cp','residual']];
  o.targets.forEach((t,j)=>t.rows.forEach(([x,y,w],k)=>{
    const value=rows[i].samples[j][k];
    table.push([t.point+1,c.elements[t.k].name,t.side,x,y,w,rows[0].samples[j][k],value,value-y]);
  }));
  return table;
}
return {run,checkResolution,defaults,variable,validate,validatePoints,parseTargets,read,candidate,metrics,build,label,table,pressures,types,objectives,isShape,isSlot,panelPoint,main};
})();
if(typeof module!=='undefined')module.exports=Designer;
