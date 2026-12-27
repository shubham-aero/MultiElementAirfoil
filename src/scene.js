// The field renderer works in world coordinates. The canvas always uses equal scales.
let camera=null,mesh=null,preparedImage=null,drag=null,hover=null,probe=null,drawLines=true,nodes=false,measure=false,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,visible=true;
const canvas=$('field'),motion=$('motion'),scene=$('scene');
function dims(el){
  const w=el.clientWidth,h=el.clientHeight,d=Math.min(devicePixelRatio||1,2);
  if(!w||!h)return null;
  if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
  const g=el.getContext('2d');g.setTransform(d,0,0,d,0,0);
  return {g,w,h,d};
}
function safeGeo(){try{return F.geometry(c)}catch{return []}}
function world(W,H){
  if(!camera){
    const gs=safeGeo(),pts=gs.flatMap(a=>a.G);
    if(!pts.length)return {left:-.2,top:.3,w:1.4,h:.6};
    const X=pts.map(p=>p[0]),Y=pts.map(p=>p[1]);
    let x=Math.min(...X),y=Math.min(...Y),w=Math.max(...X)-x,h=Math.max(...Y)-y;
    camera={x:x+.5*w,y:y+.5*h+(W<500?.045:0)*w,w:Math.max(w*(W<540?1.36:1.29),h*W/H*1.64)};
  }
  const h=H*camera.w/W;
  return {left:camera.x-camera.w/2,top:camera.y+h/2,w:camera.w,h};
}
function invalidateField(){
  clearTimeout(fieldTimer);ftoken++;mesh=null;preparedImage=null;
  if(fieldWorker){fieldWorker.terminate();fieldWorker=null}
  $('fieldStatus').hidden=true;probe=null;hover=null;
}
function requestField(){
  if(!r||!scene.clientWidth||tab!=='analysis'||(view==='geom'&&!drawLines))return;
  if(mesh&&mesh.bounds.w===camera?.w&&preparedImage){draw();return}
  const bounds=world(scene.clientWidth,scene.clientHeight),id=++ftoken;
  if(fieldWorker)fieldWorker.terminate();
  fieldWorker=new Worker(workerURL);
  fieldWorker.onmessage=e=>{
    if(id!==ftoken)return;
    $('fieldStatus').hidden=true;
    fieldWorker.terminate();fieldWorker=null;
    if(e.data.error){toast(e.data.error);return}
    mesh=e.data.result;preparedImage=null;draw();
  };
  fieldWorker.onerror=()=>{$('fieldStatus').hidden=true;toast('Unable to compute the velocity grid.')};
  fieldWorker.postMessage({id,task:'field',o:{bounds,r,res:scene.classList.contains('full')?385:Math.max(208,Math.min(320,Math.round(scene.clientWidth/3.4)))}});
  fieldTimer=setTimeout(()=>{if(id===ftoken&&!mesh){$('fieldStatus').textContent='Computing field…';$('fieldStatus').hidden=false}},400);
}
const palette=[[0,22,19,57],[.2,24,37,84],[.39,18,49,96],[.48,17,68,126],[.52,16,91,156],[.575,10,130,183],[.635,2,173,191],[.7,38,207,181],[.77,170,229,144],[.83,251,215,110],[.91,252,135,79],[1,226,73,59]];
function rgb(v){
  v=F.clamp(v,0,1);
  let i=1;while(i<palette.length-1&&palette[i][0]<v)i++;
  const a=palette[i-1],b=palette[i],t=(v-a[0])/(b[0]-a[0]);
  return [1,2,3].map(j=>Math.round(a[j]+t*(b[j]-a[j])));
}
const lookup=Array.from({length:1025},(_,i)=>rgb(i/1024));
function ramp(t){return view==='cp'?1-t:t}
function scale(){
  const labels=view==='cp'?['−3','−2','−1','0','1']:['0','0.5','1.0','1.5','2.0'];
  const bg=palette.map(p=>'rgb('+p.slice(1).join(',')+') '+p[0]*100+'%').join(',');
  $('scale').innerHTML=view==='geom'?'Geometry · x/c, y/c':'<span>'+(view==='cp'?'C<sub>p</sub>':'V / V<sub>∞</sub>')+'</span><div><div class="ramp" style="background:linear-gradient(to '+(view==='cp'?'left':'right')+','+bg+')"></div><div class="ticks">'+labels.map(v=>'<span>'+v+'</span>').join('')+'</div></div>';
}
function bitmap(){
  if(preparedImage?.key===view)return preparedImage.el;
  const {nx,ny,q}=mesh,el=document.createElement('canvas');el.width=nx;el.height=ny;
  const ctx=el.getContext('2d'),im=ctx.createImageData(nx,ny);
  for(let i=0;i<q.length;i++){
    const v=view==='cp'?(1-F.pressure(q[i],c.mach))/4:q[i]/2;
    const col=lookup[Math.round(1024*F.clamp(v,0,1))];
    im.data[i*4]=col[0];im.data[i*4+1]=col[1];im.data[i*4+2]=col[2];im.data[i*4+3]=255;
  }
  ctx.putImageData(im,0,0);
  preparedImage={key:view,el};return el;
}
function mapFun(b,W,H){
  const s=W/b.w;return {X:x=>(x-b.left)*s,Y:y=>(b.top-y)*s,s};
}
function point(e){
  const box=canvas.getBoundingClientRect(),b=world(box.width,box.height);
  return [b.left+(e.clientX-box.left)*b.w/box.width,b.top-(e.clientY-box.top)*b.h/box.height];
}
function draw(){
  if(tab!=='analysis')return;
  const d=dims(canvas);if(!d)return;
  const {g,w:W,h:H}=d,b=world(W,H),{X,Y,s}=mapFun(b,W,H),gs=r?r.gs:safeGeo();
  g.fillStyle='#0b2441';g.fillRect(0,0,W,H);
  if(mesh&&view!=='geom'){
    const m=mesh.bounds,dx=m.w*s/(mesh.nx-1),dy=m.h*s/(mesh.ny-1);
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    g.drawImage(bitmap(),X(m.left)-dx*.5,Y(m.top)-dy*.5,m.w*s+dx,m.h*s+dy);
  }else{
    const step=nice(b.w/12);
    g.strokeStyle='#c4dfff21';g.lineWidth=1;g.fillStyle='#b9d2ee96';g.font='12px Arial';g.beginPath();
    for(let x=Math.ceil(b.left/step)*step;x<b.left+b.w;x+=step){g.moveTo(X(x),0);g.lineTo(X(x),H);if(view==='geom')g.fillText(String(raw(x,4)),X(x)+3,H-42)}
    for(let y=Math.ceil((b.top-b.h)/step)*step;y<=b.top;y+=step){g.moveTo(0,Y(y));g.lineTo(W,Y(y));if(view==='geom')g.fillText(String(raw(y,4)),8,Y(y)-5)}
    g.stroke();
  }
  if(mesh&&drawLines){
    g.lineWidth=1;g.strokeStyle=view==='geom'?'#aedafa58':'#e0f7ff73';
    for(const l of mesh.lines){
      g.beginPath();for(let j=0;j<l.length;j++){let x=X(l[j][0]),y=Y(l[j][1]);if(j)g.lineTo(x,y);else g.moveTo(x,y)}
      g.stroke();
    }
  }
  gs.forEach(({G,e},k)=>{
    g.beginPath();for(let j=0;j<G.length;j++){let x=X(G[j][0]),y=Y(G[j][1]);if(j)g.lineTo(x,y);else g.moveTo(x,y)}
    g.closePath();g.save();g.shadowBlur=5;g.shadowOffsetY=2;g.shadowColor='#051c3966';g.fillStyle=k===active?'#e0f5ff':'#f4f9ff';g.fill();g.restore();
    g.lineWidth=k===active?2:1.25;g.strokeStyle=k===active?'#77deff':'#122e54';g.stroke();
    if(nodes||view==='geom'){
      g.fillStyle='#3688fa';for(let j=0;j<G.length;j++){g.beginPath();g.arc(X(G[j][0]),Y(G[j][1]),1.85,0,Math.PI*2);g.fill()}
    }
    if(view==='geom'||active===k||hover===k){
      const p=G[Math.round(.33*c.n)];
      label(g,X(p[0]),Y(p[1])-27,e.name+' · '+fmt(e.angle,1)+'°',W,H,color(k));
    }
  });
  if(plot==='bl'&&r&&c.viscous){
    for(const p of r.surfaces.filter(p=>p.event)){
      const x=X(p.x),y=Y(p.y);
      g.beginPath();g.arc(x,y,4,0,2*Math.PI);g.fillStyle=p.event==='separation'?'#da3d43':'#ffc941';
      g.fill();g.strokeStyle='#153557';g.lineWidth=1.2;g.stroke();
    }
  }
  if(measure&&gs.length>1){
    const pairs=r?r.pairs:F.inspect(gs).pairs;
    const order=gs.map((g,i)=>i).sort((i,j)=>gs[i].e.x-gs[j].e.x);
    for(let d of pairs){
      if(!d.p||Math.abs(order.indexOf(d.i)-order.indexOf(d.j))!==1)continue;
      const x=X(d.p[0]),y=Y(d.p[1]),x2=X(d.q[0]),y2=Y(d.q[1]);
      g.lineWidth=2;g.strokeStyle='#ffe389';g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke();
      for(let u of [[x,y],[x2,y2]]){g.beginPath();g.arc(...u,3.5,0,2*Math.PI);g.fillStyle='#ffe389';g.fill()}
      const ym=Math.min(H-52,Math.max(y,y2)+39);g.lineWidth=1;g.setLineDash([3,3]);g.beginPath();g.moveTo(x2,y2);g.lineTo(x2,ym);g.stroke();g.setLineDash([]);
      label(g,x2,ym,'Gap '+fmt(d.gap*100,2)+'% · O/L '+fmt(d.overlap*100,2)+'%',W,H);
    }
  }
  if(probe){
    g.beginPath();g.arc(X(probe.x),Y(probe.y),4.5,0,2*Math.PI);g.fillStyle='#ffaf4b';g.fill();g.strokeStyle='white';g.lineWidth=2;g.stroke();
  }
  if(!drag&&hover==null)readout();
}
function label(g,x,y,t,W,H,col){
  g.font='500 12px Arial';const w=g.measureText(t).width+18+(col?13:0);x=F.clamp(x,w/2+4,W-w/2-4);y=F.clamp(y,14,H-14);
  g.fillStyle='#061d38e8';g.beginPath();g.roundRect(x-w/2,y-12,w,24,6);g.fill();
  if(col){g.fillStyle=col;g.beginPath();g.arc(x-w/2+11,y,4,0,Math.PI*2);g.fill()}
  g.fillStyle='#fff';g.fillText(t,x-w/2+9+(col?13:0),y+4);
}
function readout(){
  $('readout').textContent=r?r.surfaces.length+' panels   ·   α '+fmt(c.alpha,2)+'°':'Geometry preview';
}
let frame=0,clock=0,animationClear=false;
function animate(now){
  requestAnimationFrame(animate);
  if(!visible||tab!=='analysis'||now-frame<32)return;
  const stopped=!playing||!mesh||!drawLines||view==='geom'||!camera;
  if(stopped&&animationClear)return;
  const d=dims(motion);if(!d)return;
  let {w,h,g}=d;g.clearRect(0,0,w,h);
  const delta=Math.min(60,now-frame);frame=now;
  animationClear=stopped;if(stopped)return;
  clock+=delta;
  const {X,Y}=mapFun(world(w,h),w,h);
  g.lineCap='round';g.lineWidth=1.6;
  const drawseg=(l,j,n)=>{g.moveTo(X(l[j][0]),Y(l[j][1]));for(let i=1;i<=n;i++)g.lineTo(X(l[j+i][0]),Y(l[j+i][1]))};
  for(let z=0;z<3;z++){
    g.strokeStyle=['#ffffff46','#ffffff90','#ffffffed'][z];g.beginPath();
    mesh.lines.forEach((l,i)=>{
      if(!l.tm){let t=0;l.tm=l.map(p=>t+=1/Math.max(.2,p[2]))}
      let next=((i*173.183+clock*.082)%118);
      while(next<l.tm[l.length-11]){
        let lo=0,hi=l.length-11;while(lo<hi){let m=(lo+hi)>>1;if(l.tm[m]<next)lo=m+1;else hi=m}
        drawseg(l,lo+z*3,3);next+=118;
      }
    });g.stroke();
  }
}
new IntersectionObserver(t=>visible=t[0].isIntersecting).observe(scene);
function changeView(){
  invalidateField();draw();clearTimeout(updateTimer);updateTimer=setTimeout(requestField,115);
}
function zoom(f,pt){
  if(!camera)return;
  const q=F.clamp(camera.w*f,.008,30)/camera.w;
  if(pt){camera.x=pt[0]+(camera.x-pt[0])*q;camera.y=pt[1]+(camera.y-pt[1])*q}
  camera.w*=q;changeView();
}
$('zin').onclick=()=>zoom(.75);$('zout').onclick=()=>zoom(1/.75);
$('fit').onclick=()=>{camera=null;changeView()};
$('expand').onclick=()=>{scene.classList.toggle('full');camera=null;changeView()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&scene.classList.contains('full'))$('expand').click()});
function updatePlay(){
  $('animate').innerHTML=icon(playing?'pause':'play');$('animate').title=(playing?'Pause':'Play')+' flow tracers';
  $('animate').disabled=view==='geom'||!drawLines;
}
$('animate').onclick=()=>{playing=!playing;updatePlay()};updatePlay();
for(let id of ['lines','nodes','measure'])$(id).onclick=()=>{
  const state=$(id).classList.toggle('active');$(id).setAttribute('aria-pressed',state);
  if(id==='lines'){drawLines=state;if(!mesh&&state)requestField();updatePlay()}
  if(id==='nodes')nodes=state;
  if(id==='measure'){measure=state;if(c.elements.length===1&&state)toast('Add another element to measure a slot.')}
  draw();
};
all('[data-view]').forEach(btn=>btn.onclick=()=>{view=btn.dataset.view;all('[data-view]').forEach(t=>t.classList.toggle('active',t===btn));scale();updatePlay();draw();if(!mesh)requestField()});
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.14:1/1.14,point(e))},{passive:false});
function picked(pt){return (r?.gs||safeGeo()).findIndex(g=>F.inside(pt,g.G))}
canvas.onpointerdown=e=>{
  if(e.button!==0||!camera)return;
  const p=point(e),k=e.shiftKey?-1:picked(p);canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,cam:{...camera},k,e:k>=0?{...c.elements[k]}:null,moved:false};
  canvas.style.cursor='grabbing';
};
canvas.onpointermove=e=>{
  if(!camera)return;
  const p=point(e);
  if(drag){
    const dx=(e.clientX-drag.x)*drag.cam.w/canvas.clientWidth,dy=(drag.y-e.clientY)*drag.cam.w/canvas.clientWidth;
    if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<3)return;
    if(!drag.moved){
      if(drag.k>=0){abort();r=null;dirty=true;renderAnalysis()}
      invalidateField();drag.moved=true;
    }
    if(drag.e){
      const q=c.elements[drag.k];q.x=raw(F.clamp(drag.e.x+dx,-5,5));q.y=raw(F.clamp(drag.e.y+dy,-5,5));
      $('readout').textContent='LE   '+fmt(q.x,4)+' , '+fmt(q.y,4);
    }else{camera.x=drag.cam.x-dx;camera.y=drag.cam.y-dy}
    draw();return;
  }
  const k=picked(p);if(k!==hover){hover=k;draw()}
  canvas.style.cursor=k>=0?'move':'grab';
  if(k>=0){$('readout').textContent=c.elements[k].name+' · drag to move';return}
  let t='x/c '+fmt(p[0])+'   y/c '+fmt(p[1]);
  if(r&&view!=='geom'){
    const v=Math.hypot(...F.flowAt(r,...p,true));t+='   ·   '+(view==='cp'?'Cp '+fmt(F.pressure(v,c.mach)):'V/V∞ '+fmt(v));
  }
  $('readout').textContent=t;
};
canvas.onpointerleave=()=>{if(!drag){hover=null;readout();draw()}};
canvas.onpointerup=canvas.onpointercancel=()=>{
  if(!drag)return;
  const {k,moved}=drag;drag=null;canvas.style.cursor='grab';
  if(k>=0){active=k;elements();if(moved)changed(true);else draw()}
  else if(moved)requestField();
};
new ResizeObserver(()=>{if(tab!=='analysis'||!canvas.clientWidth)return;camera=null;changeView()}).observe(scene);
