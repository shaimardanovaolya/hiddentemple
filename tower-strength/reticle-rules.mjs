export const defaults={start:1,bonus:5,speed:270,tempo:1};
export function normalize(v){
 const out={};for(const[k,lo,hi,step]of [['start',1,20,1],['bonus',1,20,1],['speed',120,450,10],['tempo',.5,2,.25]]){
  const n=v?.[k];out[k]=typeof n==='number'&&Number.isFinite(n)?Math.max(lo,Math.min(hi,lo+Math.round((n-lo)/step)*step)):defaults[k];
 }return out;
}
export const enemyDefinitions=[
 {id:'G1',kind:'goblin',x:250,y:770,power:3},{id:'G2',kind:'goblin',x:295,y:575,power:8},
 {id:'L1',kind:'goblin',x:500,y:965,power:4},{id:'L2',kind:'goblin',x:500,y:770,power:2},
 {id:'R5',kind:'goblin',x:750,y:965,power:5},
 {id:'D20',kind:'demon',x:500,y:380,power:20},{id:'D55',kind:'demon',x:780,y:380,power:55},
 {id:'W125',kind:'witch',x:780,y:575,power:125},{id:'D300',kind:'demon',x:1140,y:770,power:300},
 {id:'BOSS',kind:'boss',x:1900,y:380,power:9999}
];
export const chestDefinitions=[
 {id:'T0',x:285,y:965,bonus:'bonus'},{id:'T1',x:465,y:575,bonus:15},
 {id:'T2',x:650,y:380,bonus:40},{id:'T3',x:770,y:770,bonus:100},
 {id:'T4',x:1240,y:770,bonus:126,guard:'D300'}
];
export class RunState{
 constructor(parameters){this.parameters=normalize(parameters);this.power=this.parameters.start;this.dead=[];this.open=[];this.ended=false;this.history=[this.power];}
 gain(n){this.power+=n;this.history.push(this.power);}
 fight(id){const e=enemyDefinitions.find(e=>e.id===id);if(!e||this.dead.includes(id)||this.ended)return'done';if(this.power<=e.power){if(id==='BOSS')this.ended=true;return id==='BOSS'?'defeat':'repel';}this.dead.push(id);this.gain(e.power);return'win';}
 collect(id){const c=chestDefinitions.find(c=>c.id===id);if(!c||this.ended||this.open.includes(id)||c.guard&&!this.dead.includes(c.guard))return 0;const n=typeof c.bonus==='string'?this.parameters[c.bonus]:c.bonus;this.open.push(id);this.gain(n);return n;}
}
export const floors=[{a:{x:125,y:965},b:{x:875,y:965}},{a:{x:125,y:770},b:{x:1375,y:770}},{a:{x:125,y:575},b:{x:875,y:575}},{a:{x:375,y:380},b:{x:875,y:380}},{a:{x:1480,y:380},b:{x:2310,y:380}}];
export const climbs=[
 {a:{x:153,y:965},b:{x:153,y:770},kind:'ladder'},
 {a:{x:305,y:770},b:{x:355,y:575},kind:'stairs'},
 {a:{x:590,y:965},b:{x:590,y:380},kind:'ladder'},
 {a:{x:805,y:965},b:{x:855,y:770},kind:'stairs'},
 {a:{x:805,y:770},b:{x:855,y:575},kind:'stairs'},
 {a:{x:850,y:575},b:{x:850,y:380},kind:'ladder'},
 {a:{x:1300,y:770},b:{x:1390,y:575},kind:'stairs'},
 {a:{x:1390,y:575},b:{x:1480,y:380},kind:'stairs'}
];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function project(p,line){const{a,b}=line,dx=b.x-a.x,dy=b.y-a.y;const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));return{x:a.x+t*dx,y:a.y+t*dy,t};}
export function makeNetwork(){
 const lines=[...floors.map(l=>({...l,kind:'floor'})),...climbs],nodes=[],edges=[];
 const add=p=>{let id=nodes.findIndex(n=>distance(n,p)<.01);if(id<0){id=nodes.length;nodes.push({x:p.x,y:p.y});}return id;};
 const points=lines.flatMap(l=>[l.a,l.b]);
 // Split long ladders at each crossed floor, keeping the graph connected.
 for(const l of lines)for(const f of floors){if(l.a.y===l.b.y)continue;const t=(f.a.y-l.a.y)/(l.b.y-l.a.y),x=l.a.x+(l.b.x-l.a.x)*t;if(t>=0&&t<=1&&x>=f.a.x&&x<=f.b.x)points.push({x,y:f.a.y});}
 for(const l of lines){const ps=points.filter(p=>distance(p,project(p,l))<.01).map(p=>({...p,t:project(p,l).t})).sort((a,b)=>a.t-b.t);for(let i=1;i<ps.length;i++){const a=add(ps[i-1]),b=add(ps[i]);if(a!==b&&!edges.some(e=>e.a===a&&e.b===b))edges.push({a,b,kind:l.kind});}}
 return{nodes,edges};
}
export const network=makeNetwork();
export function snap(p){let best=null;for(let i=0;i<network.edges.length;i++){const e=network.edges[i],q=project(p,{a:network.nodes[e.a],b:network.nodes[e.b]}),d=distance(p,q);if(!best||d<best.distance)best={x:q.x,y:q.y,t:q.t,edge:i,distance:d,kind:e.kind};}return best;}
export function route(from,to){
 const a=snap(from),b=snap(to),nodes=[...network.nodes,a,b],start=nodes.length-2,end=nodes.length-1,edges=[...network.edges];
 for(const[p,id]of [[a,start],[b,end]]){const e=network.edges[p.edge];edges.push({a:id,b:e.a,kind:e.kind},{a:id,b:e.b,kind:e.kind});}
 if(a.edge===b.edge)edges.push({a:start,b:end,kind:a.kind});
 const costs=nodes.map(()=>Infinity),previous=[],todo=new Set(nodes.map((_,i)=>i));costs[start]=0;
 while(todo.size){const u=[...todo].reduce((a,b)=>costs[a]<costs[b]?a:b);if(!Number.isFinite(costs[u]))break;todo.delete(u);if(u===end)break;
  for(const e of edges){if(e.a!==u&&e.b!==u)continue;const v=e.a===u?e.b:e.a,n=costs[u]+distance(nodes[u],nodes[v]);if(n<costs[v]){costs[v]=n;previous[v]={node:u,kind:e.kind};}}
 }
 if(!Number.isFinite(costs[end]))return[];const result=[];let n=end;while(n!==start){result.unshift({...nodes[n],kind:previous[n].kind});n=previous[n].node;}return result.filter(p=>distance(p,a)>.01);
}
export function mapAnimations(names){
 const pick=(exact,patterns)=>exact.find(n=>names.includes(n))||patterns.map(r=>names.find(n=>r.test(n))).find(Boolean)||null;
 return{idle:pick(['idle','idle_1'],[/idle|stand/i]),run:pick(['move/run','run','walk/idle'],[/run|walk|move/i]),attack:pick(['melee_attack/slashing/attack_x1','attack','attack_spear'],[/attack|shoot|hit/i]),upgrade:pick(['weapon_change','happy'],[/upgrade|happy|win/i]),land:pick(['jump/land','fall/land'],[/land/i]),disappear:pick([],[/disappear/i]),death:pick(['death'],[/death|die/i]),win:pick(['win','happy'],[/win|happy/i]),open:pick(['open'],[/open/i]),damage:pick(['damage','damage_mix'],[/damage|hit/i])};
}
