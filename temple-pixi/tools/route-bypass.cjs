// Dev tool: живую охрану нельзя обойти, а к врагу 42 герой подходит сверху по настилу.
// Для каждой цели маршрута (hintOrder): все предыдущие выполнены, цель ещё жива/закрыта →
// путь от узла цели ни к одной из следующих целей не существует (кроме самой цели). После выполнения цели путь к следующей есть.
// Usage: node tools/route-bypass.cjs
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const assert=require('assert/strict');
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));b=await chromium.launch({channel:'chrome',headless:true});
const p=await b.newPage({viewport:{width:390,height:844}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto(`http://127.0.0.1:${port}/`);await p.waitForFunction(()=>window.__ready);
const res=await p.evaluate(()=>{const g=window.__templeDebug.game;const order=g.data.hintOrder;const out=[];const st=g.state;
 const nodeOf=id=>{const t=g.targetById(id);return t&&t.cfg.node;};
 const mark=(id,on)=>{for(const k of ['defeated','opened','freed','taken'])st[k].delete(id);if(on){const t=g.targetById(id);const k=t.kind==='enemy'?'defeated':t.kind==='chest'?'opened':t.kind==='pickup'?'taken':'freed';st[k].add(id);}};
 for(let i=0;i<order.length;i++){order.forEach((id,j)=>mark(id,j<i));const id=order[i];const n=nodeOf(id);if(!n)continue;const from=g.nav.nodes[n];
  const leaks=[];for(let j=i+1;j<order.length;j++){const m=nodeOf(order[j]);if(!m||m===n)continue;const t=g.targetById(order[j]);
   // цель с собственным условием (requires) недоступна до его выполнения, даже если дорога есть
   const req=(t.cfg.requires||[]).some(r=>!g.isDone(r));if(req)continue;
   if(g.nav.path(from,{node:m}))leaks.push(order[j]);}
  mark(id,true);const nextNode=order.slice(i+1).map(nodeOf).find(x=>x&&x!==n);const after=nextNode?!!g.nav.path(from,{node:nextNode}):true;
  out.push({id,leaks,openAfter:after});}
 order.forEach(id=>mark(id,false));
 // подход к врагу 42: из узла гоблина 176 после золотого сундука
 mark('goblin-72',true);mark('goblin-176',true);mark('chest-gold',true);
 const path42=g.nav.path(g.nav.nodes['goblin-176-front'],{node:'enemy-42-front'});
 const below=g.nav.path(g.nav.nodes['goblin-176-front'],{node:'enemy-69-front'});
 mark('enemy-42',true);const down=g.nav.path(g.nav.nodes['enemy-42-front'],{node:'enemy-69-front'});
 return {out,path42,below,down};});
let fail=0;for(const r of res.out){const ok=!r.leaks.length&&r.openAfter;if(!ok)fail++;console.log(ok?'ok  ':'FAIL',r.id.padEnd(12),r.leaks.length?'обход к: '+r.leaks.join(','):'обхода нет',r.openAfter?'':'— после неё путь не открылся');}
console.log('путь к 42:',JSON.stringify(res.path42.map(q=>[Math.round(q.x),Math.round(q.y)])));
assert(res.path42.every(q=>q.y<=1262),'к врагу 42 только по верхнему настилу');assert.equal(res.below,null,'до победы над 42 вниз не пройти');
console.log('спуск после 42:',JSON.stringify(res.down.map(q=>[Math.round(q.x),Math.round(q.y)])));
assert.equal(fail,0);assert.deepEqual(errors,[]);console.log('BYPASS OK');
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
