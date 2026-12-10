/* Плейбл с развилками и необязательными противниками. Непосильная встреча отбрасывает, не убивает.
   Сундуки одноразовые. Победа над любым врагом требует только силу героя выше его силы. */
(function(root){'use strict';
// The third chest unlocks the right wing, preserving all three capture-tutorial targets.
const rooms={A0:[250,965],A1:[250,770],A2:[250,575],B0:[500,965],B1:[500,770],B2:[500,575],BT:[500,380],C0:[750,965],C1:[750,770],C2:[750,575],CT:[750,380],D1:[1000,770],D2:[1390,575],F:[1850,380]};
const edges=[['A0','A1','ladder'],['A1','A2','stairs'],['A1','B1','passage'],['B1','C1','passage'],['A0','B0','passage'],['A2','B2','passage'],['B0','B1','ladder'],['B1','B2','ladder'],['B2','BT','ladder'],['B0','C0','open'],['C0','C1','stairs'],['C1','C2','stairs'],['C2','CT','ladder'],['BT','CT','passage'],['D1','D2','stairs'],['C1','D1','passage'],['D2','F','stairs']];
const foes={E1:{room:'A1',value:1,type:'goblin',individualValue:1,variant:'archer'},E2:{room:'A2',value:2,type:'goblin',individualValue:1,count:2,offsetX:45},L1:{room:'B0',value:4,type:'goblin',offsetX:45},L2:{room:'B1',value:2,type:'goblin',offsetX:45,variant:'archer'},E10:{room:'B2',value:10,type:'goblin',variant:'brute',size:120,offsetX:40},R5:{room:'C0',value:5,type:'goblin',offsetX:45},R25:{room:'CT',value:25,type:'goblin',offsetX:35,count:2,variant:'archer'},R45:{room:'C2',value:45,type:'goblin',armor:'steel',offsetX:35,count:2,size:93},R125:{room:'C1',value:125,type:'goblin',armor:'gold',offsetX:35,count:2,size:103},E300:{room:'D1',value:300,type:'goblin',variant:'king',size:180,offsetX:140,faceLeft:true},BOSS:{room:'F',value:666,type:'boss',size:660,offsetX:-85}};
const chests={T0:{room:'A0',bonus:'barrel',guard:[]},T1:{room:'A2',bonus:20,guard:['E2']},T2:{room:'BT',bonus:'chest',guard:['E10']}};
const chainFoes=['R25','R45','R125'],armor={room:'D1',bonus:126,offsetX:240};
const defaults={start:1,barrel:1,chest:72,tempo:1,hints:true};
function normalize(v){v=v&&typeof v==='object'?v:{};const out={};for(const[k,lo,hi,step]of[['start',1,20,1],['barrel',0,10,1],['chest',20,150,1],['tempo',.5,2,.25]]){const n=v[k];out[k]=typeof n==='number'&&Number.isFinite(n)?Math.min(hi,Math.max(lo,Math.round((n-lo)/step)*step+lo)):defaults[k];}out.hints=typeof v.hints==='boolean'?v.hints:true;return out;}
class State{
 constructor(params){this.params=normalize(params);this.room='A0';this.power=this.params.start;this.open=[];this.dead=[];this.repel=0;this.god=false;this.captureTrioDone=false;this.armor=false;this.rescued=false;this.betrayed=false;this.ended=false;this.history=[this.power];}
 enemy(room){return Object.keys(foes).find(k=>foes[k].room===room&&!this.dead.includes(k));}
 add(n){this.power+=n;this.history.push(this.power);}
 roomGate(room){return !this.open.includes('T2')&&['CT','C2','C1','D1','D2','F'].includes(room)?'Открой третий сундук — получи огненный меч':'';}
 gate(to){const locked=this.roomGate(to);if(locked)return locked;const edge=edges.find(e=>e.includes(this.room)&&e.slice(0,2).includes(to));if(!edge)return 'Нет прямого пути';if(this.enemy(this.room))return 'Сначала победи стража комнаты';return '';}
 // Backtracking out of occupied rooms is allowed after nonlethal retreat.
 fight(id){const f=foes[id];if(!f||this.dead.includes(id))return 'done';if(this.roomGate(f.room))return 'locked';if(this.power<=f.value){this.repel++;return 'repel';}this.dead.push(id);this.add(f.value);return 'win';}
 chestGate(id){const c=chests[id];if(!c)return 'Нет такого сундука';return c.guard.some(e=>!this.dead.includes(e))?'Сначала победи стража':this.open.includes(id)?'Уже открыт':'';}
 collect(id){if(this.chestGate(id))return false;this.open.push(id);this.add(typeof chests[id].bonus==='string'?this.params[chests[id].bonus]:chests[id].bonus);if(id==='T2')this.god=true;return true;}
 captureTargets(ids){return this.god&&this.open.includes('T2')&&!this.captureTrioDone&&chainFoes.every(id=>!this.dead.includes(id))&&ids.some(id=>foes[id]&&!this.dead.includes(id))?[...chainFoes]:[...ids];}
 chainPreview(ids){
  if(!this.god||!this.open.includes('T2'))return{ok:false,reason:'Сначала получи огненный меч',gain:0,power:this.power};
  if(!Array.isArray(ids)||!ids.length||ids.length>6||new Set(ids).size!==ids.length)return{ok:false,reason:'Выбери разных врагов',gain:0,power:this.power};
  let power=this.power,gain=0;
  for(const id of ids){
   if(!foes[id]||id==='BOSS'||this.dead.includes(id))return{ok:false,reason:'Эта цель недоступна',gain:0,power:this.power};
   if(power<=foes[id].value)return{ok:false,reason:'Не хватает силы для '+foes[id].value,gain:0,power:this.power};
   power+=foes[id].value;gain+=foes[id].value;
  }
  return{ok:true,gain,power};
 }
 fightChain(ids){const result=this.chainPreview(ids);if(!result.ok||ids.length<2)return false;for(const id of ids){this.dead.push(id);this.add(foes[id].value);}if(chainFoes.every(id=>ids.includes(id)))this.captureTrioDone=true;this.room=foes[ids.at(-1)].room;return result;}
 claimArmor(){if(this.armor||this.room!==armor.room||!this.dead.includes('E300')||this.enemy(armor.room))return false;this.armor=true;this.add(armor.bonus);return true;}
 betray(){this.rescued=true;this.betrayed=true;this.power=1;this.history.push(1);}
}
root.TowerRules={rooms,edges,foes,chests,chainFoes,armor,defaults,normalize,State};
if(typeof module!=='undefined')module.exports=root.TowerRules;
})(typeof window!=='undefined'?window:globalThis);
