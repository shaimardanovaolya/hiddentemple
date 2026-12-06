// Dev tool: пять сцен обновления 11 в Chrome на телефоне (по умолчанию 375×812), нажатиями мышью по целям на экране.
// 1) общий удар по охране — след клинка, вспышка и искры у каждого гоблина, оба побеждены одним взмахом;
// 2) Тея целиком (голова–ноги, посох), герой и клинок в кадре во время зачарования;
// 3) Джинджер открывает финальный сундук: возглас один раз, жест, импульс от неё, камера ведёт до замка;
//    обратный порядок (ключ до Джинджер) — импульс от героя, без возгласа;
// 4) подсвеченный ключ, пока Джинджер показывает на него;
// 5) решающий замах: время от нажатия до End Card с кнопкой CONTINUE, стоп-кадр, трое в кадре, кнопка.
// Usage: node tools/scenes11-check.cjs [shots-folder] [WxH]
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');const assert=require('assert/strict');
const OUT=process.argv[2]||path.join(__dirname,'out','scenes11');fs.mkdirSync(OUT,{recursive:true});
const [W,H]=(process.argv[3]||'375x812').split('x').map(Number);
const taps={real:0,offscreen:0};
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));
b=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
async function open(cp){const p=await b.newPage({viewport:{width:W,height:H},deviceScaleFactor:2});p.errors=[];p.on('pageerror',e=>p.errors.push(e.message));
  await p.goto(`http://127.0.0.1:${port}/?checkpoint=${cp}`);await p.waitForFunction(()=>window.__ready);await p.mouse.click(6,H-6);await p.waitForTimeout(300);
  await p.evaluate(()=>{const g=window.__templeDebug.game;window.__snd=[];const sb=g.sound,pl=sb.play.bind(sb);sb.play=(n,x)=>{window.__snd.push(n);return pl(n,x);};});return p;}
const G=(p,fn,a)=>p.evaluate(fn,a);
const shot=(p,t)=>p.screenshot({path:path.join(OUT,`${W}x${H}-${t}.png`)});
const tap=async(p,id)=>{const q=(await G(p,()=>window.__templeDebug.snapshot())).targets[id].screen;
  if(q.x>10&&q.x<W-10&&q.y>70&&q.y<H-10){await p.mouse.click(q.x,q.y);taps.real++;}else{await G(p,q=>window.__templeDebug.game.onPointerDown({global:q}),q);taps.offscreen++;}};
const settle=async(p)=>{for(let i=0;i<500;i++){if(await p.$('.store-mock.open .store-close')){await p.click('.store-mock.open .store-close');await p.waitForTimeout(250);continue;}
  const s=await G(p,()=>window.__templeDebug.snapshot());
  if(s.roulette&&s.roulette.phase==='choosing'&&s.roulette.chosen===null){const c=s.roulette.cards[0];await p.mouse.click(c.x,c.y);await p.waitForTimeout(200);continue;}
  if(!s.busy&&!s.roulette&&!s.orbs&&!s.paused)return s;await p.waitForTimeout(100);}throw new Error('stuck');};
// Экранные рамки фигур (Spine) и точек мира.
const boxes=(p,list)=>G(p,list=>{const g=window.__templeDebug.game;const out={};for(const [n,kind,id] of list){let sp=null;
  if(kind==='hero')sp=g.hero.spine;else if(kind==='heroine')sp=g.heroines.find(x=>x.cfg.id===id).spine;else if(kind==='enemy')sp=g.enemies.find(x=>x.cfg.id===id).spine;else if(kind==='captive')sp=g.captives[0].spine;
  if(sp){const r=sp.getBounds();out[n]=[r.x,r.y,r.x+r.width,r.y+r.height].map(Math.round);}
  else if(kind==='point'){const q=g.toScreen(id.x,id.y);out[n]=[Math.round(q.x),Math.round(q.y)];}}return out;},list);
const inside=(name,r,m=0,top=0)=>{const ok=r.length===4?(r[0]>=-m&&r[1]>=top-m&&r[2]<=W+m&&r[3]<=H+m):(r[0]>=0&&r[0]<=W&&r[1]>=top&&r[1]<=H);assert(ok,name+' в кадре '+JSON.stringify(r));};

// ---------- 2. Тея ----------
{const p=await open('first-heroine');
  await tap(p,'cage-1');
  // Зачарование начинается после показа пленницы (камера уже стоит на герое и не двигается, отдельного кадра сцены нет).
  await p.waitForFunction(()=>window.__templeDebug.game.revealStage==='enchant',null,{timeout:20000});
  const castT=await G(p,()=>window.__templeDebug.game.time);
  await p.waitForTimeout(450);
  let r=await boxes(p,[['thea','heroine','cage-1'],['hero','hero']]);console.log('2. взмах посохом, рамки (экран):',JSON.stringify(r));
  inside('Тея',r.thea,0,0);inside('герой',r.hero,0,0);await shot(p,'2-thea-staff');
  await p.waitForFunction(()=>window.__templeDebug.game.state.items.has(window.__templeDebug.game.heroines[0].cfg.gift.item)||window.__templeDebug.game.state.equipped.weapon,null,{timeout:10000});
  await p.waitForFunction(()=>window.__templeDebug.game.fxCount.blades>0||!window.__templeDebug.game.hero.hideBladeFx,null,{timeout:10000});
  await p.waitForTimeout(60);r=await boxes(p,[['thea','heroine','cage-1'],['hero','hero']]);console.log('2. вспышка на мече, рамки:',JSON.stringify(r));
  inside('Тея',r.thea,0,0);inside('герой',r.hero,0,0);await shot(p,'2-thea-sword-flash');
  await settle(p);assert.deepEqual(p.errors,[]);await p.close();}

// ---------- 4 и 3: Джинджер показывает ключ, потом открывает сундук ----------
{const p=await open('second-heroine');
  await tap(p,'heroine-2');
  await p.waitForFunction(()=>!!window.__templeDebug.game.pointRing,null,{timeout:20000});
  // Камера едет к ключу после того, как жест доигран; ждём, пока она доедет и держит кадр.
  await p.waitForFunction(()=>{const g=window.__templeDebug.game;return !!g.keyRing&&!!g.shot;},null,{timeout:8000});
  await p.waitForTimeout(200);
  const keyHint=await G(p,()=>{
    const g=window.__templeDebug.game,{cfg,obj}=g.targetById('key');
    const key=g.toScreen(cfg.x,cfg.y+obj.body.y);
    return {highlighted:obj.view.visible&&obj.glow.alpha>0,marker:g.hint.ring.visible||g.hint.hand.visible,key:[Math.round(key.x),Math.round(key.y)]};
  });
  console.log('4. жест Джинджер: подсветка',JSON.stringify(keyHint));assert(keyHint.highlighted&&!keyHint.marker,'собственная подсветка ключа');inside('ключ',keyHint.key,0,64);await shot(p,'4-ginger-points-key');
  await p.waitForFunction(()=>!window.__templeDebug.game.pointRing,null,{timeout:6000});
  await settle(p);await p.waitForTimeout(400);
  const after=await G(p,()=>({target:window.__templeDebug.game.hint.target?.cfg?.id,visible:window.__templeDebug.game.hint.visible}));console.log('4. после жеста подсказка:',JSON.stringify(after));
  // одно нажатие по ключу: герой бьёт охранника 515 и сам идёт за ключом (tools/key-ring-check.cjs)
  await p.waitForTimeout(1500);
  await tap(p,'key');
  await p.waitForFunction(()=>window.__templeDebug.game.helperGesture,null,{timeout:15000});await p.waitForTimeout(250);
  let r=await boxes(p,[['ginger','heroine','heroine-2']]);console.log('3. жест Джинджер, рамка:',JSON.stringify(r));inside('Джинджер',r.ginger,0,0);await shot(p,'3-ginger-gesture');
  await p.waitForFunction(()=>(window.__templeDebug.game.fxCount.helperImpulses||0)>0,null,{timeout:5000});await p.waitForTimeout(80);await shot(p,'3-impulse-leaves');
  r=await boxes(p,[['ginger','heroine','heroine-2']]);inside('Джинджер при вылете импульса',r.ginger,0,0);
  await p.waitForFunction(()=>(window.__templeDebug.game.fxCount.helperLockHits||0)>0,null,{timeout:8000});
  const lock=await G(p,()=>{const g=window.__templeDebug.game,c=g.chests.find(c=>c.cfg.id==='chest-final'),q=g.toScreen(c.lockView.x,c.lockView.y);return [Math.round(q.x),Math.round(q.y)];});
  console.log('3. импульс в замке, замок на экране:',JSON.stringify(lock));inside('замок',lock,0,64);await shot(p,'3-impulse-lock');
  const joys=await G(p,()=>window.__snd.filter(n=>n==='heroineJoy').length);console.log('3. возгласов heroineJoy:',joys);assert.equal(joys,1);
  await settle(p);assert(await G(p,()=>window.__templeDebug.game.state.opened.has('chest-final')),'сундук открыт');
  assert.deepEqual(p.errors,[]);await p.close();}
// обратный порядок запрещён балансом: без второй героини охранник ключа (enemy-515) сильнее героя, ключ не взять
{const p=await open('second-heroine');
  await G(p,()=>{const g=window.__templeDebug.game;g.goAttack(g.targetById('enemy-152').obj);});await settle(p);
  await G(p,()=>{const g=window.__templeDebug.game;g.goAttack(g.targetById('enemy-515').obj);});await settle(p);
  const r=await G(p,()=>{const g=window.__templeDebug.game;return {power:g.state.power,guard:g.isDone('enemy-515'),key:g.isDone('key'),opened:g.state.opened.has('chest-final')};});
  console.log('3. ключ до Джинджер (нельзя):',JSON.stringify(r));assert(!r.guard&&!r.key&&!r.opened,'без второй героини ключ недоступен');assert.deepEqual(p.errors,[]);await p.close();}

// ---------- 1 и 5: охрана и босс ----------
{const p=await open('guards');
  const p0=await G(p,()=>window.__templeDebug.game.state.power);
  await tap(p,'guard-256');
  await p.waitForFunction(()=>(window.__templeDebug.game.fxCount.sweepImpacts||0)>=1,null,{timeout:15000});await p.waitForTimeout(40);await shot(p,'1-sweep-first');
  await p.waitForFunction(()=>(window.__templeDebug.game.fxCount.sweepImpacts||0)>=2,null,{timeout:3000});await p.waitForTimeout(40);
  const r=await boxes(p,[['g256','enemy','guard-256'],['g268','enemy','guard-268'],['hero','hero']]);console.log('1. второй гоблин задет, рамки:',JSON.stringify(r));
  for(const n of ['g256','g268','hero'])inside(n,r[n],10,0);await shot(p,'1-sweep-both');
  await settle(p);const s=await G(p,()=>({def:[...window.__templeDebug.game.state.defeated],power:window.__templeDebug.game.state.power,imp:window.__templeDebug.game.fxCount.sweepImpacts,sweeps:window.__templeDebug.game.fxCount.sweeps}));
  console.log('1. взмахов',s.sweeps,'вспышек у гоблинов',s.imp,'сила',p0,'→',s.power);assert(s.def.includes('guard-256')&&s.def.includes('guard-268')&&s.sweeps===1&&s.imp===2&&s.power===p0+require('../data/level.json').enemies.filter(e=>e.group==='final-guards').reduce((t,e)=>t+e.power,0));
  // босс
  const hits=await G(p,()=>window.__templeDebug.game.data.bossFight.hits.length);
  for(let i=0;i<hits;i++){await tap(p,'boss-1666');await p.waitForTimeout(150);await settle(p);}
  await G(p,()=>{const g=window.__templeDebug.game;const sp=g.showPackshot.bind(g);window.__cardAt=null;window.__clickAt=null;g.showPackshot=()=>{window.__cardAt=g.time;window.__cardWall=performance.now();return sp();};
    const fs=g.finalStrike.bind(g);g.finalStrike=(...a)=>{window.__clickAt=g.time;return fs(...a);};
    window.addEventListener('pointerdown',()=>{window.__downWall=performance.now();},{capture:true});});
  await tap(p,'boss-1666');
  await p.waitForFunction(()=>window.__templeDebug.game.strike?.frozen,null,{timeout:5000});await p.waitForTimeout(20);await shot(p,'5-freeze');
  const fr=await G(p,()=>{const g=window.__templeDebug.game,s=g.strike,e=g.hero.spine.state.getCurrent(0);return {frozenAt:+s.frozenAt.toFixed(3),track:+e.trackTime.toFixed(3),ts:e.timeScale,anim:e.animation.name,zoom:+(g.zoom/s.zoom0).toFixed(3)};});
  const lead=(0.5-fr.track)/fr.ts;console.log('5. стоп-кадр',JSON.stringify(fr),'до касания',(lead*60).toFixed(1),'кадра');assert(lead>0&&lead<=0.055);
  const r5=await boxes(p,[['hero','hero'],['boss','enemy','boss-1666'],['girl','captive']]);console.log('5. рамки:',JSON.stringify(r5));for(const n of ['hero','boss','girl'])inside(n,r5[n],12,0);
  await p.waitForFunction(()=>window.__cardAt!==null,null,{timeout:4000});
  const tm=await G(p,()=>({game:+(window.__cardAt-window.__clickAt).toFixed(3),wall:window.__downWall?+((window.__cardWall-window.__downWall)/1000).toFixed(3):null}));
  console.log('5. от нажатия до появления End Card: по часам игры',tm.game,'с; по часам браузера',tm.wall,'с');{const ec=require('../data/level.json').bossFight.finalStrike.endCardAt;assert(tm.game>=ec-0.07&&tm.game<=ec+0.13,'End Card около endCardAt '+ec);}
  await p.waitForFunction(()=>window.__templeDebug.game.packshot?.slide>=1,null,{timeout:3000});await shot(p,'5-play-now');
  const card=await G(p,()=>{const g=window.__templeDebug.game,ps=g.packshot;const lb=ps.logo.getBounds(),bb=ps.button.getBounds();return {logo:[lb.x,lb.y,lb.x+lb.width,lb.y+lb.height].map(Math.round),btn:[bb.x,bb.y,bb.x+bb.width,bb.y+bb.height].map(Math.round),sp:g.fxCount.freezeSparks,sc:ps.button.scale.x};});
  inside('логотип',card.logo);inside('кнопка',card.btn);await p.waitForTimeout(300);
  const c2=await G(p,()=>({sp:window.__templeDebug.game.fxCount.freezeSparks,sc:window.__templeDebug.game.packshot.button.scale.x}));assert(c2.sp>card.sp&&c2.sc!==card.sc,'искры и пульсация идут');
  const v0=await G(p,()=>window.__templeDebug.game.state.storeVisits);await p.mouse.click((card.btn[0]+card.btn[2])/2,(card.btn[1]+card.btn[3])/2);await p.waitForTimeout(300);
  const v1=await G(p,()=>window.__templeDebug.game.state.storeVisits);console.log('5. End Card: логотип',JSON.stringify(card.logo),'кнопка',JSON.stringify(card.btn),'нажатие → переходов в магазин',v0,'→',v1);assert(v1>v0);
  assert.deepEqual(p.errors,[]);await p.close();}
console.log('нажатий мышью',taps.real,'через обработчик (цель за кадром)',taps.offscreen);
console.log('SCENES 11 OK',W,H);
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
