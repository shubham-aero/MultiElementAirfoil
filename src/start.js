function activate(next){
  const leftEuler=tab==='transonic'&&next!=='transonic';
  if(tab==='transonic'&&next!=='transonic'&&task==='euler'){abort();msg('Euler calculation cancelled.')}
  document.body.classList.toggle('txActive',next==='transonic');
  $('txInfo').hidden=next!=='transonic';
  tab=next;all('[data-tab]').forEach(t=>t.classList.toggle('active',t.dataset.tab===tab));
  for(let id of ['analysis','polars','viscous','transonic','design'])$(id).hidden=id!==tab;
  document.querySelector('main').scrollTop=0;
  if(tab==='analysis'){renderAnalysis();draw();if(r&&!mesh)requestField();else if(leftEuler&&dirty&&!task&&$('live').checked)solve()}
  if(tab==='polars')polarView();
  if(tab==='viscous')viscousView();
  if(tab==='transonic'){
    clearTimeout(debounce);
    if(task==='solve'){abort();$('fieldStatus').hidden=true}
    if(!task)msg('');
    txView();
  }
  if(tab==='design')designView();
}
all('[data-tab]').forEach(t=>t.onclick=()=>activate(t.dataset.tab));
controls();scale();renderAnalysis();draw();solve();requestAnimationFrame(animate);
