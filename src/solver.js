/*
 * MultiElementAirfoil | independent 2D airfoil analysis
 * SI chord ratios, unit free stream, positive element angles rotate trailing edges down.
 * Browser and CommonJS entry points. No dependencies.
 */
'use strict';
const Aero = (() => {
const pi=Math.PI, rad=pi/180, inv2pi=1/(2*pi);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const sum=(a,k)=>a.reduce((s,p)=>s+p[k],0);
const rng=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const finite=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
function element(name,code,chord,x,y,angle) {
  return {name,code,chord,x,y,angle,tripU:1,tripL:1,shape:[],custom:null};
}
function preset(type='three') {
  const main=element('Main','2412',.76,0,0,0);
  const flap=element('Flap','2412',.265,.738,-.037,15);
  const slat=element('Slat','4412',.165,-.136,-.018,-24);
  const configs={
    symmetric:[element('Main','0012',1,0,0,0)],
    single:[element('Main','2412',1,0,0,0)],
    two:[main,flap],
    three:[slat,main,flap],
    four:[slat,element('Main','2412',.67,0,0,0),element('Vane','2412',.15,.657,-.025,11),element('Flap','2412',.22,.79,-.078,22)]
  };
  return {elements:configs[type]||configs.three,alpha:3,re:2000000,mach:.12,n:100,viscous:true,refX:.25,refY:0};
}
function check(c){
  if(c.transition!==undefined&&!['en','michel'].includes(c.transition))throw Error('Select an available transition model.');
  if(c.ncrit!==undefined&&!finite(c.ncrit,1,18))throw Error('Ncrit must be between 1 and 18.');
  if(c.maxIter!==undefined&&(!Number.isInteger(c.maxIter)||!finite(c.maxIter,2,100)))throw Error('Use 2 to 100 displacement iterations.');
  if(c.coupled!==undefined&&typeof c.coupled!=='boolean')throw Error('Invalid interaction option.');
  if(typeof c.viscous!=='boolean')throw Error('Choose an inviscid or boundary-layer calculation.');
  if(!Array.isArray(c.elements)||c.elements.length<1||c.elements.length>6) throw Error('Use between one and six elements.');
  if(!finite(c.alpha,-30,30)||!finite(c.mach,0,.6)||!finite(c.re,10000,1e8)||!finite(c.refX,-5,5)||!finite(c.refY,-5,5))throw Error('Check the flow bounds and moment centre.');
  if(!Number.isInteger(c.n)||c.n%2||!finite(c.n,40,260)||c.n*c.elements.length>960)throw Error('Use 40 to 260 even panels per element, with at most 960 panels in total.');
  for(const e of c.elements){
    if(typeof e.name!=='string'||!e.name.trim()||e.name.length>48||!finite(e.chord,.01,4)||!finite(e.angle,-85,85)||!finite(e.x,-5,5)||!finite(e.y,-5,5))throw Error('Check the element name, chord, position and angle.');
    if(!finite(e.tripU,0,1)||!finite(e.tripL,0,1)) throw Error('Trip positions must lie between zero and one.');
    if(!Array.isArray(e.shape)||e.shape.length>24||e.shape.some(t=>!t||!finite(t.x,.02,.98)||!finite(t.a,-.2,.2)||!['U','L','B'].includes(t.side))) throw Error('Invalid shape mode.');
    if(e.custom) {
      if(!Array.isArray(e.custom)||e.custom.length<9||e.custom.length>12000||e.custom.some(p=>!Array.isArray(p)||!finite(p[0],-2,2)||!finite(p[1],-2,2))) throw Error('Check the imported contour.');
    } else if(!/^\d{4}$/.test(e.code)||+e.code.slice(-2)<2||+e.code.slice(-2)>40||(+e.code[0]&&!+e.code[1])) throw Error('Use a four-digit NACA section with 02 to 40% thickness and a valid camber location.');
  }
}
function naca(code,n){
  const m=+code[0]*.01,p=+code[1]*.1,t=+code.slice(-2)*.01;
  return rng(n+1,i=>{
    const x=.5+.5*Math.cos(2*pi*i/n), fore=x<p;
    const f=m ? m/(fore?p*p:(1-p)**2):0;
    const yc=f*((fore?0:1-2*p)+2*p*x-x*x), a=Math.atan(2*f*(p-x));
    const yt=(i<n/2?1:-1)*5*t*(.2969*Math.sqrt(x)-.126*x-.3516*x*x+.2843*x**3-.1036*x**4);
    return [x-yt*Math.sin(a), yc+yt*Math.cos(a)];
  });
}
function area(P){let a=0; for(let i=0;i<P.length;i++){let p=P[i],q=P[(i+1)%P.length]; a+=p[0]*q[1]-p[1]*q[0]} return a/2}
function indexLE(p){let i=0;for(let j=1;j<p.length;j++)if(p[j][0]<p[i][0])i=j;return i}
// Shape-preserving cubic interpolation of each coordinate as a function of arc length.
function resampleSide(P,n){
  if(P.length<4) throw Error('Provide at least four points per surface, ordered around the leading edge.');
  const s=[0]; for(let j=1;j<P.length;j++)s.push(s[j-1]+dist(P[j-1],P[j]));
  const slopes=[0,1].map(k=>{
    const d=rng(P.length-1,i=>(P[i+1][k]-P[i][k])/(s[i+1]-s[i]));
    return P.map((p,i)=>{
      if(!i)return d[0]; if(i===d.length)return d[i-1];
      const a=s[i]-s[i-1],b=s[i+1]-s[i];
      return d[i-1]*d[i]<=0 ? 0:3*(a+b)/((2*b+a)/d[i-1]+(b+2*a)/d[i]);
    })
  });
  let j=1;
  return rng(n+1,i=>{
    const u=s.at(-1)*(.5-.5*Math.cos(pi*i/n));
    while(j<s.length-1&&s[j]<u)j++;
    const h=s[j]-s[j-1],t=(u-s[j-1])/h;
    return [0,1].map(k=>(1+2*t)*(1-t)**2*P[j-1][k]+t*t*(3-2*t)*P[j][k]+h*t*(1-t)*((1-t)*slopes[k][j-1]-t*slopes[k][j]));
  });
}
function local(e,n){
  let P;
  if(!e.custom) P=naca(e.code,n);
  else {
    const l=indexLE(e.custom);
    P=resampleSide(e.custom.slice(0,l+1),n/2).slice(0,-1).concat(resampleSide(e.custom.slice(l),n/2));
  }
  for(let j=0;j<=n;j++)for(const b of e.shape){
    if(b.side==='B'||b.side===(j<n/2?'U':'L')) {
      let x=clamp(P[j][0],0,1);
      P[j][1]+=b.a*Math.sin(pi*x**(Math.log(.5)/Math.log(b.x)))**3;
    }
  }
  P[0]=[1,0];P[n]=[1,0];return P;
}
function geometry(c) {
  check(c);
  return c.elements.map(e=>{
    const P=local(e,c.n),a=e.angle*rad,cs=Math.cos(a),sn=Math.sin(a);
    const G=P.map(([x,y])=>[e.x+e.chord*(x*cs+y*sn),e.y+e.chord*(y*cs-x*sn)]);
    return {e,P,G};
  })
}
function inside(p,P){let inn=false;for(let j=1;j<P.length;j++){
  const [x,y]=P[j-1],[u,v]=P[j];
  if((y>p[1])!==(v>p[1])&&p[0]<x+(p[1]-y)*(u-x)/(v-y))inn=!inn;
}return inn}
function cross(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])}
function intersect(a,b,c,d){
  if(Math.max(a[0],b[0])<Math.min(c[0],d[0])||Math.max(c[0],d[0])<Math.min(a[0],b[0])||
     Math.max(a[1],b[1])<Math.min(c[1],d[1])||Math.max(c[1],d[1])<Math.min(a[1],b[1]))return false;
  return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0;
}
function clearance(A,B){
  let D=Infinity,p,q;
  function test(a,b,c,flip){
    const dx=c[0]-b[0],dy=c[1]-b[1];
    const t=clamp(((a[0]-b[0])*dx+(a[1]-b[1])*dy)/(dx*dx+dy*dy),0,1);
    const x=b[0]+t*dx,y=b[1]+t*dy,d=(a[0]-x)**2+(a[1]-y)**2;
    if(d<D){D=d;p=flip?[x,y]:a;q=flip?a:[x,y]}
  }
  for(let i=1;i<A.length;i++)for(let j=1;j<B.length;j++){
    if(intersect(A[i-1],A[i],B[j-1],B[j]))return {gap:0};
    test(A[i],B[j-1],B[j],false);test(B[j],A[i-1],A[i],true);
  }
  return {gap:inside(A[0],B)||inside(B[0],A)?0:Math.sqrt(D),p,q};
}
function inspect(gs){
  const pairs=[],errors=[];
  gs.forEach(({G,e},i)=>{
    let bad=!(area(G)>1e-8);
    for(let j=1;j<G.length&&!bad;j++){
      if(!(dist(G[j-1],G[j])>1e-9))bad=true;
      for(let k=j+2;k<G.length;k++){
        if(j===1&&k===G.length-1)continue;
        if(intersect(G[j-1],G[j],G[k-1],G[k]))bad=true;
      }
    }
    if(bad)errors.push(e.name+' has a collapsed or crossed contour.');
    for(let k=0;k<i;k++){
      const A=gs[k].G,d=clearance(A,G);
      const upstream=gs[k].e.x<e.x?gs[k]:gs[i],downstream=upstream===gs[k]?gs[i]:gs[k];
      pairs.push({...d,i:k,j:i,overlap:upstream.G[0][0]-downstream.e.x});
      if(!(d.gap>1e-5))errors.push(gs[k].e.name+' and '+e.name+' touch or overlap. Separate the contours.');
    }
  });
  return {pairs,errors};
}
// Local linear vortex influence. Tangent points along the counter-clockwise
// contour. Left normal points into the body. The exterior angular jump is -pi.
function kernel(p,x,y,own){
  const dx=x-p.x0,dy=y-p.y0, a=(dx*p.tx+dy*p.ty)/p.ds,b=(dy*p.tx-dx*p.ty)/p.ds;
  const r=a*a+b*b,r2=(a-1)**2+b*b;
  const B=own?-pi:Math.atan2(b,r-a),L=own?0:.5*Math.log(Math.max(1e-30,r)/Math.max(1e-30,r2));
  const t1=-a*B+b*L,n1=a*L-1+b*B,t0=-B-t1,n0=L-n1;
  return [(p.tx*t0-p.ty*n0)*inv2pi,(p.ty*t0+p.tx*n0)*inv2pi,
          (p.tx*t1-p.ty*n1)*inv2pi,(p.ty*t1+p.tx*n1)*inv2pi];
}
function factor(A){
  const n=A.length,perm=rng(n,i=>i);
  for(let i=0;i<n;i++){
    let ix=i;
    for(let j=i+1;j<n;j++)if(Math.abs(A[j][i])>Math.abs(A[ix][i]))ix=j;
    if(!(Math.abs(A[ix][i])>1e-12)) throw Error('Singular panel system. Inspect the element contours and gaps.');
    [perm[i],perm[ix]]=[perm[ix],perm[i]]; [A[i],A[ix]]=[A[ix],A[i]];
    const ai=A[i];
    for(let j=i+1;j<n;j++){
      let row=A[j],z=row[i]/ai[i]; row[i]=z;
      for(let k=i+1;k<n;k++)row[k]-=z*ai[k];
    }
  }
  return b=>{
    const z=Float64Array.from(perm,j=>b[j]??0);
    for(let i=0;i<n;i++){let v=z[i],a=A[i];for(let k=0;k<i;k++)v-=a[k]*z[k];z[i]=v}
    for(let i=n-1;i>=0;i--){let v=z[i],a=A[i];for(let k=i+1;k<n;k++)v-=a[k]*z[k];z[i]=v/a[i]}
    return z;
  }
}
function dot(a,b){let s=0;for(let j=0;j<a.length;j++)s+=a[j]*b[j];return s}
// Streamfunction influence of a straight panel with linear sheet strength.
// Integrate log(radius) and its first moment analytically, including endpoint limits.
function psiInfluence(q,x,y){
  const dx=x-q.x0,dy=y-q.y0,t=(dx*q.tx+dy*q.ty)/q.ds;
  const h=Math.abs((dy*q.tx-dx*q.ty)/q.ds),z=t-1;
  // Use the convergent midpoint expansion for remote panels to avoid
  // cancellation in the log primitive and its first moment.
  const mid=t-.5,r2=mid*mid+h*h;
  if(r2>576){
    const x=mid/r2,y=h/r2,zz=x*x-y*y,uu=2*x*y;
    const common=.25*Math.log(r2*q.ds*q.ds)-zz/48-(zz*zz-uu*uu)/640;
    const odd=x/12+(zz*x-uu*y)/240+((zz*zz-uu*uu)*x-2*zz*uu*y)/2240;
    return [q.ds*inv2pi*(common+odd),q.ds*inv2pi*(common-odd)];
  }
  const a=t*t+h*h,b=z*z+h*h,la=Math.log(Math.max(a,1e-40)),lb=Math.log(Math.max(b,1e-40));
  const A=.5*(t*la-z*lb)-1+h*(Math.atan2(t,h)-Math.atan2(z,h));
  const B=.25*(a*(la-1)-b*(lb-1));
  const f=.5*Math.log(q.ds),s=q.ds*inv2pi;
  return [s*((1-t)*A+B+f),s*(t*A-B+f)];
}
function prepare(c){
  const gs=geometry(c),{errors,pairs}=inspect(gs);
  if(errors.length)throw Error(errors.join(' '));
  const pn=[];
  gs.forEach(({P,G},k)=>{
    for(let j=0;j<c.n;j++){
      const [x0,y0]=G[j],[x1,y1]=G[j+1],ds=dist(G[j],G[j+1]);
      const tx=(x1-x0)/ds,ty=(y1-y0)/ds;
      pn.push({x0,y0,x:(x0+x1)*.5,y:(y0+y1)*.5,tx,ty,nx:ty,ny:-tx,ds,
        u:(P[j][0]+P[j+1][0])/2,k,j,id:pn.length+k,side:j<c.n/2?'U':'L'});
    }
  });
  const m=pn.length,n=m+gs.length,N=rng(n,()=>new Float64Array(n));
  const psi=pn.map(p=>{
    const row=new Float64Array(n);
    for(const q of pn){
      const [a,b]=psiInfluence(q,p.x0,p.y0);
      row[q.id]+=a;row[q.id+1]+=b;
    }
    return row;
  });
  // A difference of consecutive boundary streamfunctions equals the normal
  // flux through that complete panel. Summing round one closed body gives
  // the exact zero row, so one row per body is available for tip regularity.
  pn.forEach((p,i)=>{
    const q=p.j===c.n-1?i-c.n+1:i+1;
    for(let j=0;j<n;j++)N[i][j]=(psi[i][j]-psi[q][j])/p.ds;
  });
  const M=N.map(a=>a.slice()),rx=pn.map(p=>-p.nx),ry=pn.map(p=>-p.ny);
  gs.forEach((g,k)=>{
    const l=k*(c.n+1),u=l+c.n,last=(k+1)*c.n-1;
    M[m+k][l]=M[m+k][u]=1;
    const row=M[last];row.fill(0);rx[last]=ry[last]=0;
    // Close the difference between the two tip strengths with the first
    // interior pair. This removes the unresolved opposite-sheet mode.
    row[l]=1;row[u]=-1;row[l+1]=-1;row[u-1]=1;
  });
  const lu=factor(M),sx=lu(rx),sy=lu(ry);
  return {gs,pairs,pn,N,sx,sy,lu};

}
function pressure(q,mach){
  const cp=1-q*q,beta=Math.sqrt(1-mach*mach);
  return cp/(beta+.5*(1-beta)*cp);
}
function sonic(m){return m>0?2/(1.4*m*m)*(((1+.2*m*m)/1.2)**3.5-1):-Infinity}
// The source sheet prescribes a normal-velocity jump d(U_t delta*)/ds.
// Its influence on each panel is an integrated angle difference. The
// internal limit has strength -1/2 on the source panel itself.
function sourceMap(pre){
  const P=pre.pn, m=P.length;
  const B=rng(m,()=>new Float64Array(m));
  function angle(p,q){
    const dx=p.x0-q.x0,dy=p.y0-q.y0;
    const t=(dx*q.tx+dy*q.ty)/q.ds, h=(dy*q.tx-dx*q.ty)/q.ds;
    const u=t-1,h2=h*h;
    // Integral from 0 to 1 of arg(t - s + ih) ds.
    return t*Math.atan2(h,t)-u*Math.atan2(h,u)+
       .5*h*Math.log(Math.max(t*t+h2,1e-40)/Math.max(u*u+h2,1e-40));
  }
  for(let j=0;j<m;j++){
    const q=P[j],ang=P.map(p=>angle(p,q));
    for(let i=0;i<m;i++){
      const p=P[i],next=p.j===pre.gs[p.k].G.length-2?i-p.j:i+1;
      let d=ang[next]-ang[i];
      if(d>pi)d-=2*pi;
      if(d< -pi)d+=2*pi;
      B[i][j]=i===j?-.5:d*inv2pi*q.ds/p.ds;
    }
  }
  // A Gaussian average of the signed defect regularises its derivative at
  // discrete transition stations. Each component has an independent grid.
  const filter=[];
  for(let k=0;k<pre.gs.length;k++){
    const n=pre.gs[k].G.length-1,off=k*n,arc=[0];
    for(let i=0;i<n;i++)arc.push(arc[i]+P[off+i].ds);
    const width=.016*pre.gs[k].e.chord;
    const interp=arc.map(t=>{
      const weights=[];let norm=0;
      for(let j=0;j<n;j++){
        const d=(.5*(arc[j]+arc[j+1])-t)/width;
        if(Math.abs(d)>4)continue;
        const w=Math.exp(-.5*d*d)*P[off+j].ds;
        norm+=w;weights.push([off+j,w]);
      }
      if(!weights.length)throw Error('Too few panels for displacement interaction.');
      return weights.map(([i,w])=>[i,w/norm]);
    });
    filter.push({off,interp});
  }
  return {B,filter};
}
function displacementSources(pre,ps){
  const defect=new Float64Array(ps.length),sigma=new Float64Array(ps.length);
  for(const {off,interp} of pre.src.filter){
    const n=interp.length-1;
    // Outside the attached march freeze the last mass defect. Those
    // stations have no BL predictions. A separated case stays flagged.
    let first=-1,last=-1;
    for(let i=off;i<off+n;i++){
      if(ps[i].state!=='separation'&&Number.isFinite(ps[i].dstar)){
        if(first===-1)first=i;
        defect[i]=ps[i].vt*ps[i].dstar;last=i;
      }
    }
    if(first<0)return null;
    defect.fill(defect[first],off,first);
    defect.fill(defect[last],last+1,off+n);
    const flux=interp.map(list=>list.reduce((s,[i,w])=>s+defect[i]*w,0));
    for(let j=0;j<n;j++)sigma[off+j]=(flux[j+1]-flux[j])/ps[off+j].ds;
  }
  return sigma;
}
function correction(pre,sigma){
  const rhs=pre.src.B.map(row=>-dot(row,sigma));
  const forcing=rhs.slice();
  for(let i=0;i<pre.pn.length;i++){
    if(i===pre.pn.length-1||pre.pn[i].k!==pre.pn[i+1].k)rhs[i]=0;
  }
  return {dg:pre.lu(rhs),forcing,sigma};
}
// Simplified spatial amplification envelope (Stuttgart STAB 1996,
// equations 1 to 4). H is the incompressible shape factor.
function envelopeRate(H,rt,theta){
  const z=1/(H-1);
  const onset=2.492*z**.43+.7*(Math.tanh(14*z-9.24)+1);
  if(Math.log10(Math.max(1,rt))<onset)return 0;
  const m=-.05+2.7*z-5.5*z*z+3*z**3;
  const slope=.028*(H-1)-.0345*Math.exp(-((3.87*z-2.52)**2));
  return Math.max(0,m*slope/Math.max(theta,1e-12));
}
function panelFlow(pre,c,corr){
  let a=c.alpha*rad,vx=Math.cos(a),vy=Math.sin(a);
  const {pn,sx,sy,N}=pre;
  const gamma=sx.map((x,i)=>vx*x+vy*sy[i]+(corr?corr.dg[i]:0));
  let residual=0,clGamma=0;
  const surfaces=pn.map((p,i)=>{
    // The harmonic interior is stationary. The exterior tangential speed equals the sheet jump.
    const vt=(gamma[p.id]+gamma[p.id+1])*.5;
    residual=Math.max(residual,Math.abs(vx*p.nx+vy*p.ny+dot(N[i],gamma)-(corr?corr.forcing[i]:0)));
    const cp=pressure(vt,c.mach);
    if(!Number.isFinite(cp)||cp>1.4)throw Error('Compressibility correction broke down. Reduce Mach, deflection or incidence.');
    clGamma-=(gamma[p.id]+gamma[p.id+1])*p.ds;
    return {...p,vt,cp,sigma:corr?corr.sigma[i]:0,ue:Math.abs(vt),g0:gamma[p.id],g1:gamma[p.id+1]};
  });
  if(surfaces.some(p=>p.ue>15))throw Error('Extreme surface speed. Inspect near-contact slots and coordinate quality.');
  if(!(residual<1e-7))throw Error('Panel residual is too large. Inspect the geometry.');
  return {surfaces,vx,vy,residual,clGamma};
}
function loads(surface,c){
  let fx=0,fy=0,cm=0,cpmin=Infinity,localMoment=0;
  const e=c.elements[surface[0].k];
  for(let p of surface){
    const x=-p.cp*p.nx*p.ds,y=-p.cp*p.ny*p.ds;
    fx+=x;fy+=y;cm+=(p.y-c.refY)*x-(p.x-c.refX)*y;
    localMoment+=(p.y-e.y)*x-(p.x-e.x)*y;
    cpmin=Math.min(cpmin,p.cp);
  }
  const a=c.alpha*rad;
  return {cl:fy*Math.cos(a)-fx*Math.sin(a),cm,cpmin,fx,fy,cmLE:localMoment,cdp:fx*Math.cos(a)+fy*Math.sin(a)};
}
// Integral boundary layer. All lengths, including theta, use reference chord.
function headH(h1){
  h1=clamp(h1,3.31,24);
  return h1>5.3?1.1+(.8234/(h1-3.3))**(1/1.287):.6778+(1.5501/(h1-3.3))**(1/3.064);
}
function fric(H,rt){return .246*10**(-.678*H)*Math.max(1,rt)**(-.268)}
function boundary(row,c,trip,s0){
  // March from the interpolated stagnation point towards one trailing edge.
  let s=0,u=0,I=0,H=2.61,th=0,cf=0,Q=0,prev=null,transition=null,sep=null;
  let cdF=0,stop=false,last=null;
  let amp=0,rate=0,lamSep=null,peakH=0;
  const Re=c.re;
  function rates(v,t,q,grad){
    t=Math.max(1e-9,t);
    const h1=Math.max(3.31,q/(v*t)),h=headH(h1);
    return [.5*fric(h,Re*t*v)-(h+2)*t*grad/v,.0306*v*(h1-3)**(-.6169)];
  }
  for(const p of row){
    p.blSide=row.at(-1).side;
    // Ignore the last 1.5% of a sharp wedge where the inviscid edge speed is singular in slope.
    if(stop||(p.u>.985&&s>0)){p.state=sep?'separated':'TE cut';continue}
    const ds=prev ? .5*(p.ds+prev.ds):Math.max(1e-8,s0),v=Math.max(.002,p.ue);
    const grad=(v-u)/ds;
    s+=ds;
    if(!transition){
      // Exact integral of U^5 for piecewise-linear edge speed.
      I+=ds*(Math.abs(v-u)<1e-10?v**5:(v**6-u**6)/(6*(v-u)));
      th=Math.sqrt(.45*I/(Re*v**6));
      const lam=clamp(th*th*Re*grad,-.1,.25),rt=Re*th*v,rs=Math.max(Re*s*v,1);
      H=lam<0 ? 2.088+.0731/(lam+.14):2.61-3.75*lam+5.24*lam*lam;
      const l=lam<0?.22+1.402*lam+.018*lam/(lam+.107):.22+1.57*lam-1.8*lam*lam;
      cf=Math.max(0,2*l/Math.max(1,rt));
      const growth=envelopeRate(H,rt,th);
      amp+=.5*ds*(growth+rate);rate=growth;
      p.amp=amp;p.lambda=lam;
      const natural=c.transition==='en'?(amp>=(c.ncrit??9)?'e^N':null):
        (rt>=1.174*(1+22400/rs)*rs**.46?'Michel':null);
      const forced=trip<1&&p.side===p.blSide&&p.u>=trip;
      let why=forced?'trip':natural;
      if(!why&&lam<=-.09){why='laminar separation';lamSep={x:p.u,s,rt}}

      if(why){
        transition={x:p.u,why,s,rt,amp}; H=1.45; Q=v*th*(3.3+.8234/(H-1.1)**1.287);cf=fric(H,rt);
      }
    }else{
      // Midpoint RK for momentum and entrained flux U theta H1, substepped in steep gradients.
      let m=clamp(Math.ceil(Math.max(ds/(15*th),Math.abs(v-u)/(.02*Math.min(v,u)))),1,160),h=ds/m;
      for(let j=0;j<m;j++){
        const w=u+grad*h*j;
        const [a,b]=rates(w,th,Q,grad),[at,bt]=rates(w+.5*h*grad,th+.5*h*a,Q+.5*h*b,grad);
        th=Math.max(1e-9,th+h*at);Q+=h*bt;
        const h1=Q/((w+h*grad)*th);
        H=headH(h1);
        if(H>=2.4||!Number.isFinite(H)){
          sep={x:p.u,s};stop=true;break;
        }
      }
      cf=stop?0:fric(H,th*v*Re);
    }
    u=v;prev=p;
    if(transition?.s===s)p.event='transition';
    if(stop)p.event='separation';
    peakH=Math.max(peakH,H);p.s=s;p.cf=cf;p.theta=th;p.H=H;p.dstar=H*th;p.ret=Re*v*th;p.state=stop?'separation':transition?'turbulent':'laminar';
    cdF+=cf*v*v*p.ds*Math.abs(Math.cos(c.alpha*rad)*p.tx+Math.sin(c.alpha*rad)*p.ty);
    if(!stop)last=p;
  }
  const drag=last&&(!sep||sep.x>=.95)?2*last.theta*last.ue**((last.H+5)*.5):null;
  return {transition,lamSep,sep,drag,cdF,amp,peakH,end:last?.u??null};
}
function blayer(surface,c,e){
  let i=-1,best=Infinity,n=surface.length;
  for(let j=1;j<n;j++){
    if(surface[j-1].vt<=0&&surface[j].vt>=0&&Math.abs(surface[j].u)<best){
      i=j;best=Math.abs(surface[j].u);
    }
  }
  if(i<1||i>n-2||!Number.isFinite(best)||best>.45)return null;
  const a=surface[i-1],b=surface[i],ds=(a.ds+b.ds)/2,f=a.ue/(a.ue+b.ue||1);
  const U=boundary(surface.slice(0,i).reverse(),c,e.tripU,ds*f);
  const L=boundary(surface.slice(i),c,e.tripL,ds*(1-f));
  return {U,L,cd:U.drag==null||L.drag==null?null:U.drag+L.drag,cdF:U.cdF+L.cdF};
}
function solve(c,pre){
  check(c);pre=pre||prepare(c);
  const base=pass(c,pre,null);
  if(!c.viscous||!c.coupled)return base;
  if(!pre.src)pre.src=sourceMap(pre);
  const sigma=new Float64Array(pre.pn.length);
  let run=base,conv=false,history=[],reason='',omega=.35;
  const maxIter=c.maxIter??32;
  for(let i=0;i<maxIter;i++){
    if(run.parts.some(p=>!p.bl)){reason='Missing stagnation point';break}
    if(run.cpmin<=run.critical){reason='Local sonic limit';break}
    const target=displacementSources(pre,run.surfaces);
    if(!target){reason='No attached branch';break}
    let norm=0;
    for(let j=0;j<sigma.length;j++)norm=Math.max(norm,Math.abs(target[j]-sigma[j]));
    if(!Number.isFinite(norm)||norm>.6){reason='Excessive displacement slope';break}
    history.push(norm);
    if(norm<.0005&&i>=2){conv=true;break}
    if(i+1===maxIter)break;
    if(i>2&&norm>1.4*history[i-1])omega=Math.max(.13,.75*omega);
    for(let j=0;j<sigma.length;j++)sigma[j]+=omega*(target[j]-sigma[j]);
    run=pass(c,pre,correction(pre,sigma));
  }
  run.interaction={converged:conv,iterations:history.length,defect:history.at(-1)??null,history,
    baseCL:base.cl,baseCm:base.cm,reason:conv?'':reason||'Iteration limit'};
  if(!conv){
    run.warnings.push('Displacement iteration did not converge. '+run.interaction.reason+'. Coefficients are diagnostic only.');
    run.cd=null;run.ld=null;
    for(const part of run.parts)part.cd=null;
  }
  return run;
}
function pass(c,pre,corr){
  const {surfaces,vx,vy,residual,clGamma}=panelFlow(pre,c,corr);
  const cautions=[],warnings=[],notes=[];
  const parts=c.elements.map((e,k)=>{
    const ps=surfaces.slice(k*c.n,(k+1)*c.n);
    const forces=loads(ps,c);
    const bl=c.viscous?blayer(ps,c,e):null;
    if(c.viscous){
      if(!bl)warnings.push(e.name+': no usable stagnation point.');
      else for(let side of ['U','L']){
        const d=bl[side],name=e.name+(side==='U'?' upper':' lower');
        if(d.sep)(d.sep.x>=.95?cautions:warnings).push(name+': turbulent separation indicator at '+d.sep.x.toFixed(3)+' local chord.'+(d.sep.x>=.95?' Drag uses the last attached station.':''));
        if(d.transition?.why==='laminar separation'){
          const early=d.transition.rt<160;
          (early?cautions:notes).push(name+': assumed immediate transition at laminar separation ('+d.transition.x.toFixed(3)+').');
        }
      }
      if(c.re*e.chord<80000)cautions.push(e.name+': local Reynolds number is below 80,000.');
    }
    return {...forces,name:e.name,bl,cd:bl?.cd??null,cdF:bl?.cdF??null};
  });
  const cpmin=Math.min(...parts.map(e=>e.cpmin)),critical=sonic(c.mach);
  if(cpmin<=critical)warnings.push('Local sonic limit exceeded. The pressure correction is outside its range.');
  if(c.mach>0&&cpmin>critical&&cpmin<.85*critical)cautions.push('Close to the local sonic limit. Treat the pressure correction with caution.');
  if(c.mach>.3)cautions.push('The boundary layer and velocity field remain incompressible.');
  if(Math.abs(c.alpha)>10||c.elements.some(e=>Math.abs(e.angle)>30))cautions.push('Large incidence or deflection. Attached flow may be unrealistic.');
  for(let d of pre.pairs)if(d.gap<.005)cautions.push('Gap below 0.5% of reference chord. Check panel refinement and viscous blockage.');
  const cd=parts.every(e=>e.cd>0)&&cpmin>critical?sum(parts,'cd'):null;
  const cl=sum(parts,'cl'),cm=sum(parts,'cm'),cdp=sum(parts,'cdp');
  return {parts,surfaces,vx,vy,cl,cm,cpmin,cd,cdF:parts.every(p=>p.bl)?sum(parts,"cdF"):null,cdp,ld:cd?cl/cd:null,alpha:c.alpha,re:c.re,mach:c.mach,
    warnings,cautions,notes,critical,clGamma,residual,gs:pre.gs,pairs:pre.pairs};
}
function target(c,cl,pre){
  pre=pre||prepare(c);let a=clamp(c.alpha,-25,25);
  for(let i=0;i<12;i++){
    const v=solve({...c,alpha:a},pre);
    if(v.interaction&&!v.interaction.converged)throw Error('Displacement iteration failed during lift targeting. Adjust incidence or use one-way mode.');
    if(Math.abs(v.cl-cl)<1e-5 && v.cpmin>v.critical)return v;
    const next=solve({...c,alpha:a+.01},pre);
    if(next.interaction&&!next.interaction.converged)throw Error('Lift slope needs a converged neighbouring point.');
    const slope=(next.cl-v.cl)*100;
    if(Math.abs(slope)<1e-6)break;
    const b=clamp(a-(v.cl-cl)/slope,-25,25);
    if(b===a)break;
    a=b;
  }
  throw Error('Target lift could not be bracketed in the model range. Try a closer target or reduce Mach.');
}
// Import one Selig or Lednicer contour, or a multi-element blade file.
function parse(text){
  if(typeof text!=='string'||text.length>3000000)throw Error('Please use a coordinate file under 3 MB.');
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).map(l=>l.split(/[!#]/)[0].trim()).filter(Boolean);
  let groups=[[]],counts=null;
  for(let line of lines){
    const cols=line.replace(/([\d.])[dD]([+-]?\d+)/g,'$1e$2').split(/[,;\s]+/).map(Number);
    if(cols.length!==2||!cols.every(Number.isFinite))continue;
    if(cols[0]===999&&cols[1]===999){if(groups.at(-1).length)groups.push([]);continue}
    if(!groups[0].length&&cols.every(v=>Number.isInteger(v)&&v>=4&&v<=12000)){counts=cols;continue}
    groups.at(-1).push(cols);
  }
  groups=groups.filter(g=>g.length);
  if(!groups.length||groups.length>6)throw Error('Provide one to six contours in two numeric columns. Separate elements with 999 999.');
  if(counts&&groups.length===1&&groups[0].length===counts[0]+counts[1]){
    const p=groups[0],u=p.slice(0,counts[0]),l=p.slice(counts[0]);
    groups=[u.reverse().concat(l)];
  }
  const notes=[];
  const elements=groups.map((ps,i)=>{
    let P=ps.filter((p,i)=>!i||dist(p,ps[i-1])>1e-10);
    if(P.length<9||P.length>12000)throw Error('Each contour needs 9 to 12,000 distinct samples.');
    const te=[(P[0][0]+P.at(-1)[0])/2,(P[0][1]+P.at(-1)[1])/2];
    const le=P.reduce((a,b)=>dist(a,te)>dist(b,te)?a:b),ch=dist(te,le);
    if(ch<1e-7||dist(P[0],P.at(-1))>.12*ch)throw Error('Expected trailing edge, leading edge, then trailing edge. Check the order and units.');
    const a=Math.atan2(te[1]-le[1],te[0]-le[0]),cs=Math.cos(a),sn=Math.sin(a);
    P=P.map(([x,y])=>[((x-le[0])*cs+(y-le[1])*sn)/ch,((y-le[1])*cs-(x-le[0])*sn)/ch]);
    if(area(P)<0)P.reverse();
    if(dist(P[0],P.at(-1))>1e-5){
      // Taper a finite trailing-edge gap over the final 20% chord.
      const leading=indexLE(P),A=P[0],B=P.at(-1);
      P=P.map(([x,y],j)=>{const t=clamp((x-.8)/.2,0,1),r=j<leading?A:B,b=t*t*(3-2*t);return [x+(1-r[0])*b,y-r[1]*b]});
      notes.push('Element '+(i+1)+': finite trailing edge tapered closed over the aft 20% chord.');
    }
    P[0]=[1,0];P[P.length-1]=[1,0];
    const e=element(groups.length===1?'Profile':'Element '+(i+1),'DAT',ch,...le,-a/rad);e.custom=P;return e;
  });
  return {elements,notes};
}
function coords(P){return P.map(p=>p.map(v=>v.toFixed(9)).join('  ')).join('\n')}
function blade(c){
  const gs=geometry(c);
  const x=gs.flatMap(g=>g.G.map(p=>p[0])),y=gs.flatMap(g=>g.G.map(p=>p[1]));
  const bounds=[Math.min(...x)-2,Math.max(...x)+2,Math.min(...y)-3,Math.max(...y)+3];
  return 'MultiElementAirfoil\n'+bounds.map(t=>t.toFixed(6)).join('  ')+'\n'+gs.map(g=>coords(g.G)).join('\n999.0  999.0\n')+'\n';
}
// Adjust overlap or minimum clearance while preserving the longitudinal position for gap edits.
function adjacent(c,k){
  const e=c.elements[k];
  const order=c.elements.map((q,j)=>j).sort((a,b)=>c.elements[a].x-c.elements[b].x);
  const j=order.indexOf(k);return j>0?order[j-1]:order[1];
}
function rig(c,k,j,overlap,gap){
  const e=c.elements[k],other=c.elements[j],isAft=e.x>=other.x;
  const end=t=>t.x+t.chord*Math.cos(t.angle*rad);
  e.x=isAft?end(other)-overlap:other.x+overlap-e.chord*Math.cos(e.angle*rad);
  if(gap==null)return;
  if(!finite(gap,.0002,1))throw Error('Choose a positive gap between 0.02% and 100% chord.');
  const gs=geometry(c),A=gs[k].G,B=gs[j].G;
  const sign=isAft?-1:1;
  const dy= isAft ? B[0][1]-e.y : other.y-A[0][1];
  const f=t=>clearance(A.map(p=>[p[0],p[1]+dy+sign*t]),B).gap;
  let lo=0,hi=.02;
  if(f(lo)>gap+1e-6)throw Error('The requested gap is smaller than the horizontal clearance. Increase overlap.');
  while(f(hi)<gap&&hi<6)hi*=2;
  if(hi>=6)throw Error('Unable to place this element within the allowed region.');
  for(let i=0;i<21;i++){let m=(lo+hi)/2;if(f(m)<gap)lo=m;else hi=m}
  e.y+=dy+sign*hi;
}
// For field display, replace distant panels by their circulation and first moment.
// Nearby panels and every queried surface coefficient use analytic influence functions.
function flowAt(r,x,y,exact=false){
  let vx=r.vx,vy=r.vy;
  for(let p of r.surfaces){
    const dx=x-p.x,dy=y-p.y,d2=dx*dx+dy*dy;
    if(!exact&&d2>16*p.ds*p.ds){
      const w=p.ds*inv2pi/d2,g=(p.g0+p.g1)*.5,h=(p.g1-p.g0)*p.ds/12;
      const b=g+2*(p.tx*dx+p.ty*dy)*h/d2;
      vx+=w*(dx*p.sigma-dy*b+p.ty*h);vy+=w*(dy*p.sigma+dx*b-p.tx*h);
    }else{
      const [a,b,c,d]=kernel(p,x,y,false);
      vx+=a*p.g0+c*p.g1+(b+d)*p.sigma;vy+=b*p.g0+d*p.g1-(a+c)*p.sigma;
    }
  }
  return [vx,vy];
}
function field(r,bounds,res=260){
  const {left,top,w,h}=bounds;
  const nx=res,ny=Math.max(28,Math.min(260,Math.round(nx*h/w))),q=new Float32Array(nx*ny);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=left+w*i/(nx-1),y=top-h*j/(ny-1),[u,v]=flowAt(r,x,y);
    q[j*nx+i]=Math.sqrt(u*u+v*v);
  }
  const lines=[],minStep=w/470;
  function trace(x,y,dir){
    let path=[];
    for(let j=0;j<600;j++){
      if(x<left-.015*w||x>left+1.015*w||y<top-1.02*h||y>top+.02*h)break;
      const [u,v]=flowAt(r,x,y),s=Math.sqrt(u*u+v*v);
      if(s<.028||s>12)break;
      path.push([x,y,s]);
      const dt=dir*minStep/s;
      const [u1,v1]=flowAt(r,x+.5*dt*u,y+.5*dt*v);
      x+=dt*u1;y+=dt*v1;
    }
    return path;
  }
  // Seed across the scene centre and at every immediate slot.
  const ns=Math.max(14,Math.min(52,Math.round(70*h/w)));
  const seeds=rng(ns,i=>[left+.5*w,top-h*(i+.5)/ns]);
  for(const d of r.pairs){
    if(d.gap<.08&&d.p&&d.q)seeds.push([.5*(d.p[0]+d.q[0]),.5*(d.p[1]+d.q[1])]);
  }
  for(const [x,y] of seeds){
    if(r.gs.some(g=>inside([x,y],g.G)))continue;
    const l=trace(x,y,-1).reverse();l.pop();
    const path=l.concat(trace(x,y,1));
    if(path.length>8)lines.push(path);
  }
  return {bounds,nx,ny,q,lines};
}
return {element,preset,check,naca,local,geometry,inspect,prepare,solve,target,parse,blade,coords,
        inside,clearance,adjacent,rig,flowAt,field,pressure,sonic,clamp,factor,area};
})();
if(typeof module!=='undefined')module.exports=Aero;
