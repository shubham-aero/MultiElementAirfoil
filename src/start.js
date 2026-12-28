function activate(next){
  const resume=(tab==='transonic'||tab==='design')&&next==='analysis';
  if(tab==='design'&&next!=='design'&&dsJob(task)){abort();msg('Design calculation cancelled.')}
  document.body.classList.toggle('dsActive',next==='design'&&design!=='rig');
  if(tab==='transonic'&&next!=='transonic'&&task==='euler'){abort();msg('Euler calculation cancelled.')}
  document.body.classList.toggle('txActive',next==='transonic');
  $('txInfo').hidden=next!=='transonic';
  tab=next;all('[data-tab]').forEach(t=>t.classList.toggle('active',t.dataset.tab===tab));
  for(let id of ['analysis','polars','viscous','transonic','design'])$(id).hidden=id!==tab;
  document.querySelector('main').scrollTop=0;
  if(tab==='analysis'){renderAnalysis();draw();if(r&&!mesh)requestField();else if(resume&&dirty&&!task&&$('live').checked)solve()}
  if(tab==='polars')polarView();
  if(tab==='viscous')viscousView();
  if(tab==='transonic'){
    clearTimeout(debounce);
    if(task==='solve'){abort();$('fieldStatus').hidden=true}
    if(!task)msg('');
    txView();
  }
  if(tab==='design'){
    clearTimeout(debounce);
    if(!task)msg('');
    designView();
  }
}
all('[data-tab]').forEach(t=>t.onclick=()=>activate(t.dataset.tab));
controls();scale();renderAnalysis();draw();solve();requestAnimationFrame(animate);
