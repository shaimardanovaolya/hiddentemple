// Dev tool: бой с боссом (обновления 8 и 10) — серия ударов с растущими эффектами, ответный удар босса, решающий замах и End Card;
// массовый удар по охране с серпами. Кадры в out-folder. Usage: node tools/boss-fight-shots.cjs [out-folder] [WxH]
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');const assert=require('assert/strict');
const OUT=process.argv[2]||path.join(__dirname,'out','boss');fs.mkdirSync(OUT,{recursive:true});
const [W,H]=(process.argv[3]||'390x844').split('x').map(Number);
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));b=await chromium.launch({channel:'chrome',headless:true});
const p=await b.newPage({viewport:{width:W,height:H}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
const shot=t=>p.screenshot({path:path.join(OUT,`${W}x${H}-${t}.png`)});
const snap=()=>p.evaluate(()=>window.__templeDebug.snapshot());
const g=(fn,arg)=>p.evaluate(fn,arg);
const closeStore=async()=>{try{await p.waitForSelector('.store-mock.open .store-close',{timeout:4000});await p.click('.store-mock.open .store-close');}catch(e){}};
// охрана: кадр массового удара
await p.goto(`http://127.0.0.1:${port}/?checkpoint=guards`);await p.waitForFunction(()=>window.__ready);await p.waitForTimeout(800);
await g(()=>{const G=window.__templeDebug.game;G.goAttack(G.enemies.find(e=>e.cfg.id==='guard-256'));});
await p.waitForFunction(()=>(window.__templeDebug.game.fxCount.sweeps||0)>0,null,{timeout:15000});await p.waitForTimeout(140);await shot('guards-sweep-a');await p.waitForTimeout(140);await shot('guards-sweep-b');
await p.waitForFunction(()=>!window.__templeDebug.game.busy,null,{timeout:15000});
// босс: удары
const hits=await g(()=>window.__templeDebug.game.data.bossFight.hits.length);
for(let i=0;i<hits;i++){
  await g(()=>{const G=window.__templeDebug.game;G.goAttack(G.enemies.find(e=>e.cfg.id==='boss-1666'));});
  if(i===0)await closeStore();
  const before=await g(()=>window.__templeDebug.game.fxCount.bossImpacts||0);
  await p.waitForFunction(b0=>(window.__templeDebug.game.fxCount.bossImpacts||0)>b0,before,{timeout:20000});
  await p.waitForTimeout(90);await shot(`hit${i+1}-a`);await p.waitForTimeout(200);await shot(`hit${i+1}-b`);
  await p.waitForFunction(n=>window.__templeDebug.game.state.bossHits>n&&!window.__templeDebug.game.busy,i,{timeout:20000});
  const hp=await g(()=>window.__templeDebug.game.state.bossHp);console.log('удар',i+1,'здоровье босса',hp.toFixed(2));
}
await p.waitForTimeout(600);await shot('before-final');
await g(()=>{const G=window.__templeDebug.game;G.goAttack(G.enemies.find(e=>e.cfg.id==='boss-1666'));});
await p.waitForFunction(()=>window.__templeDebug.game.packshot?.root.alpha>.98,null,{timeout:15000});await p.waitForTimeout(1200);await shot('final-screen');
const s=await snap();assert(!s.defeated.includes('boss-1666'));assert(s.packshot&&s.packshot.visible);
// кнопка End Card ведёт в магазин
await p.mouse.click(s.packshot.button.x,s.packshot.button.y);await p.waitForTimeout(300);
const visits=await g(()=>window.__templeDebug.game.state.storeVisits);console.log('после нажатия кнопки переходов в магазин',visits);
assert.deepEqual(errors,[]);console.log('BOSS FIGHT OK',W,H);
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
