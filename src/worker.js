let cacheKey='',cache=null;
onmessage=({data})=>{
  const {id,task,c,o}=data;
  const progress=(n,total,detail)=>postMessage({id,progress:n/total,detail,total});
  try{
    let result;
    if(task==='solve'){
      const k=JSON.stringify([c.elements,c.n]);
      if(!cache||cacheKey!==k){cache=Aero.prepare(c);cacheKey=k}
      result=o.trim?Aero.target(c,o.goal,cache):Aero.solve(c,cache);
    }else if(task==='field')result=Aero.field(o.r,o.bounds,o.res);
    else if(task==='designCheck')result=Designer.checkResolution(c,o.settings,o.b,progress);
    else if(task==='designRun')result=Designer.run(c,o,progress);
    else if(task==='readTargets')result=Designer.read(c,o,progress);
    else if(task==='euler')result=Euler.run(c,o,progress);
    else if(['viscousPolar','sweep','rigStudy','inverse'].includes(task))result=Studies[task](c,o,progress);
    else throw Error('Unknown task.');
    postMessage({id,result});
  }catch(error){postMessage({id,error:error.message})}
};
