// Dev tool: свободный порядок прохождения без искусственных ограничений.
// 1) Правила данных: проходы закрывает только живой враг; у врагов нет «Доступен после»; враг, который не закрывает
//    ни одного прохода, стоит в тупике (иначе мимо него можно пройти) — исключения: охрана с общим ударом и босс.
// 2) Случайные прохождения: на каждом шаге герой делает любое доступное действие (враг — только если сильнее,
//    сундук/героиня/предмет — если дошёл и выполнены условия), выбор в сундуках тоже случайный.
//    Считается, сколько прохождений доходят до босса и где остаются «тупики» (это уже вопрос баланса).
// Usage: node tools/route-free-order.cjs [runs=3000] [level.json — по умолчанию data/level.json]
const L=process.argv[3]?JSON.parse(require('fs').readFileSync(process.argv[3],'utf8')):require('../data/level.json');const assert=require('assert/strict');
const runs=Number(process.argv[2]||3000);const N=L.nav.nodes;
const enemyIds=new Set(L.enemies.map(e=>e.id));
const problems=[];
for(const e of L.nav.edges){const b=e[2]&&e[2].blockedBy;if(b&&!enemyIds.has(b))problems.push(`проход ${e[0]}–${e[1]} закрыт не врагом: ${b}`);}
for(const e of L.enemies)if((e.requires||[]).length)problems.push(`у врага ${e.id} «Доступен после»: ${e.requires.join(', ')}`);
const deg={};for(const e of L.nav.edges){deg[e[0]]=(deg[e[0]]||0)+1;deg[e[1]]=(deg[e[1]]||0)+1;}
const blockers=new Set(L.nav.edges.filter(e=>e[2]&&e[2].blockedBy).map(e=>e[2].blockedBy));
for(const e of L.enemies)if(!blockers.has(e.id)&&!e.group&&!e.boss&&(deg[e.node]||0)>1)problems.push(`враг ${e.id} стоит на развилке ${e.node}, но не закрывает проход — мимо него можно пройти`);
for(const p of problems)console.log('ПРАВИЛО',p);
let rnd=12345;const rand=n=>{rnd=(rnd*1103515245+12345)&0x7fffffff;return rnd%n;};
const startNode=L.hero.node||'start';
function run(){
  const done=new Set();const items=new Set();let power=L.hero.power??2;const log=[];
  const reach=()=>{const adj={};for(const e of L.nav.edges){const b=e[2]&&e[2].blockedBy;if(b&&!done.has(b))continue;(adj[e[0]]=adj[e[0]]||[]).push(e[1]);(adj[e[1]]=adj[e[1]]||[]).push(e[0]);}
    const s=new Set([startNode]);const q=[startNode];while(q.length){const x=q.shift();for(const y of adj[x]||[])if(!s.has(y)){s.add(y);q.push(y);}}return s;};
  for(let step=0;step<300;step++){
    const R=reach();const ok=c=>c.node&&R.has(c.node)&&(c.requires||[]).every(r=>done.has(r));const acts=[];
    for(const e of L.enemies){if(done.has(e.id)||!ok(e))continue;
      if(e.boss){if(!R.has(e.node))continue;return {finale:true,power,log};}
      if(e.requiresItem&&!items.has(e.requiresItem))continue;
      const group=e.group?L.enemies.filter(g=>g.group===e.group&&!done.has(g.id)):[e];
      if(group.every(g=>power>g.power))acts.push(()=>{for(const g of group){done.add(g.id);power+=g.power;}log.push(group.map(g=>g.id).join('+'));});}
    for(const c of L.chests){if(done.has(c.id)||!ok(c))continue;acts.push(()=>{done.add(c.id);const set=L.rewardSets[c.rewardSet];if(set){const v=set.variants[0];const it=v.items[rand(v.items.length)];items.add(it);for(const b of set.bonusItems||[])items.add(b);const item=L.items[it]||{};power+=item.powerAdd!==undefined?item.powerAdd:(set.powerAdd||0);}log.push(c.id);});}
    for(const h of L.heroines){if(done.has(h.id)||!ok(h))continue;acts.push(()=>{done.add(h.id);if(h.gift&&h.gift.item)items.add(h.gift.item);power+=(h.gift&&h.gift.powerAdd)||0;log.push(h.id);});}
    for(const p of L.pickups||[]){if(done.has(p.id)||!ok(p))continue;acts.push(()=>{done.add(p.id);items.add(p.item);power+=(L.items[p.item]&&L.items[p.item].powerAdd)||0;log.push(p.id);});}
    if(!acts.length)return {finale:false,power,log,done};
    acts[rand(acts.length)]();
  }
  return {finale:false,power,log};
}
let fin=0;const stuck=new Map();const orders=new Set();
for(let i=0;i<runs;i++){const r=run();if(r.finale){fin++;orders.add(r.log.filter(x=>L.hintOrder.includes(x)).join('>'));}else{const k=`сила ${r.power}; выполнено: ${r.log.join(' ')}`;stuck.set(k,(stuck.get(k)||0)+1);}}
console.log(`прохождений: ${runs}; до босса: ${fin}; разных порядков сюжетных целей: ${orders.size}`);
for(const [k,n] of [...stuck].sort((a,b)=>b[1]-a[1]).slice(0,5))console.log(`ТУПИК ×${n}: ${k}`);
assert.equal(problems.length,0,'правила данных');
console.log('FREE ORDER RULES OK');
