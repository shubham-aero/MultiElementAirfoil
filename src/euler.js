// MultiElementAirfoil | steady compressible Euler solver for an ideal gas.
// Independent vertex-centred finite volumes on a wall-conforming mesh.
'use strict';
const Euler=(()=>{
const F=typeof Aero==='undefined'?require('./solver.js'):Aero;
const pi=Math.PI,rad=pi/180,gm=1.4,gm1=.4,clamp=F.clamp;
const real=n=>new Float64Array(n),ints=n=>new Int32Array(n);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const sizes=[44,76,120,176];
function plan(c,o){
  F.check(c);
  if(!Number.isFinite(o.mach)||o.mach<.35||o.mach>.95)throw Error('Use a free-stream Mach number from 0.35 to 0.95.');
  if(!Number.isFinite(o.alpha)||Math.abs(o.alpha)>15)throw Error('Set incidence between −15° and 15°.');
  if(!Number.isInteger(o.level)||!sizes[o.level])throw Error('Select a mesh density.');
  if(!Number.isInteger(o.steps)||o.steps<100||o.steps>8000)throw Error('Use a step limit from 100 to 8,000.');
  if(!o.sweep)return [o.mach];
  if(o.sweep!==true||!Number.isFinite(o.end)||o.end<.35||o.end>.95||!Number.isFinite(o.increment)||o.increment<.001)
    throw Error('Set a Mach endpoint from 0.35 to 0.95 and a positive step of at least 0.001.');
  const count=1+Math.floor(Math.abs(o.end-o.mach)/o.increment+1e-8);
  if(count<2||count>21)throw Error('Choose between 2 and 21 Mach points.');
  return Array.from({length:count},(_,i)=>+(o.mach+Math.sign(o.end-o.mach)*o.increment*i).toFixed(8));
}
// Delaunay triangulation by incremental cavity insertion.
function triangulate(nodes){
  const n=nodes.length;
  const order=nodes.map((_,i)=>i).sort((i,j)=>nodes[i][0]-nodes[j][0]||nodes[i][1]-nodes[j][1]);
  const mid=nodes[n-1],big=16*(nodes[order[n-1]][0]-nodes[order[0]][0]);
  const P=nodes.concat([[mid[0]-big,mid[1]-big],[mid[0]+big,mid[1]-big],[mid[0],mid[1]+big]]);
  let active=[],done=[];
  function add(i,j,k){
    const a=P[i],b=P[j],c=P[k],u=b[0]-a[0],v=b[1]-a[1],s=c[0]-a[0],t=c[1]-a[1];
    const d=2*(u*t-v*s);if(Math.abs(d)<1e-20)return;
    const r=u*u+v*v,q=s*s+t*t,x=(t*r-v*q)/d,y=(u*q-s*r)/d;
    active.push({i:d>0?i:j,j:d>0?j:i,k,x:a[0]+x,y:a[1]+y,r:x*x+y*y});
  }
  add(n,n+1,n+2);
  const keep=t=>{if(t.i<n&&t.j<n&&t.k<n)done.push(t)};
  for(const k of order){
    const [x,y]=P[k],edges=new Map();
    function edge(i,j){
      const key=Math.min(i,j)*(n+3)+Math.max(i,j);
      if(!edges.delete(key))edges.set(key,[i,j]);
    }
    let m=0;
    for(const t of active){
      const dx=x-t.x,dy=y-t.y;
      if(dx>0&&dx*dx>t.r*(1+1e-12)){keep(t);continue}
      if(dx*dx+dy*dy<=t.r*(1+1e-12)){edge(t.i,t.j);edge(t.j,t.k);edge(t.k,t.i)}
      else active[m++]=t;
    }
    active.length=m;
    for(const [a,b] of edges.values())add(a,b,k);
  }
  active.forEach(keep);return done;
}
// Re-sample each branch by arclength, with smaller spacing near tips and slots.
function makeWalls(c,level){
  const longest=Math.max(...c.elements.map(e=>e.chord)),res=sizes[level];
  const detailed=c.elements.map(e=>{
    const P=F.local(e,480),a=e.angle*rad,cs=Math.cos(a)*e.chord,sn=Math.sin(a)*e.chord;
    const G=P.map(([x,y])=>[e.x+cs*x+sn*y,e.y+cs*y-sn*x]);
    return {e,G,P};
  });
  const checked=F.inspect(detailed);
  if(checked.errors.length)throw Error(checked.errors.join(' '));
  const gs=detailed.map(({e,P,G},k)=>{
    const h=e.chord/Math.max(26,Math.round(res*Math.sqrt(e.chord/longest)));
    const spacing=P.map(([x,y],j)=>{
      let delta=h*Math.min(1,.14+3.95*Math.sqrt(Math.max(0,x)),.36+11*Math.max(0,1-x));
      for(let l=0;l<detailed.length;l++)if(l!==k){
        for(const q of detailed[l].G){
          const dx=G[j][0]-q[0],dy=G[j][1]-q[1];
          if(Math.abs(dx)<delta*4&&Math.abs(dy)<delta*4)delta=Math.min(delta,.26*Math.sqrt(dx*dx+dy*dy));
        }
      }
      if(delta<1e-6*longest)throw Error('A slot or element is too small for the Euler mesh.');
      return delta;
    });
    const contour=[],local=[],hs=[];
    let split;
    for(const offset of [0,240]){
      if(offset)split=contour.length;
      const arc=[0];
      for(let j=offset+1;j<=offset+240;j++)arc.push(arc.at(-1)+2*distance(G[j],G[j-1])/(spacing[j]+spacing[j-1]));
      const count=Math.round(arc.at(-1));
      if(count>550)throw Error('Too many wall nodes in a narrow slot. Increase clearance or reduce mesh density.');
      let j=1;
      for(let i=0;i<count;i++){
        const t=arc.at(-1)*i/count;
        while(j<240&&arc[j]<t)j++;
        const f=(t-arc[j-1])/(arc[j]-arc[j-1]),a=offset+j-1;
        const lerp=(u,v)=>u+(v-u)*f;
        contour.push(G[a].map((u,q)=>lerp(u,G[a+1][q])));
        local.push(lerp(P[a][0],P[a+1][0]));
        hs.push(lerp(spacing[a],spacing[a+1]));
      }
    }
    contour.push(contour[0]);return {G:contour,local,hs,split,e};
  });
  const check=F.inspect(gs);
  if(check.errors.length)throw Error('Wall discretisation failed. Refine the grid or increase clearance.');
  return {gs,pairs:checked.pairs};
}
function mesh(c,level){
  const {gs,pairs}=makeWalls(c,level),P=[],wallH=[],segments=[];
  gs.forEach((g,k)=>{
    g.offset=P.length;
    const n=g.local.length;
    for(let i=0;i<n;i++){
      const j=g.offset+i;
      segments.push({i:j,j:g.offset+(i+1)%n,k});
      P.push(g.G[i]);wallH.push(g.hs[i]);
    }
  });
  const nw=P.length;
  const xs=P.map(a=>a[0]),ys=P.map(a=>a[1]);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const cx=(x0+x1)/2,cy=(y0+y1)/2,L=Math.max(x1-x0,y1-y0),R=14*L;
  const solid=(x,y)=>x>=x0&&x<=x1&&y>=y0&&y<=y1&&gs.some(g=>F.inside([x,y],g.G));
  const nf=48;
  for(let j=0;j<nf;j++)P.push([cx+R*Math.cos(j*2*pi/nf),cy+R*Math.sin(j*2*pi/nf)]);
  const fixed=P.length;
  function spacing(x,y){
    let h=R;
    for(let j=0;j<nw;j++){
      const u=x-P[j][0],v=y-P[j][1],d=Math.sqrt(u*u+v*v);
      h=Math.min(h,wallH[j]+.17*d+.073*Math.max(0,d-.4*L));
    }
    return h;
  }
  for(const g of gs)for(let j=0;j<g.local.length;j++){
    const a=g.G[j],b=g.G[(j+g.local.length-1)%g.local.length],d=g.G[j+1];
    let tx=d[0]-b[0],ty=d[1]-b[1];
    if(j===0){tx=Math.sin(rad*g.e.angle);ty=Math.cos(rad*g.e.angle)}
    const f=.84*g.hs[j]/Math.hypot(tx,ty),x=a[0]+ty*f,y=a[1]-tx*f;
    if(!solid(x,y)&&!P.some(p=>(x-p[0])**2+(y-p[1])**2<(.58*g.hs[j])**2))P.push([x,y]);
  }
  const strip=P.length;
  const triangles=()=>triangulate(P).filter(({i,j,k})=>!solid((P[i][0]+P[j][0]+P[k][0])/3,(P[i][1]+P[j][1]+P[k][1])/3));
  let T;
  for(let pass=0;pass<32;pass++){
    T=triangles();
    const open=[];
    for(const t of T){
      if((t.x-cx)**2+(t.y-cy)**2>(.94*R)**2)continue;
      const h=spacing(t.x,t.y);
      if(t.r>(.82*h)**2&&!solid(t.x,t.y))open.push([t.x,t.y,h]);
    }
    const start=P.length;
    for(const [x,y,h] of open){
      let good=true;
      for(let j=start;j<P.length;j++)if((x-P[j][0])**2+(y-P[j][1])**2<(.81*h)**2){good=false;break}
      if(good)P.push([x,y]);
    }
    if(P.length===start)break;
    if(P.length>20000||pass===31)throw Error('Mesh refinement exceeded its limit. Inspect slots or reduce density.');
  }
  for(let pass=0;pass<3;pass++){
    const ax=real(P.length),ay=real(P.length),aw=real(P.length);
    for(const {i,j,k} of T){
      const x=(P[i][0]+P[j][0]+P[k][0])/3,y=(P[i][1]+P[j][1]+P[k][1])/3,w=1/spacing(x,y);
      for(const l of [i,j,k]){ax[l]+=w*x;ay[l]+=w*y;aw[l]+=w}
    }
    for(let l=strip;l<P.length;l++)if(aw[l]){
      P[l][0]=.14*P[l][0]+.86*ax[l]/aw[l];
      P[l][1]=.14*P[l][1]+.86*ay[l]/aw[l];
    }
    T=triangles();
  }
  const n=P.length,edges=new Map(),area=real(n),wx=real(n),wy=real(n);
  const key=(i,j)=>Math.min(i,j)*n+Math.max(i,j);
  function addEdge(i,j,x,y){
    const k=key(i,j),a=P[i],b=P[j],nx=y-.5*(a[1]+b[1]),ny=.5*(a[0]+b[0])-x;
    if(!edges.has(k))edges.set(k,{i,j,nx,ny,count:1});
    else{const e=edges.get(k);e.nx-=nx;e.ny-=ny;e.count++}
  }
  for(const {i,j,k} of T){
    const a=P[i],b=P[j],d=P[k];
    const third=((b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0]))/6;
    area[i]+=third;area[j]+=third;area[k]+=third;
    const x=(a[0]+b[0]+d[0])/3,y=(a[1]+b[1]+d[1])/3;
    addEdge(i,j,x,y);addEdge(j,k,x,y);addEdge(k,i,x,y);
  }
  const fail=()=>{throw Error('The mesh could not close around every wall. Refine the grid, widen the gap or inspect the contour.')};
  if(area.some(a=>!(a>0))||[...edges.values()].filter(e=>e.count===1).length!==fixed)fail();
  for(const {i,j} of segments){
    if(edges.get(key(i,j))?.count!==1)fail();
    const nx=(P[i][1]-P[j][1])*.5,ny=(P[j][0]-P[i][0])*.5;
    wx[i]+=nx;wx[j]+=nx;wy[i]+=ny;wy[j]+=ny;
  }
  for(let i=0;i<nf;i++)if(edges.get(key(nw+i,nw+(i+1)%nf))?.count!==1)fail();
  const essential={x:Float64Array.from(P,p=>p[0]),y:Float64Array.from(P,p=>p[1]),
    tri:Int32Array.from(T.flatMap(t=>[t.i,t.j,t.k])),bounds:{x0,x1,y0,y1},nw,nf,gs,pairs};
  return {essential,area,n,wx,wy,edges:[...edges.values()]};
}
// Median dual face vectors, least-squares stencils and x-ordered sweeps.
function graph(grid){
  const {n,edges,essential:{x,y,nw,nf}}=grid,m=edges.length;
  const left=ints(m),right=ints(m),nx=real(m),ny=real(m),len=real(m),dx=real(m),dy=real(m);
  const xx=real(n),xy=real(n),yy=real(n),lx=real(m),ly=real(m),rx=real(m),ry=real(m);
  const order=Int32Array.from(x,(_,i)=>i).sort((i,j)=>x[i]-x[j]||y[i]-y[j]);
  const rank=ints(n),start=ints(n+1),back=ints(n+1);
  for(let z=0;z<n;z++)rank[order[z]]=z;
  for(let e=0;e<m;e++){
    const t=edges[e],s=rank[t.i]<rank[t.j]?1:-1;
    const i=left[e]=s>0?t.i:t.j,j=right[e]=s>0?t.j:t.i;
    start[rank[i]+1]++;back[rank[j]+1]++;
    len[e]=Math.hypot(t.nx,t.ny);nx[e]=s*t.nx/len[e];ny[e]=s*t.ny/len[e];
    const u=dx[e]=x[j]-x[i],v=dy[e]=y[j]-y[i],w=1/(u*u+v*v);
    for(const k of [i,j]){xx[k]+=w*u*u;xy[k]+=w*u*v;yy[k]+=w*v*v}
  }
  for(let i=1;i<=n;i++){start[i]+=start[i-1];back[i]+=back[i-1]}
  const a=start.slice(),b=back.slice(),forward=ints(m),reverse=ints(m);
  for(let e=0;e<m;e++){
    const i=left[e],j=right[e],u=dx[e],v=dy[e],w=1/(u*u+v*v);
    forward[a[rank[i]]++]=e;reverse[b[rank[j]]++]=e;
    const ci=w/(xx[i]*yy[i]-xy[i]*xy[i]),cj=w/(xx[j]*yy[j]-xy[j]*xy[j]);
    lx[e]=ci*(yy[i]*u-xy[i]*v);ly[e]=ci*(xx[i]*v-xy[i]*u);
    rx[e]=cj*(yy[j]*u-xy[j]*v);ry[e]=cj*(xx[j]*v-xy[j]*u);
  }
  const border=ints(n);border.fill(1,nw,nw+nf);
  return {left,right,nx,ny,len,dx,dy,lx,ly,rx,ry,order,start,back,forward,reverse,border,m};
}
// Scale velocity by a_inf, pressure by rho_inf a_inf², density by rho_inf.
function integrate(grid,g,o,stepReport){
  const {n,wx,wy,essential:{nw,x,y}}=grid;
  const {left,right,nx,ny,len,dx,dy,lx,ly,rx,ry,order,start,back,forward,reverse,border,m}=g;
  const mach=o.mach,alpha=o.alpha*rad,cs=Math.cos(alpha),sn=Math.sin(alpha);
  const u0=mach*cs,v0=mach*sn,p0=1/gm,q0=.5*mach*mach;
  const D=real(n).fill(1),X=real(n).fill(u0),Y=real(n).fill(v0),E=real(n).fill(2.5*p0+q0);
  const U=real(n),V=real(n),P=real(n),A=real(n),H=real(n);
  const W=real(4*n),gx=real(4*n),gy=real(4*n),sensor=real(n);
  const lambda=real(m),diag=real(n),B=real(4*n),delta=real(4*n);
  let reset=0,history=[],converged=false,initial=0;
  // Approximate LU-SGS factorisation with a scalar spectral-radius split.
  function sweep(sign){
    const faces=sign>0?forward:reverse,base=sign>0?start:back,to=sign>0?right:left;
    for(let z=sign>0?0:n-1;z>=0&&z<n;z+=sign){
      const i=order[z],a=i*4;if(border[i])continue;
      const inv=diag[i];
      const d=delta[a]=B[a]*inv,x=delta[a+1]=B[a+1]*inv,y=delta[a+2]=B[a+2]*inv,en=delta[a+3]=B[a+3]*inv;
      const u=U[i],v=V[i],h=H[i],du=x-u*d,dv=y-v*d;
      const dp=gm1*(en-u*x-v*y+.5*(u*u+v*v)*d),dh=en+dp-h*d;
      for(let p=base[z];p<base[z+1];p++){
        const e=faces[p],b=4*to[e],f=.5*sign*len[e],s=.5*lambda[e];
        const fx=nx[e]*f,fy=ny[e]*f,un=u*fx+v*fy,dn=x*fx+y*fy;
        B[b]+=dn+s*d;
        B[b+1]+=u*dn+un*du+fx*dp+s*x;
        B[b+2]+=v*dn+un*dv+fy*dp+s*y;
        B[b+3]+=h*dn+un*dh+s*en;
      }
    }
  }
  const fail=()=>{throw Error('Euler iteration became unstable. Inspect the geometry, refine the mesh or reduce incidence or Mach.')};
  for(let step=0;step<=o.steps;step++){
    for(let i=0;i<n;i++){
      const a=i*4,u=U[i]=X[i]/D[i],v=V[i]=Y[i]/D[i];
      const p=P[i]=gm1*(E[i]-.5*(X[i]*u+Y[i]*v));
      A[i]=Math.sqrt(gm*p/D[i]);H[i]=(E[i]+p)/D[i];
      W[a]=D[i];W[a+1]=u;W[a+2]=v;W[a+3]=p;
    }
    const blend=clamp((step-18)/55,0,1);
    B.fill(0);diag.fill(0);gx.fill(0);gy.fill(0);sensor.fill(0);
    if(blend)for(let e=0;e<m;e++){
      const i=left[e],j=right[e],a=i*4,b=j*4;
      const s=Math.abs(P[i]-P[j])/(P[i]+P[j]);
      sensor[i]=Math.max(sensor[i],s);sensor[j]=Math.max(sensor[j],s);
      for(let k=0;k<4;k++){
        const dw=W[b+k]-W[a+k];
        gx[a+k]+=lx[e]*dw;gy[a+k]+=ly[e]*dw;gx[b+k]+=rx[e]*dw;gy[b+k]+=ry[e]*dw;
      }
    }
    for(let e=0;e<m;e++){
      const i=left[e],j=right[e],a=i*4,b=j*4,ex=nx[e],ey=ny[e],ds=len[e];
      let dl=D[i],ul=U[i],vl=V[i],pl=P[i],dr=D[j],ur=U[j],vr=V[j],pr=P[j];
      const wl=ul*ex+vl*ey,wr=ur*ex+vr*ey;
      const spec=lambda[e]=1.08*ds*Math.max(Math.abs(wl)+A[i],Math.abs(wr)+A[j]);
      diag[i]+=spec;diag[j]+=spec;
      if(blend){
        const sx=dx[e],sy=dy[e];
        const fi=blend*.5*clamp(1.35-6*sensor[i],0,1),fj=blend*.5*clamp(1.35-6*sensor[j],0,1);
        const ld=fi*(gx[a]*sx+gy[a]*sy),lp=fi*(gx[a+3]*sx+gy[a+3]*sy);
        const rd=fj*(gx[b]*sx+gy[b]*sy),rp=fj*(gx[b+3]*sx+gy[b+3]*sy);
        if(Math.abs(ld)<.35*dl&&Math.abs(lp)<.35*pl){
          dl+=ld;pl+=lp;ul+=fi*(gx[a+1]*sx+gy[a+1]*sy);vl+=fi*(gx[a+2]*sx+gy[a+2]*sy);
        }
        if(Math.abs(rd)<.35*dr&&Math.abs(rp)<.35*pr){
          dr-=rd;pr-=rp;ur-=fj*(gx[b+1]*sx+gy[b+1]*sy);vr-=fj*(gx[b+2]*sx+gy[b+2]*sy);
        }
      }
      // Roe flux, quadratic entropy fix on the acoustic eigenvalues.
      const el=pl*2.5+.5*dl*(ul*ul+vl*vl),er=pr*2.5+.5*dr*(ur*ur+vr*vr);
      const nl=ul*ex+vl*ey,nr=ur*ex+vr*ey;
      const mean=Math.sqrt(dl*dr),f=mean/(dl+mean);
      const u=ul+f*(ur-ul),v=vl+f*(vr-vl),h=(1-f)*(el+pl)/dl+f*(er+pr)/dr;
      const c2=gm1*(h-.5*(u*u+v*v)),sound=Math.sqrt(c2),un=u*ex+v*ey;
      const adv=Math.abs(un),eps=.12*sound;
      let l=Math.abs(un-sound),r=Math.abs(un+sound);
      if(l<eps)l=.5*(l*l/eps+eps);if(r<eps)r=.5*(r*r/eps+eps);
      const dp=pr-pl,du=mean*sound*(nr-nl);
      const lo=(l-adv)*(dp-du)*.5/c2,hi=(r-adv)*(dp+du)*.5/c2;
      const mass=lo+hi,mom=sound*(hi-lo),half=.5*ds;
      const fl=dl*nl,fr=dr*nr;
      const fd=half*(fl+fr-adv*(dr-dl)-mass);
      const fx=half*(fl*ul+fr*ur+(pr+pl-mom)*ex-adv*(dr*ur-dl*ul)-mass*u);
      const fy=half*(fl*vl+fr*vr+(pr+pl-mom)*ey-adv*(dr*vr-dl*vl)-mass*v);
      const fe=half*(nl*(el+pl)+nr*(er+pr)-adv*(er-el)-mass*h-un*mom);
      B[a]-=fd;B[b]+=fd;B[a+1]-=fx;B[b+1]+=fx;B[a+2]-=fy;B[b+2]+=fy;B[a+3]-=fe;B[b+3]+=fe;
    }
    for(let i=0;i<nw;i++){
      const a=i*4;B[a+1]-=P[i]*wx[i];B[a+2]-=P[i]*wy[i];diag[i]+=A[i]*Math.hypot(wx[i],wy[i]);
    }
    const cfl=Math.min(12,1.5+.085*step);
    let norm=0;
    for(let i=0;i<n;i++)if(!border[i]){
      const a=i*4,scale=1/diag[i];
      norm+=scale*scale*(B[a]*B[a]+B[a+1]*B[a+1]+B[a+2]*B[a+2]+B[a+3]*B[a+3]*.16);
      diag[i]=scale/(.5+1/cfl);
    }
    norm=Math.sqrt(norm/n);if(!Number.isFinite(norm))fail();
    if(!step)initial=norm;
    if(step%20===0||step===o.steps){
      let fx=0,fy=0,cm=0,maxMach=0;
      for(let i=0;i<nw;i++){
        const cp=(P[i]-p0)/q0;
        fx+=cp*wx[i];fy+=cp*wy[i];cm+=cp*((y[i]-o.refY)*wx[i]-(x[i]-o.refX)*wy[i]);
        maxMach=Math.max(maxMach,Math.sqrt(U[i]**2+V[i]**2)/A[i]);
      }
      history.push({step,norm,ratio:norm/initial,cl:fy*cs-fx*sn,cdp:fx*cs+fy*sn,cm,maxMach});
      stepReport(step,history.at(-1));
      if(step>=160&&norm<1e-6){converged=true;break}
      if(step===o.steps)break;
    }
    sweep(1);sweep(-1);
    for(let i=0;i<n;i++)if(!border[i]){
      const a=i*4;
      for(let r=1;;r*=.5){
        if(r<1/512)fail();
        const d=D[i]+r*delta[a],x=X[i]+r*delta[a+1],y=Y[i]+r*delta[a+2],en=E[i]+r*delta[a+3];
        const p=gm1*(en-.5*(x*x+y*y)/d);
        if(d>.01&&p>.005&&d<8&&p<12){D[i]=d;X[i]=x;Y[i]=y;E[i]=en;break}
        reset++;
      }
    }
  }
  const M=Float64Array.from(U,(u,i)=>Math.sqrt(u*u+V[i]*V[i])/A[i]);
  const cp=Float64Array.from(P,p=>(p-p0)/q0);
  const pt=Float64Array.from(M,(v,i)=>gm*P[i]*((1+.2*v*v)/(1+.2*mach**2))**3.5);
  return {mach,cp,M,U,V,D,P,pt,peak:Math.max(...M),history,converged,reset,...history.at(-1)};
}
// Look for compact compressions at downstream sonic crossings. A pocket
// reaching the trailing edge is not sufficient evidence of a wall shock.
function detect(row,converged){
  const pockets=[],events=[];
  const cross=(a,b)=>a.u+(b.u-a.u)*(1-a.M)/(b.M-a.M);
  for(let l=0;l<row.length;){
    if(row[l].M<=1){l++;continue}
    const begin=l;
    while(l<row.length&&row[l].M>1)l++;
    const open=l>=row.length-1;
    const pocket={start:begin?cross(row[begin-1],row[begin]):row[0].u,end:open?null:cross(row[l-1],row[l]),
      peak:Math.max(...row.slice(begin,l).map(a=>a.M)),status:!converged?'Unconverged':open?'At trailing edge':'No sharp jump'};
    pockets.push(pocket);
    if(!converged||open||l-begin<2)continue;
    let i=0,steep=0;
    for(let j=Math.max(begin+1,l-3);j<=Math.min(l+1,row.length-2);j++){
      const grad=(row[j].p-row[j-1].p)/(row[j].s-row[j-1].s);
      if(grad>steep){steep=grad;i=j}
    }
    if(i<2)continue;
    let lo=i-1,hi=i;
    while(lo>Math.max(begin,i-4)&&row[lo-1].p<row[lo].p)lo--;
    while(hi<Math.min(i+3,row.length-2)&&row[hi+1].p>row[hi].p)hi++;
    const u=row[lo],v=row[hi],a=row[i-1],b=row[i];
    if(u.ut>0&&v.ut>0&&u.M>=1.04&&v.M<1&&u.M-v.M>.065&&v.p/u.p>1.075&&b.p/a.p>1.017
       &&steep*(v.s-u.s)/Math.max(v.p-u.p,1e-10)>1.19){
      pocket.status=u.M<1.13||b.p/a.p<1.05?'Weak candidate':'Shock candidate';
      events.push({...pocket,x:(a.x+b.x)/2,y:(a.y+b.y)/2,u:(a.u+b.u)/2,width:Math.abs(a.u-b.u),
        m1:u.M,m2:v.M,ratio:v.p/u.p,dcp:v.cp-u.cp,from:u.u,to:v.u,idx:i});
    }
  }
  return {pockets,events};
}
function analyse(grid,r,o){
  const {essential:{x,y,gs},wx,wy}=grid,{M,P,D,pt,cp,U,V}=r;
  const loads=[],surfaces=[],events=[],pockets=[];
  const cs=Math.cos(o.alpha*rad),sn=Math.sin(o.alpha*rad);
  gs.forEach((g,k)=>{
    const n=g.local.length;
    let fx=0,fy=0,cm=0;
    for(let i=g.offset;i<g.offset+n;i++){
      fx+=cp[i]*wx[i];fy+=cp[i]*wy[i];cm+=cp[i]*((y[i]-o.refY)*wx[i]-(x[i]-o.refX)*wy[i]);
    }
    loads.push({k,cl:fy*cs-fx*sn,cdp:fx*cs+fy*sn,cm});
    for(const side of ['Upper','Lower']){
      const row=[];
      for(let j=g.split;j>=0&&j<=n;j+=side==='Upper'?-1:1){
        const i=g.offset+j%n,b=row.at(-1);
        row.push({i,u:g.local[j%n],x:x[i],y:y[i],s:b?b.s+Math.hypot(x[i]-b.x,y[i]-b.y):0,
          M:M[i],p:P[i],rho:D[i],pt:pt[i],cp:cp[i]});
      }
      row.forEach((p,j)=>{
        const a=row[j-1]||p,b=row[j+1]||p;
        p.ut=(U[p.i]*(b.x-a.x)+V[p.i]*(b.y-a.y))/Math.hypot(b.x-a.x,b.y-a.y);
      });
      const scan=detect(row,r.converged);
      for(const e of scan.events){
        const tag='S'+(events.length+1);
        row[e.idx].tag=tag;events.push({k,side,tag,...e});
      }
      scan.pockets.forEach(p=>pockets.push({k,side,...p}));
      surfaces.push({k,side,row});
    }
  });
  return {...r,loads,surfaces,events,pockets,strongest:events.slice().sort((a,b)=>b.dcp-a.dcp)[0]||null};
}
function run(c,o,progress=()=>{}){
  const values=plan(c,o);
  progress(0,values.length,{meshing:true});
  const grid=mesh(c,o.level),geom=grid.essential,links=graph(grid),cases=[];
  for(const [index,mach] of values.entries()){
    try{
      const settings={...o,mach,refX:c.refX,refY:c.refY};
      const r=integrate(grid,links,settings,(step,h)=>progress(index+step/o.steps,values.length,{index,mach,...h}));
      cases.push(analyse(grid,r,settings));
    }catch(err){
      if(values.length===1)throw err;
      cases.push({mach,error:err.message,converged:false,events:[],pockets:[]});
    }
    progress(index+1,values.length);
  }
  return {c,o,geom,cases};
}
function vtk(geom,r){
  if(r.error)throw Error(r.error);
  const {x,y,tri}=geom,n=x.length,t=tri.length/3;
  const lines=['# vtk DataFile Version 3.0','MultiElementAirfoil Euler M='+r.mach+' converged='+r.converged,
    'ASCII','DATASET UNSTRUCTURED_GRID','POINTS '+n+' double'];
  for(let i=0;i<n;i++)lines.push(x[i]+' '+y[i]+' 0');
  lines.push('CELLS '+t+' '+4*t);
  for(let i=0;i<tri.length;i+=3)lines.push('3 '+tri[i]+' '+tri[i+1]+' '+tri[i+2]);
  lines.push('CELL_TYPES '+t,Array(t).fill(5).join('\n'),'POINT_DATA '+n);
  for(const [name,data] of [['Mach',r.M],['Cp',r.cp],['Pt_Ptinf',r.pt],['rho_rhoinf',r.D],['p_rhoinf_ainf2',r.P]]){
    lines.push('SCALARS '+name+' double 1','LOOKUP_TABLE default',data.join('\n'));
  }
  lines.push('VECTORS velocity_ainf double');
  for(let i=0;i<n;i++)lines.push(r.U[i]+' '+r.V[i]+' 0');
  return lines.join('\n')+'\n';
}
// A common operating-point prefix keeps multi-point files self-describing.
function table(study,kind='summary'){
  const {c,o,cases,geom}=study;
  const head=['Mach_inf','alpha_deg','level','nodes','ref_x','ref_y','status','step','scaled_RMS'];
  const cols={
    summary:['CL','CD_pressure','Cm','peak_Mach','peak_wall_Mach','pockets','candidates','strongest_element','side','shock_x_local','pressure_ratio'],
    shocks:['tag','element','side','class','x_local','edge_dx_local','x_ref','y_ref','Mach_1','Mach_2','p2_p1','delta_Cp','sample_1_x_local','sample_2_x_local','sonic_entry','sonic_exit'],
    loads:['element','CL','CD_pressure','Cm'],
    surfaces:['element','side','x_local','x_ref','y_ref','s_ref','Mach','Cp','rho_rhoinf','p_pinf','pt_ptinf','ut_ainf','jump_edge_end'],
    history:['RMS_over_initial','iterate_CL','iterate_CD_pressure','iterate_Cm','peak_wall_Mach']
  };
  const rows=[head.concat(cols[kind])],name=k=>c.elements[k].name;
  for(const r of cases){
    const ok=r.converged,status=r.error||(ok?'converged':'step limit');
    function push(values,h=r){rows.push([r.mach,o.alpha,o.level,geom.x.length,c.refX,c.refY,status,h.step,h.norm,...values])}
    if(kind==='summary'){
      const a=r.strongest;
      push(ok?[r.cl,r.cdp,r.cm,r.peak,r.maxMach,r.pockets.length,r.events.length,a&&name(a.k),a?.side,a?.u,a?.ratio]:Array(cols[kind].length).fill(null));
    }else if(!r.error){
      if(kind==='shocks')for(const a of r.events)push([a.tag,name(a.k),a.side,a.status,a.u,a.width,a.x,a.y,a.m1,a.m2,a.ratio,a.dcp,a.from,a.to,a.start,a.end]);
      if(kind==='loads'&&ok)for(const a of r.loads)push([name(a.k),a.cl,a.cdp,a.cm]);
      if(kind==='surfaces')for(const s of r.surfaces)for(const a of s.row)push([name(s.k),s.side,a.u,a.x,a.y,a.s,a.M,a.cp,a.rho,a.p*gm,a.pt,a.ut,a.tag]);
      if(kind==='history')for(const h of r.history)push([h.ratio,h.cl,h.cdp,h.cm,h.maxMach],h);
    }
  }
  return rows;
}
return {run,plan,mesh,detect,vtk,table};
})();
if(typeof module!=='undefined')module.exports=Euler;
