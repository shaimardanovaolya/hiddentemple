(function(root) {
  'use strict';
  const levels = [
    {title:'Идеальный баланс', initial_blocks:[9,4,2], cut_mode:'free', max_cuts:2, ceiling_line:null, target_line:null, show_numbers:true, win_condition:{type:'exact_set',values:[5,5,5]}, goal:'Соберите три блока высотой 5', rule:'Не больше двух разрезов'},
    {title:'Лесенка за 3 среза', initial_blocks:[10,10,1], cut_mode:'free', max_cuts:3, ceiling_line:null, target_line:null, show_numbers:true, win_condition:{type:'exact_set',values:[1,2,3,4,5,6]}, goal:'Соберите блоки 1, 2, 3, 4, 5 и 6', rule:'Ровно три разреза · порядок любой'},
    {title:'Две опоры моста', initial_blocks:[3,4,5,6,7,9], cut_mode:'disabled', max_cuts:null, ceiling_line:null, target_line:17, show_numbers:true, win_condition:{type:'exact_set',values:[17,17]}, goal:'Соберите две опоры высотой 17', rule:'Только слияние · используйте все блоки'},
    {title:'Хрупкий потолок', initial_blocks:[9,5,2], cut_mode:'half_only', max_cuts:null, ceiling_line:10, target_line:null, show_numbers:true, win_condition:{type:'exact_set',values:[8,8]}, goal:'Соберите два блока высотой 8', rule:'Резать только пополам · не выше 10'},
    {title:'Стройка вслепую', initial_blocks:[10,7], cut_mode:'neighbor_align', max_cuts:null, ceiling_line:null, target_line:10, show_numbers:false, win_condition:{type:'contains',values:[1]}, goal:'Получите хотя бы один блок высотой 1', rule:'Срез — по верхушке меньшего соседа'}
  ].map((l,i)=>({...l,level_id:i+1}));
  function won(l,values,cuts=0) {
    if(l.level_id===2 && cuts!==3) return false;
    const target=l.win_condition.values;
    return l.win_condition.type==='contains' ? target.every(v=>values.includes(v)) : [...values].sort((a,b)=>a-b).join(',')===[...target].sort((a,b)=>a-b).join(',');
  }
  function cutError(l,n,at,cuts,neighborValues=[]) {
    if(l.cut_mode==='disabled') return 'На этом уровне нож заблокирован';
    if(l.max_cuts!==null && cuts>=l.max_cuts) return 'Разрезы закончились. Отмените ход или начните заново';
    if(!Number.isInteger(at)||at<=0||at>=n) return 'Проведите ножом между сегментами блока';
    if(l.cut_mode==='half_only' && (n%2 || at!==n/2)) return 'Можно резать только ровно пополам. Нечётный блок не делится';
    if(l.cut_mode==='neighbor_align' && !neighborValues.includes(at)) return 'Приставьте меньший блок вплотную и режьте по его верхушке';
    return null;
  }
  // Exact partition search: can the current pieces reach the target using merges only?
  function canFinishByMerging(l,values) {
    if(l.win_condition.type==='contains') return true;
    const bins=[...l.win_condition.values].sort((a,b)=>b-a);
    const pieces=[...values].sort((a,b)=>b-a);
    if(pieces.length<bins.length) return false;
    function place(i) {
      if(i===pieces.length) return bins.every(n=>n===0);
      const tried=new Set();
      for(let j=0;j<bins.length;j++) {
        if(bins[j]<pieces[i]||tried.has(bins[j])) continue;
        tried.add(bins[j]); bins[j]-=pieces[i];
        if(place(i+1)) return true;
        bins[j]+=pieces[i];
      }
      return false;
    }
    return place(0);
  }
  const api={levels,won,cutError,canFinishByMerging};
  if(typeof module!=='undefined') module.exports=api; else root.BlockRules=api;
})(typeof window==='undefined'?globalThis:window);
