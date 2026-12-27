function activate(next){
  tab=next;all('[data-tab]').forEach(t=>t.classList.toggle('active',t.dataset.tab===tab));
  for(let id of ['analysis','polars','viscous','design'])$(id).hidden=id!==tab;
  document.querySelector('main').scrollTop=0;
  if(tab==='analysis'){renderAnalysis();draw();if(r&&!mesh)requestField()}
  if(tab==='polars')polarView();
  if(tab==='viscous')viscousView();
  if(tab==='design')designView();
}
all('[data-tab]').forEach(t=>t.onclick=()=>activate(t.dataset.tab));
controls();scale();renderAnalysis();draw();solve();requestAnimationFrame(animate);
