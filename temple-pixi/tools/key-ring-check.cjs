// Dev tool: Джинджер показывает ключ — кольцо остаётся на ключе до подбора; одно настоящее нажатие по ключу:
// герой бьёт живого охранника 515, после победы сам идёт за ключом, дальше сцена открытия финального сундука.
// Также: охранник уже побеждён — нажатие сразу за ключом; ключ взят до освобождения Джинджер — она не указывает.
// Usage: node tools/key-ring-check.cjs [shots-folder] [WxH]
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');const assert=require('assert/strict');
const OUT=process.argv[2]||path.join(__dirname,'out','key-ring');fs.mkdirSync(OUT,{recursive:true});
const [W,H]=(process.argv[3]||'375x812').split('x').map(Number);
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));b=await chromium.launch({channel:'chrome',headless:true});
async function open(){const p=await b.newPage({viewport:{width:W,height:H},deviceScaleFactor:2});p.errors=[];p.on('pageerror',e=>p.errors.push(e.message));
  await p.goto(`http://127.0.0.1:${port}/?checkpoint=second-heroine`);await p.waitForFunction(()=>window.__ready);await p.waitForTimeout(300);return p;}
const G=(p,fn,a)=>p.evaluate(fn,a);
const shot=(p,t)=>p.screenshot({path:path.join(OUT,`${W}x${H}-${t}.png`)});
// Настоящее нажатие мышью по цели; цель обязана быть на экране.
const click=async(p,id)=>{const q=(await G(p,()=>window.__templeDebug.snapshot())).targets[id].screen;
  assert(q.x>10&&q.x<W-10&&q.y>70&&q.y<H-10,id+' на экране '+JSON.stringify(q));await p.mouse.click(q.x,q.y);};
const ring=p=>G(p,()=>{const g=window.__templeDebug.game,r=g.hint.ring,k=g.targetById('key').cfg;return {on:r.visible&&r.alpha>0.5&&Math.hypot(r.x-k.x,r.y-(k.y-k.hitBox.h*0.45))<2,vis:r.visible,alpha:+r.alpha.toFixed(2),target:g.hint.target?.cfg?.id};});
const settle=async(p)=>{for(let i=0;i<500;i++){if(await p.$('.store-mock.open .store-close')){await p.click('.store-mock.open .store-close');await p.waitForTimeout(250);continue;}
  const s=await G(p,()=>window.__templeDebug.snapshot());
  if(s.roulette&&s.roulette.phase==='choosing'&&s.roulette.chosen===null){const c=s.roulette.cards[0];await p.mouse.click(c.x,c.y);await p.waitForTimeout(200);continue;}
  if(!s.busy&&!s.roulette&&!s.orbs&&!s.paused)return s;await p.waitForTimeout(100);}throw new Error('stuck');};

// A. охранник жив
{const p=await open();
  await click(p,'heroine-2');
  await p.waitForFunction(()=>!!window.__templeDebug.game.pointRing,null,{timeout:20000});
  await p.waitForFunction(()=>!window.__templeDebug.game.pointRing,null,{timeout:8000});
  await settle(p);
  // кольцо держится на ключе, в том числе после паузы бездействия (подсказка не уходит к 515)
  for(const wait of [300,2500,4000]){await p.waitForTimeout(wait);const r=await ring(p);console.log('кольцо через',wait,'мс:',JSON.stringify(r));assert(r.on,'кольцо на ключе');}
  await shot(p,'ring-on-key');
  const before=await G(p,()=>({power:window.__templeDebug.game.state.power,def:window.__templeDebug.game.state.defeated.has('enemy-515')}));assert(!before.def);
  await click(p,'key');const clicksAt=await G(p,()=>window.__templeDebug.game.time);
  await p.waitForFunction(()=>window.__templeDebug.game.state.defeated.has('enemy-515'),null,{timeout:15000});
  const mid=await ring(p);console.log('охранник побеждён, кольцо:',JSON.stringify(mid));await shot(p,'guard-defeated');
  await p.waitForFunction(()=>window.__templeDebug.game.state.taken.has('key'),null,{timeout:15000});
  const took=await G(p,()=>({power:window.__templeDebug.game.state.power,queued:window.__templeDebug.game.fxCount.queuedPickups,ring:window.__templeDebug.game.keyRing}));
  console.log('ключ взят без второго нажатия; сила',before.power,'→',took.power,'(+515 один раз)');assert.equal(took.power,before.power+515);assert.equal(took.queued,1);
  await p.waitForFunction(()=>(window.__templeDebug.game.fxCount.helperImpulses||0)>0,null,{timeout:10000});
  const r2=await G(p,()=>window.__templeDebug.game.hint.ring.visible&&window.__templeDebug.game.hint.ring.alpha>0.05);console.log('после подбора кольцо видно:',r2);assert(!r2);
  await p.waitForFunction(()=>(window.__templeDebug.game.fxCount.helperLockHits||0)>0,null,{timeout:10000});await shot(p,'impulse-lock');
  await settle(p);assert(await G(p,()=>window.__templeDebug.game.state.opened.has('chest-final')),'финальный сундук открыт');
  const def=await G(p,()=>[...window.__templeDebug.game.state.defeated].filter(x=>x==='enemy-515').length);assert.equal(def,1);
  console.log('A: одно нажатие — бой, ключ, сцена сундука');assert.deepEqual(p.errors,[]);await p.close();}
// B. охранник уже побеждён до жеста
{const p=await open();
  for(const id of ['enemy-152','enemy-515']){await G(p,id=>{const g=window.__templeDebug.game;g.goAttack(g.targetById(id).obj);},id);await settle(p);}
  assert(await G(p,()=>window.__templeDebug.game.state.defeated.has('enemy-515')),'515 побеждён');
  await G(p,()=>{const g=window.__templeDebug.game;g.goFree(g.targetById('heroine-2').obj);});
  await p.waitForFunction(()=>!!window.__templeDebug.game.pointRing,null,{timeout:20000});await p.waitForFunction(()=>!window.__templeDebug.game.pointRing,null,{timeout:8000});await settle(p);
  assert((await ring(p)).on);
  await p.waitForTimeout(1500); // камера доезжает до ключа
  await click(p,'key');await p.waitForFunction(()=>window.__templeDebug.game.state.taken.has('key'),null,{timeout:15000});
  console.log('B: охранник уже побеждён — нажатие сразу за ключом');await settle(p);assert.deepEqual(p.errors,[]);await p.close();}
// C. ключ до освобождения Джинджер — она не указывает
{const p=await open();
  for(const id of ['enemy-152','enemy-515','key']){await G(p,id=>{const g=window.__templeDebug.game,t=g.targetById(id);if(t.kind==='enemy')g.goAttack(t.obj);else g.goPickup(t.obj);},id);await settle(p);}
  assert(await G(p,()=>window.__templeDebug.game.state.taken.has('key')),'ключ взят до Джинджер');
  const n0=await G(p,()=>window.__templeDebug.game.fxCount.heroinePoints);
  await G(p,()=>{const g=window.__templeDebug.game;g.goFree(g.targetById('heroine-2').obj);});await settle(p);
  const n1=await G(p,()=>window.__templeDebug.game.fxCount.heroinePoints);console.log('C: ключ взят раньше — жестов к ключу',n1-n0);assert.equal(n1,n0);
  assert.deepEqual(p.errors,[]);await p.close();}
console.log('KEY RING OK',W,H);
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
