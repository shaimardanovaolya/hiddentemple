/* Плейбл с развилками и необязательными противниками. Непосильная встреча отбрасывает, не убивает.
   Сундуки одноразовые. Победа над любым врагом требует только силу героя выше его силы. */
(function(root){'use strict';
// Two opening successes lead into a connected map with optional enemies and two viable upgrade strategies.
const rooms={A0:[250,965],A1:[250,770],A2:[250,575],B0:[500,965],B1:[500,770],B2:[500,575],BT:[500,380],C0:[750,965],C1:[750,770],C2:[750,575],CT:[750,380],D1:[1000,770],D2:[1000,575],F:[1850,380]};
const edges=[['A0','A1','ladder'],['A1','A2','stairs'],['A1','B1','passage'],['B1','C1','passage'],['A0','B0','passage'],['A2','B2','door'],['B0','B1','ladder'],['B1','B2','ladder'],['B2','BT','ladder'],['B0','C0','open'],['C0','C1','stairs'],['C1','C2','stairs'],['C2','CT','ladder'],['C1','D1','passage'],['D1','D2','stairs'],['C2','D2','passage'],['D2','F','stairs']];
const foes={E1:{room:'A1',value:1,type:'spider'},E2:{room:'A2',value:2,type:'spider',count:2,offsetX:45},L1:{room:'B0',value:4,type:'goblin',offsetX:45},L2:{room:'B1',value:2,type:'goblin',offsetX:45,variant:'archer'},E10:{room:'B2',value:10,type:'demon',size:120,offsetX:40},R5:{room:'C0',value:5,type:'goblin',offsetX:45},R25:{room:'C1',value:25,type:'mummy',offsetX:35,count:2,size:93},R45:{room:'C2',value:45,type:'goblin',offsetX:35,count:2,variant:'archer'},E99:{room:'CT',value:99,type:'demon',size:155,offsetX:30},R125:{room:'D1',value:125,type:'demon',offsetX:35,count:2,size:103,variant:'ice'},E300:{room:'D2',value:300,type:'demon',size:210,offsetX:61,faceLeft:true},BOSS:{room:'F',value:666,type:'boss',size:660,offsetX:-85}};
const chests={T0:{room:'A0',bonus:'barrel',guard:[]},T1:{room:'A2',bonus:6,guard:['E2']},T2:{room:'BT',bonus:'chest',guard:['E10']},T3:{room:'C2',bonus:90,guard:['R45']}};
const defaults={start:1,barrel:1,chest:72,tempo:1,hints:true};
function normalize(v){v=v&&typeof v==='object'?v:{};const out={};for(const[k,lo,hi,step]of[['start',1,20,1],['barrel',0,10,1],['chest',20,150,1],['tempo',.5,2,.25]]){const n=v[k];out[k]=typeof n==='number'&&Number.isFinite(n)?Math.min(hi,Math.max(lo,Math.round((n-lo)/step)*step+lo)):defaults[k];}out.hints=typeof v.hints==='boolean'?v.hints:true;return out;}
class State{
 constructor(params){this.params=normalize(params);this.room='A0';this.power=this.params.start;this.open=[];this.dead=[];this.repel=0;this.god=false;this.armor=false;this.rescued=false;this.betrayed=false;this.ended=false;this.history=[this.power];}
 enemy(room){return Object.keys(foes).find(k=>foes[k].room===room&&!this.dead.includes(k));}
 add(n){this.power+=n;this.history.push(this.power);}
 gate(to){const edge=edges.find(e=>e.includes(this.room)&&e.slice(0,2).includes(to));if(!edge)return 'Нет прямого пути';if(this.enemy(this.room))return 'Сначала победи стража комнаты';return '';}
 // Backtracking out of occupied rooms is allowed after nonlethal retreat.
 fight(id){const f=foes[id];if(!f||this.dead.includes(id))return 'done';if(this.power<=f.value){this.repel++;return 'repel';}this.dead.push(id);this.add(f.value);return 'win';}
 chestGate(id){const c=chests[id];if(!c)return 'Нет такого сундука';return c.guard.some(e=>!this.dead.includes(e))?'Сначала победи стража':this.open.includes(id)?'Уже открыт':'';}
 collect(id){if(this.chestGate(id))return false;this.open.push(id);this.add(typeof chests[id].bonus==='string'?this.params[chests[id].bonus]:chests[id].bonus);if(id==='T2')this.god=true;return true;}
 claimArmor(){if(this.armor||!this.dead.includes('E99'))return false;this.armor=true;this.add(126);return true;}
 betray(){this.rescued=true;this.betrayed=true;this.power=2;this.history.push(2);}
}
root.TowerRules={rooms,edges,foes,chests,defaults,normalize,State};
if(typeof module!=='undefined')module.exports=root.TowerRules;
})(typeof window!=='undefined'?window:globalThis);
