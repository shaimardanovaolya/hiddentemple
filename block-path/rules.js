/* Координаты ТЗ: x=1..9 слева направо, y=1..5 снизу вверх.
   Профиль задаёт непрерывную верхнюю грань: / поднимает, \ опускает.
   Решения в JSON используются только подсказкой, никогда проверкой победы. */
(function(root){
'use strict';
const types={
 sq_1x1:{name:'Квадрат',profile:'#',color:0xf3ba4e},
 rect_2x1:{name:'Балка',profile:'##',color:0xe69b40},
 tri_up_1x1:{name:'Подъём',profile:'/',color:0x55bdb2},
 tri_down_1x1:{name:'Спуск',profile:'\\',color:0x699ee7},
 trap_up_2x1:{name:'Подъём с полкой',profile:'/#',color:0x92bd59},
 trap_down_2x1:{name:'Полка со спуском',profile:'#\\',color:0xa38be0},
 trap_up_3x1:{name:'Длинный подъём',profile:'/##',color:0xe78d85},
 trap_down_3x1:{name:'Длинный спуск',profile:'##\\',color:0x8c9cda}
};
const width=b=>types[b.type].profile.length;
function cell(level,blocks,x,y,ignore){
 if(y===0)return {p:'#',ground:true};
 if(level.static_blocks.some(c=>c[0]===x&&c[1]===y))return {p:'#',fixed:true};
 const b=blocks.find(b=>b.id!==ignore&&b.y===y&&x>=b.x&&x<b.x+width(b));
 return b?{p:types[b.type].profile[x-b.x],block:b}:null;
}
function support(level,blocks,b){
 const p=types[b.type].profile, under=Array.from(p,(_,i)=>cell(level,blocks,b.x+i,b.y-1,b.id));
 if(under.some(c=>c&&c.p!=='#'))return {ok:false,reason:'На скос нельзя ставить другой блок'};
 const flat=under.map(c=>!!c);
 const ok=p.length===1?flat[0]:p.length===3?flat[1]||(flat[0]&&flat[1])||(flat[1]&&flat[2]):p==='/#'?flat[1]:p==='#\\'?flat[0]:flat.some(Boolean);
 const reason=p.length===3?'Длинному блоку нужна опора в центре или под двумя соседними клетками':p==='/#'||p==='#\\'?'Трапеции нужна опора под плоской частью':'Блоку нужна опора снизу';
 return {ok,reason:ok?'':reason};
}
function place(level,blocks,b,x,y){
 const item={...b,x,y};
 if(!Number.isInteger(x)||!Number.isInteger(y)||x<1||x+width(b)-1>level.grid.cols||y<1||y>level.grid.rows)return {ok:false,reason:'Помести блок внутрь сетки'};
 if(Array.from({length:width(b)},(_,i)=>cell(level,blocks,x+i,y,b.id)).some(Boolean))return {ok:false,reason:'Эти клетки уже заняты'};
 while(item.y>1&&!Array.from({length:width(b)},(_,i)=>cell(level,blocks,x+i,item.y-1,b.id)).some(Boolean))item.y--;
 const s=support(level,blocks,item);
 return {...s,block:item,fall:y-item.y};
}
function settle(level,blocks){
 const out=[],returned=[];
 for(const b of [...blocks].sort((a,b)=>a.y-b.y)){
  const r=place(level,out,b,b.x,b.y);
  if(r.ok)out.push(r.block);else returned.push(b);
 }
 return {blocks:out,returned};
}
function covered(level,blocks,b){return Array.from({length:width(b)},(_,i)=>cell(level,blocks,b.x+i,b.y+1,b.id)).some(Boolean);}
function surface(level,blocks,x,left){
 const options=[];
 for(let y=1;y<=level.grid.rows;y++){
  const c=cell(level,blocks,x,y);if(!c)continue;
  const a=c.p==='/'?y-1:y, z=c.p==='\\'?y-1:y;
  if(a===left)options.push({x,y,left:a,right:z,p:c.p});
 }
 // Земля поддерживает стройку и допускает альтернативные маршруты на её уровне.
 if(left===0&&!cell(level,blocks,x,1))options.push({x,y:0,left:0,right:0,p:'#'});
 // Скос начинается на той же высоте, что и опора под ним. Выбираем
 // верхнюю доступную грань, иначе опора ошибочно станет «дорогой под скосом».
 const s=options.sort((a,b)=>b.y-a.y)[0];
 if(!s)return {ok:false,reason:cell(level,blocks,x,left+1)?'Впереди стенка. Нужен подъём.':'Впереди обрыв. Добавь опору или спуск.',x};
 if(cell(level,blocks,x,s.y+1))return {ok:false,reason:'Слишком низкий потолок. Опусти дорогу.',x};
 return {ok:true,...s};
}
function route(level,blocks){
 let h=level.start.y-1;const steps=[];
 for(let x=level.start.x;x<=level.goal.x;x++){
  const s=surface(level,blocks,x,h);
  if(!s.ok)return {ok:false,steps,fail:s};
  steps.push(s);h=s.right;
  if(x===level.goal.x){const at=(s.left+s.right)/2;return {ok:at===level.goal.y-1,steps,fail:{x,reason:'Финиш находится на другой высоте.'}};}
 }
 return {ok:false,steps,fail:{x:level.goal.x,reason:'Дорога не дошла до финиша.'}};
}
const api={types,width,cell,support,place,settle,covered,route,surface};
root.PathRules=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
