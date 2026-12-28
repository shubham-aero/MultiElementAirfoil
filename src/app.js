'use strict';
const $=s=>document.getElementById(s),all=s=>Array.from(document.querySelectorAll(s)),F=Aero,S=Studies;
const esc=x=>String(x??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]));
const copy=x=>JSON.parse(JSON.stringify(x));
const fmt=(x,n=3)=>Number.isFinite(x)?(Math.abs(x)<.5*10**(-n)?0:x).toFixed(n).replace('-','−'):'–';
const raw=(x,n=5)=>+x.toFixed(n);
const colors=['#008f91','#2864ec','#e36b23','#a450c5','#c44769','#668c20'];
const color=(k,config=c)=>colors[config.elements.length===1?1:config.elements[0]?.name==='Main'?(k+1)%6:k%6];
const paths={
  shock:'M2 7h8l4-4v6h8M2 12h8l4-2v4h8M2 17h8l4 4v-5h8',
  flow:'M2 7C9 9 10 2 22 5M2 12C10 15 12 6 22 10M2 17C11 20 14 12 22 15',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  sliders:'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M8 4v4h4V4zM14 10v4h4v-4zM6 16v4h4v-4z',
  chart:'M3 3v17h18M6 15l5-6 4 3 6-8',
  design:'M5 19Q5 5 19 5M2 16h6v6H2zM16 2h6v6h-6zM3 5h13M5 5v11M3 3h4v4H3z',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3M12 17v.1',
  folder:'M2 6a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',upload:'M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4',
  down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',plus:'M4 12h16M12 4v16',minus:'M4 12h16',x:'M5 5l14 14M5 19 19 5',
  settings:'M9 3l.5-1h5L15 5l2 1 3-.5 2 4-2 2v2l2 2-2 4-3-.5-2 1-1 2H10l-1-2-2-1-3 .5-2-4 2-2v-2l-2-2 2-4 3 .5 2-1zM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  play:'M6 4l13 8L6 20z',pause:'M7 5h2v14H7zM15 5h2v14h-2z',reset:'M3 5v6h6M3 11a9 9 0 1 1 1 6',
  ruler:'M2 16 16 2l6 6-14 14zM6 12l3 3M10 8l2 2M14 4l3 3',
  nodes:'M5 17l5-9M13 8l6 9M6 19h12M2 17h4v4H2zM10 4h4v4h-4zM18 17h4v4h-4z',
  fit:'M8 3H3v5M16 3h5v5M3 16v5h5M16 21h5v-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  expand:'M8 3H3v5M16 3h5v5M3 16v5h5M16 21h5v-5M3 3l6 6M15 15l6 6M21 3l-6 6M3 21l6-6',
  pin:'M15 3l6 6-4 1-4 5-1 5-8-8 5-1 5-4zM3 21l5-5',
  save:'M3 3h14l4 4v14H3zM7 3v6h9V3M7 21v-8h10v8',copy:'M8 8h13v13H8zM3 16V3h13',
  table:'M3 4h18v16H3zM3 9h18M3 14h18M9 9v11M15 9v11',
  photo:'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M17 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  check:'M4 12l5 5L20 6',warn:'M12 3 2 21h20zM12 10v4M12 17v.2'
};
function icon(name,s=18){return '<svg aria-hidden="true" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" stroke="currentColor" fill="'+(['play','pause'].includes(name)?'currentColor':'none')+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'}
function icons(){all('[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i,['down','right'].includes(i.dataset.i)?15:18))}
icons();
let c=F.preset(),preset='three',r=null,pin=null,polar=null,reference=null,study=null,active=-1,trim=false,goal=1.5,tab='analysis',plot='cp',view='speed',design='inverse',blVar='cf',dirty=true,task='',timing=0,selected=-1,importNotes=[];
const source=['core','algorithms','worker'].map(id=>$(id).textContent).join('\n');
const workerURL=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
let worker=null,fieldWorker=null,req=0,ftoken=0,debounce,toastTimer,fieldTimer,updateTimer;
function toast(msg){clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3700)}
function modal(title,html){$('dialogTitle').textContent=title;$('dialogBody').innerHTML=html;$('dialog').showModal()}
$('close').onclick=()=>$('dialog').close();
function msg(text,kind='info',cancel=false){
  const e=$('notice');e.hidden=!text;e.className='row '+kind;
  e.innerHTML=text?'<span>'+esc(text)+'</span>'+(cancel?'<button id="cancel">Cancel</button>':''):'';
  if(cancel)$('cancel').onclick=()=>{if(dsJob(task)){abort();msg('Design calculation cancelled.');return}if(task==='euler'){abort();msg('Euler calculation cancelled.');return}abort();msg(dirty?'Inputs have changed. Run the analysis to refresh results.':'')};
}
function abort(){
  clearTimeout(debounce);req++;if(worker&&task){worker.terminate();worker=null}
  if(dsJob(task))dsBusy(false);
  if(task==='euler')txBusy(false);
  task='';$('run').disabled=false;
}
function compute(type,o,done,config=c){
  abort();task=type;const id=++req,start=performance.now(),title=({designCheck:'Checking resolution',designRun:'Searching designs',readTargets:'Reading pressures',euler:'Solving Euler flow',solve:'Solving flow',sweep:'Computing polar',viscousPolar:'Computing viscous polars',rigStudy:'Evaluating rigging',inverse:'Matching pressure',compare:'Solving comparison'})[type];
  const fail=e=>{abort();$('fieldStatus').hidden=true;msg(e,'bad');if(type==='solve'){dirty=true;r=null;renderAnalysis();draw()}};
  $('run').disabled=true;
  if(dsJob(type))dsBusy(true);
  if(type==='euler')txBusy(true);
  if(type!=='solve')msg(title+'…','info',true);
  try{
    if(!worker)worker=new Worker(workerURL);
    worker.onerror=e=>fail(e.message||'Local worker failed. Open the downloaded HTML directly in a current browser.');
    worker.onmessage=ev=>{
      const d=ev.data;if(d.id!==id||req!==id)return;
      if(d.progress!=null){if(dsJob(type)){dsProgress(d);return}if(type==='euler'){txProgress(d);return}msg(title+' · '+Math.round(d.progress*100)+'%','info',true);return}
      if(d.error)return fail(d.error);
      if(dsJob(type))dsBusy(false);
      if(type==='euler')txBusy(false);
      task='';$('run').disabled=false;msg('');done(d.result,performance.now()-start);
    };
    worker.postMessage({task:type==='compare'?'solve':type,c:config,id,o});
  }catch(e){fail(e.message)}
}
function solve(){
  if(dirty)invalidateField();
  if(trim&&(!Number.isFinite(goal)||Math.abs(goal)>6))return msg('Set a target lift between −6 and 6.','bad');
  clearTimeout(debounce);
  $('fieldStatus').hidden=false;$('fieldStatus').textContent='Solving flow…';
  compute('solve',{trim,goal},(d,ms)=>{
    timing=ms;c.alpha=d.alpha;r=d;dirty=false;$('fieldStatus').hidden=true;
    if(trim)conditions();
    renderAnalysis();
    if(tab==='analysis'){draw();requestField()}else if(tab==='design'&&design==='inverse')dsAutofill();
  });
}
function changed(geom=false,fit=false){
  abort();dirty=true;invalidateField();r=null;polar=null;study=null;dsReset(!fit);selected=-1;
  if(geom){preset='custom';$('config').value=preset}
  if(fit)camera=null;
  resetViscous();txReset(fit&&!geom);
  if(tab==='design'&&design!=='rig'){msg('');designView();return}
  if(tab==='transonic'){msg('');txView();return}
  if(tab==='viscous')viscousView(false);
  else if(tab!=='analysis')activate('analysis');
  renderAnalysis();draw();
  if($('live').checked){msg('');debounce=setTimeout(solve,180)}
  else msg('Inputs have changed. Run the analysis to refresh results.');
}
function apply(z,keepPolar=false,keepViscous=false){
  txReset(true);if(!keepViscous)resetViscous();
  abort();invalidateField();c=copy(z);trim=false;active=-1;preset='custom';dirty=true;r=null;camera=null;
  if(!keepPolar){polar=null;polarIdx=-1}study=null;dsReset();
  controls();activate('analysis');if(task!=='solve')solve();
}
function opt(values,sel){return values.map(t=>'<option value="'+esc(t[0])+'" '+(String(t[0])===String(sel)?'selected':'')+'>'+esc(t[1])+'</option>').join('')}
function select(id,label,values,sel){return '<label>'+label+'<select id="'+id+'">'+opt(values,sel)+'</select></label>'}
function num(id,label,v,min,max,step='any'){
  return '<label>'+label+'<input type="number" id="'+id+'" value="'+v+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>';
}
function numVal(id){
  const el=$(id),x=el.valueAsNumber;
  if(!el.checkValidity()||!Number.isFinite(x))throw Error('Check '+el.closest('label').textContent.trim()+' ('+el.min+' to '+el.max+').');return x;
}
function guard(fn){try{fn()}catch(e){if($('dialog').open){let p=$('modalError');if(!p){p=document.createElement('p');p.id='modalError';p.className='bad';$('dialogBody').append(p)}p.textContent=e.message}else msg(e.message,'bad')}}
const elementOptions=()=>c.elements.map((e,k)=>[k,e.name]);
function slider(id,title,v,lo,hi,step,unit='',min=lo,max=hi){
  return '<div class="control"><div class="row"><label for="'+id+'">'+title+'</label><div class="withunit '+(!unit?'blank':'')+'"><input type="number" min="'+min+'" max="'+max+'" step="any" id="'+id+'" value="'+raw(v,5)+'"><span>'+unit+'</span></div></div><input aria-label="'+esc(title.replace(/<[^>]*>/g,''))+'" id="'+id+'Bar" type="range" value="'+v+'" min="'+lo+'" max="'+hi+'" step="'+step+'"></div>';
}
function linkRange(id,callback){
  const v=$(id),b=$(id+'Bar'),fill=()=>b.style.setProperty('--val',(b.valueAsNumber-(+b.min))/(b.max-b.min)*100+'%');
  let last=v.value;fill();b.oninput=()=>{v.value=b.value;last=v.value;fill();callback(+b.value)};
  v.onchange=()=>{if(v.value===''||!v.checkValidity()){v.value=last;toast('Use a value between '+v.min+' and '+v.max+'.');return}
    b.value=v.value;last=v.value;fill();callback(+v.value)};
}
function conditions(){
  $('conditions').innerHTML=(trim?slider('goal','Lift coefficient',goal,-1,4,.01,'',-6,6)+'<div class="muted smallprint">Solved α = '+fmt(c.alpha,3)+'°</div>':slider('alpha','Angle of attack, α',c.alpha,-10,24,.25,'°',-30,30))+
    slider('re','Reynolds number',c.re/1e6,.05,10,.05,'M',.01,100)+slider('mach','Mach number',c.mach,0,.6,.01);
  all('[data-trim]').forEach(e=>{e.classList.toggle('active',String(trim)===e.dataset.trim);e.onclick=()=>{trim=e.dataset.trim==='true';if(trim&&r)goal=raw(r.cl,3);conditions();changed()}});
  linkRange(trim?'goal':'alpha',v=>{if(trim)goal=v;else c.alpha=v;changed()});
  linkRange('re',v=>{c.re=v*1e6;changed()});linkRange('mach',v=>{c.mach=v;changed()});
}
function summary(){
  $('summary').textContent=c.n+' panels per element · '+(c.viscous?(c.coupled?'Interacting BL':'One-way BL'):'Inviscid');
}
function advanced(){
  $('advanced').innerHTML=num('panels','Panels per element',c.n,40,Math.min(260,Math.floor(960/c.elements.length)),2)+
    '<label class="switch"><input type="checkbox" id="visc" '+(c.viscous?'checked':'')+'><span></span>Estimate boundary layers</label>'+
    (c.viscous?'<div id="viscSettings">'+
      select('feedback','Viscous interaction',[['one','One-way'],['iter','Iterative displacement']],c.coupled?'iter':'one')+
      select('trModel','Transition model',[['michel','Michel'],['en','Simplified e^N']],c.transition||'michel')+
      (c.transition==='en'?num('singleCrit','Ncrit',c.ncrit??9,1,18):'')+
      (c.coupled?num('singleIter','Iteration limit',c.maxIter??32,2,100,1):'')+'</div>':'')+
    '<div class="formgrid">'+
    num('refX','Moment x/c',c.refX,-5,5)+num('refY','Moment y/c',c.refY,-5,5)+'</div><p class="smallprint muted">Positive moment is nose-up. All positions use one reference chord.</p>';
  for(let id of ['panels','refX','refY'])$(id).onchange=()=>guard(()=>{const key=id==='panels'?'n':id;try{c[key]=numVal(id)}catch(err){$(id).value=c[key];throw err}summary();changed()});
  $('visc').onchange=()=>{c.viscous=$('visc').checked;advanced();changed()};
  if(c.viscous){
    $('feedback').onchange=()=>{c.coupled=$('feedback').value==='iter';advanced();changed()};
    $('trModel').onchange=()=>{c.transition=$('trModel').value;advanced();changed()};
    for(const [id,key] of [['singleCrit','ncrit'],['singleIter','maxIter']])if($(id))
      $(id).onchange=()=>guard(()=>{try{c[key]=numVal(id)}catch(err){advanced();throw err}changed()});
  }
  summary();
}
function glyph(e,k){
  let path='';try{path=F.local(e,50).map(([x,y],i)=>(i?'L':'M')+(x*37+1).toFixed(2)+','+(10-y*57).toFixed(2)).join('')+'Z'}catch{}
  return '<svg width="38" height="20" viewBox="0 0 40 20" style="overflow:visible"><path d="'+path+'" fill="'+color(k)+'" stroke="'+color(k)+'" stroke-width="1" transform="rotate('+F.clamp(e.angle,-20,20)+' 20 10)"/></svg>';
}
function elements(){
  $('config').value=preset;
  $('add').hidden=c.elements.length>=6;
  $('elements').innerHTML=c.elements.map((e,k)=>'<div class="element '+(k===active?'open':'')+'"><button class="eltitle" data-k="'+k+'" aria-expanded="'+(active===k)+'">'+glyph(e,k)+'<b>'+esc(e.name)+'</b><span class="meta">'+(e.custom?'Imported':'NACA '+esc(e.code))+'</span>'+icon(k===active?'down':'right',14)+'</button>'+(k===active?'<div class="elbody" id="editor"></div>':'')+'</div>').join('');
  all('.eltitle').forEach(b=>b.onclick=()=>{active=active===+b.dataset.k?-1:+b.dataset.k;elements();draw()});
  if(active<0)return;
  const k=active,e=c.elements[k];
  $('editor').innerHTML='<div class="formgrid"><label>Name<input type="text" id="ename" maxlength="22" value="'+esc(e.name)+'"></label><label>NACA 4-digit<input type="text" maxlength="4" id="ecode" placeholder="DAT" value="'+(e.custom?'':esc(e.code))+'"></label>'+
    num('echord','Chord / c',raw(e.chord),.01,4)+num('eangle','Deflection °',raw(e.angle),-85,85)+num('ex','LE x / c',raw(e.x),-5,5)+num('ey','LE y / c',raw(e.y),-5,5)+'</div><label for="eangleBar">Rotate about leading edge</label><input aria-label="Element deflection" id="eangleBar" type="range" min="-85" max="85" step="0.25" value="'+e.angle+'">'+
    (c.elements.length>1?'<button class="outline wide" id="rig">'+icon('ruler',16)+'Set gap &amp; overlap</button>':'')+
    '<details style="margin-top:10px"><summary class="label" style="cursor:pointer">Trips and shape modes</summary><div class="formgrid">'+num('etripU','Top trip x/c',e.tripU,0,1)+num('etripL','Bottom x/c',e.tripL,0,1)+'</div><p class="muted smallprint">1 = natural transition. Coordinates use the local chord.</p><button class="text" id="modes">Shape modes ('+e.shape.length+')</button></details>'+
    '<div class="row"><button class="text" id="replace">Load DAT</button><button class="text red" id="remove" '+(c.elements.length===1?'disabled':'')+'>Remove</button></div>';
  for(let prop of ['chord','x','y','tripU','tripL'])$('e'+prop).onchange=()=>guard(()=>{try{e[prop]=numVal('e'+prop)}catch(err){$('e'+prop).value=e[prop];throw err}changed(true)});
  linkRange('eangle',v=>{e.angle=v;changed(true);document.querySelector('.element.open .eltitle svg').outerHTML=glyph(e,k)});
  $('ename').onchange=()=>{e.name=$('ename').value.trim()||'Element '+(k+1);changed(true);elements()};
  $('ecode').onchange=()=>guard(()=>{
    const z=copy(c);Object.assign(z.elements[k],{code:$('ecode').value.trim(),custom:null,shape:[]});
    try{F.check(z)}catch(err){$('ecode').value=e.custom?'':e.code;throw err}c=z;changed(true);elements();
  });
  $('remove').onclick=()=>{c.elements.splice(k,1);active=-1;controls();changed(true,true)};
  if($('rig'))$('rig').onclick=()=>rigDialog(k);
  $('modes').onclick=()=>shapeDialog(k);$('replace').onclick=()=>importDialog(k);
}
function controls(){elements();conditions();advanced()}
function rigDialog(k){
  const j=F.adjacent(c,k);
  modal('Slot geometry','<p>Move '+esc(c.elements[k].name)+' relative to another element. A positive overlap puts the downstream leading edge ahead of the upstream trailing edge.</p>'+
    select('partner','Reference element',elementOptions().filter(t=>t[0]!==k),j)+'<div id="gapForm"></div><p class="smallprint">Gap is the shortest distance between the panelled contours. The downstream element is placed underneath the upstream trailing edge.</p><button class="primary wide" id="place">Apply position</button>');
  function fill(){
    let a=+($('partner').value),p=F.inspect(F.geometry(c)).pairs.find(d=>d.i===Math.min(a,k)&&d.j===Math.max(a,k));
    $('gapForm').innerHTML='<div class="formgrid">'+num('gap','Gap (% c)',raw(p.gap*100,4),.02,100)+num('overlap','Overlap (% c)',raw(p.overlap*100,4),-100,100)+'</div>';
  }
  fill();$('partner').onchange=fill;
  $('place').onclick=()=>guard(()=>{
    const z=copy(c);F.rig(z,k,+$('partner').value,numVal('overlap')/100,numVal('gap')/100);
    const err=F.inspect(F.geometry(z)).errors;if(err.length)throw Error(err[0]);
    c=z;$('dialog').close();elements();changed(true,true);
  });
}
function shapeDialog(k){
  const e=c.elements[k];
  modal('Shape modes · '+e.name,'<p>Apply a smooth Hicks-Henne bump to one surface, or move both surfaces together to change camber. Amplitude is positive upwards.</p>'+
    '<div class="formgrid">'+select('mside','Surface',[['U','Upper'],['L','Lower'],['B','Both']],'U')+num('mpos','Peak x/c',.4,.02,.98)+num('mamp','Amplitude (% local c)',.3,-5,5)+'</div><div class="row"><button class="outline" id="clearMode">Clear '+e.shape.length+' modes</button><button class="primary" id="addMode">Add mode</button></div>');
  $('clearMode').onclick=()=>{e.shape=[];$('dialog').close();changed(true);elements()};
  $('addMode').onclick=()=>guard(()=>{const z=copy(c);z.elements[k].shape.push({side:$('mside').value,x:numVal('mpos'),a:numVal('mamp')/100});
    const err=F.inspect(F.geometry(z)).errors;if(err.length)throw Error(err[0]);c=z;$('dialog').close();elements();changed(true)});
}
$('settingsToggle').onclick=()=>{$('advanced').hidden=!$('advanced').hidden;$('settingsToggle').setAttribute('aria-expanded',!$('advanced').hidden)};
$('config').onchange=()=>{
  const type=$('config').value;c.elements=F.preset(type).elements;c.n=Math.min(c.n,2*Math.floor(480/c.elements.length));active=-1;importNotes=[];preset=type;controls();changed(false,true);
};
$('add').onclick=()=>{
  const x=Math.max(...c.elements.map(e=>e.x+e.chord*Math.cos(e.angle*Math.PI/180)));
  c.elements.push(F.element('Foil '+(c.elements.length+1),'0010',.2,x+.016,Math.min(...c.elements.map(e=>e.y-e.chord*Math.sin(e.angle*Math.PI/180)))-.018,12));
  c.n=Math.min(c.n,2*Math.floor(480/c.elements.length));active=c.elements.length-1;controls();changed(true,true);
};
$('reset').onclick=()=>{c=F.preset();pin=null;polar=null;reference=null;trim=false;active=-1;importNotes=[];preset='three';$('live').checked=true;controls();changed(false,true)};
$('run').onclick=()=>{if(tab!=='analysis')activate('analysis');$('aside').classList.remove('show');solve()};
$('live').onchange=()=>{if($('live').checked&&dirty)solve()};
$('mobile').onclick=()=>$('aside').classList.toggle('show');
document.querySelector('main').addEventListener('pointerdown',()=>$('aside').classList.remove('show'));
