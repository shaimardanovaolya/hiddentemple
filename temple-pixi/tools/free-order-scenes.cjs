// Dev tool: сценки при свободном порядке прохождения (в браузере, действия через игру, как нажатия на цели).
// A) Ключ до второй героини: 152 → 515 → ключ (знак летит от героя, сундук открывается) → карточка → героиня
//    (не указывает на взятый ключ) → охрана → босс → End Card.
// B) Золотой сундук до первой героини: 50 → 42 → 176 → золотой меч → первая героиня; меч остаётся оранжевым,
//    зачарование (скорость) добавляется.
// Usage: node tools/free-order-scenes.cjs [shots-folder]
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');const assert=require('assert/strict');
const OUT=process.argv[2]||path.join(__dirname,'out');fs.mkdirSync(OUT,{recursive:true});
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));b=await chromium.launch({channel:'chrome',headless:true});
async function scenario(name,cp,steps){
  const p=await b.newPage({viewport:{width:812,height:375}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(`http://127.0.0.1:${port}/?checkpoint=${cp}`);await p.waitForFunction(()=>window.__ready);
  const snap=()=>p.evaluate(()=>window.__templeDebug.snapshot());
  const settle=async(tag)=>{for(let i=0;i<600;i++){
      if(await p.$('.store-mock.open .store-close')){await p.click('.store-mock.open .store-close');await p.waitForTimeout(300);continue;}
      const s=await snap();
      if(s.roulette&&s.roulette.phase==='choosing'&&s.roulette.chosen===null){const c=s.roulette.cards[0];await p.mouse.click(c.x,c.y);await p.waitForTimeout(200);continue;}
      if(!s.busy&&!s.roulette&&!s.orbs&&!s.paused)return s;
      if(s.redirect&&s.redirect.stage==='end-card')return s;
      await p.waitForTimeout(100);}
    await p.screenshot({path:path.join(OUT,`${name}-stuck.png`)});throw new Error(name+' stuck at '+tag+' '+JSON.stringify(await snap()).slice(0,400));};
  const act=async(id)=>{const r=await p.evaluate((id)=>{const g=window.__templeDebug.game;const t=g.targetById(id);if(!t)return 'no target';
      const before=g.state.power;if(t.kind==='enemy')g.goAttack(t.obj);else if(t.kind==='chest')g.goChest(t.obj);else if(t.kind==='pickup')g.goPickup(t.obj);else g.goFree(t.obj);return g.busy?'go':'refused';},id);
    assert.equal(r,'go',`${name}: к ${id} не идёт (${r})`);const s=await settle(id);console.log(name,id,'→ power',s.power);return s;};
  await steps({act,snap,p,shot:t=>p.screenshot({path:path.join(OUT,`${name}-${t}.png`)}),objective:()=>p.evaluate(()=>window.__templeDebug.game.objective()?.cfg.id)});
  assert.deepEqual(errors,[]);await p.close();}
await scenario('A-key-first','second-heroine',async({act,snap,shot,objective,p})=>{
  console.log('A подсказка в начале:',await objective());
  await act('enemy-152');await act('enemy-515');
  let s=await act('key');assert(s.opened.includes('chest-final'),'ключ открыл сундук без героини');assert(['final-set','final-thunder'].includes(s.equipped.set),'легендарный комплект');await shot('after-key');
  const pts0=await p.evaluate(()=>window.__templeDebug.game.fxCount.heroinePoints);
  s=await act('heroine-2');const pts1=await p.evaluate(()=>window.__templeDebug.game.fxCount.heroinePoints);assert.equal(pts1,pts0,'героиня не указывает на взятый ключ');
  console.log('A подсказка после героини:',await objective());
  await act('guard-256');s=await snap();assert(s.defeated.includes('guard-268'),'общий удар');
  await p.evaluate(()=>{const g=window.__templeDebug.game;g.goAttack(g.targetById('boss-1666').obj);});
  // Бой с боссом: каждое нажатие — следующий удар; после последнего — ответный удар босса, затем нажатие запускает решающий замах и End Card.
  for(let i=0;i<400&&!(await p.evaluate(()=>!!window.__templeDebug.game.packshot));i++){if(await p.$('.store-mock.open .store-close'))await p.click('.store-mock.open .store-close');if(await p.evaluate(()=>!window.__templeDebug.game.busy))await p.evaluate(()=>{const g=window.__templeDebug.game;g.goAttack(g.targetById('boss-1666').obj);});await p.waitForTimeout(100);}
  assert(await p.evaluate(()=>!!window.__templeDebug.game.packshot),'End Card');await shot('end-card');console.log('A COMPLETE');});
await scenario('B-gold-first','first-heroine',async({act,snap,shot,objective})=>{
  for(const id of ['enemy-50','enemy-42','goblin-176','chest-gold'])await act(id);
  let s=await snap();assert.equal(s.equipped.weapon,'sword-speed');
  s=await act('cage-1');assert.equal(s.equipped.weapon,'sword-speed','оранжевый меч не заменён голубым');assert(s.enchanted,'зачарование получено');
  console.log('B оружие',s.equipped.weapon,'скорость',s.moveSpeed,'подсказка:',await objective());await shot('after-cage');console.log('B COMPLETE');});
console.log('FREE ORDER SCENES OK');
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
