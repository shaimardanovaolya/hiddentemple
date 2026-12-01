/* Компактный маршрут вокруг босса. В широком зале три отдельных боя 1+1+1.
   Нет пустых промежуточных комнат; основной путь не возвращается к началу. */
(function(root){
 'use strict';
 const rooms=[
  ['S',1160,434,'start',0],['W',960,434,'sword',3],['R',620,434,'gauntlet',3],
  ['L6',350,316,'enemy',6],['E6',160,434,'enemy',6],['E10',160,316,'enemy',10],
  ['E20',160,198,'enemy',20],['E38',160,80,'enemy',38],['E80',560,80,'enemy',80],
  ['A',860,80,'altar',100],['E21',1160,80,'guard',1000],
  ['C1',1160,198,'chest',1200],['C2',1160,316,'chest',1200],['C3',960,316,'chest',1200],
  ['B',620,245,'boss',5999]
 ].map(([id,x,y,type,value])=>({id,x,y,type,value}));
 const links=[['S','W'],['W','R'],['R','E6'],['R','L6'],['L6','E10'],['E6','E10'],['E10','E20'],['E20','E38'],['E38','E80'],['E80','A'],['A','E21'],['E21','C1'],['C1','C2'],['C2','C3'],['B','R'],['B','L6'],['B','E20'],['B','E80'],['B','C1'],['B','C3']];
 const edgeKey=(a,b)=>[a,b].sort().join(':');const isEnemy=r=>['enemy','guard','boss','gauntlet'].includes(r.type);
 class Maze{
  constructor(){this.power=1;this.current='S';this.open=new Set(['S']);this.edges=new Set();this.cleared=new Set(['S']);this.claimed=new Set();this.sword=false;this.armor=false;this.shirt=false;this.ability=null;this.ended=false;this.bossDefeated=false;this.rescued=false;this.betrayed=false;this.history=['S'];this.repels=0;this.waveDefeated=0;}
  room(id){return rooms.find(r=>r.id===id);}
  neighbors(id){return links.flatMap(([a,b])=>a===id?[b]:b===id?[a]:[]).sort();}
  arrive(id){this.current=id;if(this.history.at(-1)!==id)this.history.push(id);}
  path(to,from=this.current){const queue=[[from]],seen=new Set([from]);while(queue.length){const p=queue.shift(),id=p.at(-1);if(id===to)return p;for(const n of this.neighbors(id))if(!seen.has(n)&&this.edges.has(edgeKey(id,n))&&this.cleared.has(n)){seen.add(n);queue.push([...p,n]);}}return null;}
  plan(id){if(this.ended||!this.room(id))return null;if(this.cleared.has(id)){const path=this.path(id);return path?{id,path,entrance:null}:null;}const options=this.neighbors(id).filter(n=>this.cleared.has(n)).map(n=>({id,path:this.path(n),entrance:n})).filter(p=>p.path);options.sort((a,b)=>a.path.length-b.path.length||edgeKey(a.entrance,id).localeCompare(edgeKey(b.entrance,id)));return options[0]||null;}
  dig(from,to){if(!this.cleared.has(from)||!this.neighbors(from).includes(to))return false;const k=edgeKey(from,to);if(this.edges.has(k))return false;this.edges.add(k);this.open.add(to);return true;}
  retreatPath(){const reverse=[this.current];for(let i=this.history.length-2;i>=0&&reverse.length<3;i--){const n=this.history[i];if(this.neighbors(reverse.at(-1)).includes(n)&&this.cleared.has(n))reverse.push(n);else break;}return reverse;}
  resolve(id,ability){const r=this.room(id);if(!r||this.ended||!this.open.has(id))return null;if(this.cleared.has(id)){this.arrive(id);return{win:true,reward:0};}
   const enemyValue=r.type==='gauntlet'?1:r.value;
   if(isEnemy(r)&&this.power<=enemyValue){this.repels++;return{win:false,reward:0,enemy:enemyValue,retreat:this.retreatPath()};}
   if(r.type==='altar'&&!['fire','lightning'].includes(ability))return{choose:true};
   if(r.type==='gauntlet'){
    if(this.waveDefeated>=3)return null;this.waveDefeated++;this.power++;this.shirt=true;
    const done=this.waveDefeated===3;if(done){this.claimed.add(id);this.cleared.add(id);this.arrive(id);}
    return{win:true,reward:1,done,foe:this.waveDefeated-1};
   }
   if(this.claimed.has(id))return null;this.claimed.add(id);this.cleared.add(id);this.arrive(id);const reward=r.value+(r.type==='altar'?2000:0);this.power+=reward;this.sword ||= r.type==='sword';this.armor ||= r.type==='altar';this.shirt ||= isEnemy(r);if(r.type==='altar')this.ability=ability;if(r.type==='boss')this.bossDefeated=true;return{win:true,reward};
  }
  betray(){if(!this.bossDefeated||this.betrayed)return false;this.rescued=true;this.betrayed=true;this.power=2;this.ended=true;return true;}
 }
 function normalize(data){const specs={speed:[1,8,.25,5],dig:[.15,1.5,.05,.3],tempo:[.75,1.5,.05,1]},out={};for(const[k,[min,max,step,d]]of Object.entries(specs)){const n=typeof data?.[k]==='number'&&Number.isFinite(data[k])?data[k]:d;out[k]=+Math.min(max,Math.max(min,min+Math.round((n-min)/step)*step)).toFixed(2);}return out;}
 const api={Maze,rooms,links,edgeKey,isEnemy,normalize};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MazeRules=api;
})(typeof window!=='undefined'?window:globalThis);
