// Dev tool: точечные правки 6 декабря (обновление 9), в браузере с настоящими нажатиями и включённым звуком.
// 1) вдох Джинджер (heroine-2) — один раз при прибытии героя, ранний и повторный клик звука не дают;
// 2) топот героя (steps.mp3, событие step анимации бега) — только во время бега: стоп при остановке, атаке, паузе, перезапуске;
// 3) оранжевый меч из золотого сундука — 20 ошмётков на первом враге;
// 4) после самого сильного удара по боссу — замах булавой (attack) вместе с рыком;
// 5) шторка магазина у финального сундука — «Hero Wars», после ✕ сундук открывается.
// Usage: node tools/update9-check.cjs [shots-folder] [WxH]
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');const assert=require('assert/strict');
const OUT=process.argv[2]||path.join(__dirname,'out','update9');fs.mkdirSync(OUT,{recursive:true});
const [W,H]=(process.argv[3]||'390x844').split('x').map(Number);
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));
b=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
async function open(cp){
  const p=await b.newPage({viewport:{width:W,height:H}});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.errors=errors;
  await p.goto(`http://127.0.0.1:${port}/${cp?'?checkpoint='+cp:''}`);await p.waitForFunction(()=>window.__ready);
  // Журнал звуков, которые действительно запускаются (с учётом настроек и паузы).
  await p.evaluate(()=>{const g=window.__templeDebug.game,sb=g.sound;window.__sounds=[];const orig=sb.play.bind(sb);
    sb.play=(n,gap)=>{if(sb.enabled&&sb.unlocked&&!sb.paused)window.__sounds.push([n,+g.time.toFixed(2)]);return orig(n,gap);};
    const os=sb.playSlice.bind(sb);sb.playSlice=(n)=>{const ok=os(n);if(ok)window.__sounds.push([n,+g.time.toFixed(2)]);return ok;};});
  // Пустое место — первое нажатие включает звук (как у игрока).
  await p.mouse.click(8,H-8);await p.waitForTimeout(300);
  await p.waitForFunction(()=>!!window.__templeDebug.game.sound.buffers.heroSteps,null,{timeout:10000});
  return p;}
const G=(p,fn,a)=>p.evaluate(fn,a);
const sounds=(p,name)=>G(p,n=>window.__sounds.filter(s=>s[0]===n).length,name);
// Нажатие по цели: на экране — настоящий клик мышью, за кадром — тот же обработчик нажатия игры в экранных координатах цели.
const tap=async(p,id)=>{const q=(await G(p,()=>window.__templeDebug.snapshot())).targets[id].screen;assert(q,'нет цели '+id);
  if(q.x>8&&q.x<W-8&&q.y>60&&q.y<H-8)await p.mouse.click(q.x,q.y);
  else await G(p,q=>window.__templeDebug.game.onPointerDown({global:{x:q.x,y:q.y}}),q);};
const settle=async(p)=>{for(let i=0;i<500;i++){if(await p.$('.store-mock.open .store-close')){await p.click('.store-mock.open .store-close');await p.waitForTimeout(250);continue;}
  const s=await G(p,()=>window.__templeDebug.snapshot());
  if(s.roulette&&s.roulette.phase==='choosing'&&s.roulette.chosen===null){const c=s.roulette.cards[0];await p.mouse.click(c.x,c.y);await p.waitForTimeout(200);continue;}
  if(!s.busy&&!s.roulette&&!s.orbs&&!s.paused)return s;await p.waitForTimeout(100);}throw new Error('stuck');};
const act=async(p,id)=>{const r=await G(p,id=>{const g=window.__templeDebug.game;const t=g.targetById(id);if(t.kind==='enemy')g.goAttack(t.obj);else if(t.kind==='chest')g.goChest(t.obj);else if(t.kind==='pickup')g.goPickup(t.obj);else g.goFree(t.obj);return g.busy;},id);assert(r,'не идёт к '+id);return settle(p);};

// ---------- 1 и 5: Джинджер, финальный сундук и шторка ----------
{const p=await open('second-heroine');
  // Контрольная точка ставит героя рядом с Джинджер — сначала уводим его к врагу 515.
  await act(p,'enemy-152');await act(p,'enemy-515');
  assert(await G(p,()=>{const g=window.__templeDebug.game;return !!g.pathTo(g.targetById('heroine-2').cfg);}),'к Джинджер есть путь');
  await tap(p,'heroine-2');await p.waitForTimeout(120);
  assert(await G(p,()=>!!window.__templeDebug.game.hero.move),'герой бежит к Джинджер');
  // Клики во время бега (ещё не дошёл) — без вдоха.
  await tap(p,'heroine-2');await p.waitForTimeout(150);await tap(p,'heroine-2');
  assert.equal(await sounds(p,'heroineRevealInhale'),0,'до прибытия вдоха нет');console.log('1. клики по Джинджер во время бега — без звука');
  if(!(await G(p,()=>window.__templeDebug.game.busy)))await tap(p,'heroine-2');
  await p.waitForFunction(()=>window.__templeDebug.game.state.freed.has('heroine-2'),null,{timeout:20000});
  const arrive=await G(p,()=>{const g=window.__templeDebug.game,c=g.targetById('heroine-2').cfg;return Math.hypot(g.hero.x-c.x,g.hero.y-c.y);});
  assert.equal(await sounds(p,'heroineRevealInhale'),1,'вдох при прибытии');console.log('1. вдох Джинджер при прибытии; герой в',Math.round(arrive),'px от неё');
  await p.waitForTimeout(150);await p.screenshot({path:path.join(OUT,`${W}x${H}-1-ginger-arrive.png`)});
  await settle(p);
  await tap(p,'heroine-2');await p.waitForTimeout(800);await settle(p);
  assert.equal(await sounds(p,'heroineRevealInhale'),1,'повторный клик после спасения без звука');console.log('1. повторный клик — без звука');
  // 5: ключ → финальный сундук (шторка магазина)
  await G(p,()=>{const g=window.__templeDebug.game;g.goPickup(g.targetById('key').obj);});
  await p.waitForSelector('.store-mock.open',{timeout:20000});await p.waitForTimeout(400);
  const title=await p.textContent('.store-mock .store-title');assert.equal(title,'Hero Wars');
  const icon=await p.getAttribute('.store-mock .store-icon','src');console.log('5. шторка:',title,'иконка',icon);
  await p.screenshot({path:path.join(OUT,`${W}x${H}-5-store.png`)});
  await p.click('.store-mock.open .store-close');
  await p.waitForFunction(()=>window.__templeDebug.game.state.opened.has('chest-final'),null,{timeout:20000});console.log('5. после ✕ финальный сундук открылся');
  await settle(p);assert.deepEqual(p.errors,[]);await p.close();}

// ---------- 2 и 3: шаги и ошмётки ----------
{const p=await open('first-heroine');
  const blocked=await G(p,()=>{const g=window.__templeDebug.game;return !g.pathTo(g.targetById('heroine-2').cfg);});
  await tap(p,'heroine-2');await p.waitForTimeout(600);
  assert.equal(await sounds(p,'heroineRevealInhale'),0,'ранний клик по Джинджер без звука');console.log('1. ранний клик по Джинджер (путь закрыт:',blocked+') — без звука');
  await settle(p);
  // Время бега считаем по кадрам игры.
  await G(p,()=>{const g=window.__templeDebug.game;window.__run=0;const u=g.updateHero.bind(g);g.updateHero=(dt)=>{if(g.hero.move&&!g.paused)window.__run+=dt;return u(dt);};});
  for(const id of ['enemy-50','enemy-42','goblin-176']){const n0=await sounds(p,'heroSteps'),r0=await G(p,()=>window.__run);await act(p,id);
    const n=(await sounds(p,'heroSteps'))-n0,r=(await G(p,()=>window.__run))-r0;console.log('2. бег к',id,r.toFixed(2),'с, шагов',n);assert(r<0.4||n>=Math.floor(r/0.45),'шаги на бегу к '+id);}
  // Шаги во время бега к золотому сундуку
  let s0=await sounds(p,'heroSteps');
  await G(p,()=>{const g=window.__templeDebug.game;g.goChest(g.targetById('chest-gold').obj);});
  // Пауза посреди бега — шагов нет, после снятия паузы бег и шаги продолжаются.
  await p.waitForTimeout(220);assert(await G(p,()=>!!window.__templeDebug.game.hero.move),'бежит к сундуку');
  await G(p,()=>window.__templeDebug.game.setPaused('test',true));const sp=await sounds(p,'heroSteps');await p.waitForTimeout(700);
  assert.equal(await sounds(p,'heroSteps'),sp,'на паузе шагов нет');await G(p,()=>window.__templeDebug.game.setPaused('test',false));
  await p.waitForFunction(()=>!window.__templeDebug.game.hero.move,null,{timeout:15000});
  const s1=await sounds(p,'heroSteps');console.log('2. бег к золотому сундуку (с паузой посередине): шагов',s1-s0);assert(s1-s0>=1,'шаги во время бега');
  await settle(p);
  const st=await sounds(p,'heroSteps');await p.waitForTimeout(800);assert.equal(await sounds(p,'heroSteps'),st,'в покое шагов нет');
  // Темп: шаги идут с событиями бега
  const times=await G(p,()=>window.__sounds.filter(s=>s[0]==='heroSteps').map(s=>s[1]));const gaps=times.slice(1).map((t,i)=>+(t-times[i]).toFixed(2)).filter(x=>x<0.6);
  console.log('2. промежутки между шагами, с:',gaps.slice(0,8).join(' '));
  const eq=await G(p,()=>window.__templeDebug.game.state.equipped.weapon);assert.equal(eq,'sword-speed');
  // 3: первый враг после меча — 69; во время атаки шагов нет (считаем после прибытия)
  const c0=await G(p,()=>window.__templeDebug.game.fxCount.chunks);
  await G(p,()=>{const g=window.__templeDebug.game;g.goAttack(g.targetById('enemy-69').obj);});
  await p.waitForFunction(()=>!window.__templeDebug.game.hero.move,null,{timeout:20000});
  const sa=await sounds(p,'heroSteps');
  await p.waitForFunction(c=>window.__templeDebug.game.fxCount.chunks>c,c0,{timeout:20000});await p.waitForTimeout(160);
  await p.screenshot({path:path.join(OUT,`${W}x${H}-3-chunks.png`)});
  await settle(p);
  assert.equal(await sounds(p,'heroSteps'),sa,'во время атаки шагов нет');
  const c1=await G(p,()=>window.__templeDebug.game.fxCount.chunks);console.log('3. ошмётков на враге 69:',c1-c0);assert.equal(c1-c0,20);
  // Перезапуск посреди бега — шаги прекращаются
  await G(p,()=>{const g=window.__templeDebug.game;g.goFree(g.targetById('heroine-2')?.obj||g.targetById('cage-1').obj);});await p.waitForTimeout(300);
  await p.click('#restart-button');const sr=await sounds(p,'heroSteps');await p.waitForTimeout(900);
  assert.equal(await sounds(p,'heroSteps'),sr,'после перезапуска шагов нет');console.log('2. пауза, остановка, атака, перезапуск — шагов нет');
  assert.deepEqual(p.errors,[]);await p.close();}

// ---------- 4: замах босса во время рыка ----------
{const p=await open('guards');
  await act(p,'guard-256');
  const hits=await G(p,()=>window.__templeDebug.game.data.bossFight.hits.length);
  for(let i=0;i<hits;i++){await G(p,()=>{const g=window.__templeDebug.game;g.goAttack(g.targetById('boss-1666').obj);});
    if(i===0){try{await p.waitForSelector('.store-mock.open .store-close',{timeout:4000});await p.click('.store-mock.open .store-close');}catch(e){}}
    if(i<hits-1)await p.waitForFunction(n=>window.__templeDebug.game.state.bossHits>n&&!window.__templeDebug.game.busy,i,{timeout:20000});}
  await p.waitForFunction(()=>window.__sounds.some(s=>s[0]==='bossRoar'),null,{timeout:20000});
  const at=await G(p,()=>{const g=window.__templeDebug.game,b=g.targetById('boss-1666').obj;const e=b.spine.state.getCurrent(0);return {anim:e.animation.name,t:+e.trackTime.toFixed(2),hp:+g.state.bossHp.toFixed(2),hits:g.state.bossHits,face:Math.sign(b.spine.scale.x),heroLeft:g.hero.x<b.cfg.x};});
  console.log('4. в момент рыка босс:',JSON.stringify(at));assert.equal(at.anim,'attack');assert.equal(at.hits,hits);assert.equal(at.face,at.heroLeft?-1:1,'босс смотрит на героя');
  for(const [t,n] of [[0.2,'a'],[0.48,'b'],[0.62,'c'],[1.1,'d']]){await p.waitForFunction(t=>{const e=window.__templeDebug.game.targetById('boss-1666').obj.spine.state.getCurrent(0);return e.animation.name!=='attack'||e.trackTime>=t;},t*0.75);await p.screenshot({path:path.join(OUT,`${W}x${H}-4-swing-${n}.png`)});}
  await p.waitForTimeout(300);
  const hp=await G(p,()=>window.__templeDebug.game.state.bossHp);assert(Math.abs(hp-0.1)<0.01,'здоровье босса как раньше');
  await G(p,()=>{const g=window.__templeDebug.game;g.goAttack(g.targetById('boss-1666').obj);});
  await p.waitForFunction(()=>window.__templeDebug.game.bossPhase==='end-card'&&window.__templeDebug.game.packshot,null,{timeout:15000});
  console.log('4. здоровье после трёх ударов',hp.toFixed(2),'— затем экран CONTINUE');
  assert.deepEqual(p.errors,[]);await p.close();}
console.log('UPDATE 9 OK',W,H);
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
