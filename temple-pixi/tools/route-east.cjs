// Dev tool: full route from start to goblin 176.
// Usage: node route-east.cjs <baseUrl> <w> <h> <armor|boots> <dmg|speed> <chest|enemy> <prefix> [rotate] [south] [rotate-south] [final] [rotate-final]
// final — после второй героини пройти финал до пэкшота (tools/route-final.cjs).
// south — продолжить: спуск по лестнице, враги 42 и 69, вторая героиня и мощные доспехи (374 → 416 → 485 → 530).
const {chromium}=require('playwright-core');
const [base,W,H,first,sword,order,prefix]=process.argv.slice(2);const flags=process.argv.slice(9);
const rotate=flags.includes('rotate'),final=flags.includes('final'),south=flags.includes('south')||final,rotateSouth=flags.includes('rotate-south'),rotateFinal=flags.includes('rotate-final');
const log=(...a)=>console.log(...a);
(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:+W,height:+H}});
const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
// Chrome обрывает и перезапрашивает частями загрузку звука (net::ERR_ABORTED у .mp3) — это не ошибка игры.
p.on('requestfailed',r=>{const t=(r.failure()&&r.failure().errorText)||'';if(!(/.mp3$/.test(r.url())&&/ERR_ABORTED/.test(t)))errs.push('REQUESTFAILED '+r.url()+' '+t);});
p.on('response',r=>{if(r.status()>=400)errs.push('HTTP '+r.status()+' '+r.url())});
await p.addInitScript(()=>{try{localStorage.clear()}catch(e){}});
await p.goto(base+'/');
// Загрузка: ждём либо готовую игру, либо её сообщение об ошибке, и показываем причину.
const t0=Date.now();
try{await p.waitForFunction(()=>window.__templeDebug||window.__templeError,null,{timeout:30000});}
catch(e){const st=await p.evaluate(()=>({ready:document.readyState,pixi:!!window.PIXI,spine:!!window.spine,flag:!!window.__ready,msg:document.getElementById('message')&&document.getElementById('message').textContent,res:performance.getEntriesByType('resource').length})).catch(x=>String(x));
 log('LOAD TIMEOUT',JSON.stringify(st));log(errs.join(String.fromCharCode(10)));await b.close();process.exit(4);}
log('  загрузка',Date.now()-t0,'мс');
const loadErr=await p.evaluate(()=>window.__templeError||null);
if(loadErr){log('LOAD ERROR:',loadErr);log(errs.join('\n'));await b.close();process.exit(3);}
const snap=()=>p.evaluate(()=>window.__templeDebug.snapshot());
const until=async(fn,ms=30000,what='')=>{const t=Date.now();while(Date.now()-t<ms){const s=await snap();if(fn(s))return s;await p.waitForTimeout(60);}throw new Error('timeout: '+what+' '+JSON.stringify(await snap()).slice(0,700));};
// Точка цели — у ног; если ноги у самого края экрана, игрок нажимает на тело чуть выше.
const tapT=async(id,n=1)=>{const s=await snap();const q={...s.targets[id].screen};const vh=await p.evaluate(()=>innerHeight);if(q.y>vh-12)q.y=vh-14;for(let i=0;i<n;i++){await p.mouse.click(q.x,q.y);await p.waitForTimeout(40);}return q;};
const check=(c,msg)=>{if(!c){errs.push('FAIL '+msg);log('  FAIL',msg);}else log('  ok',msg);};
const idle=()=>until(s=>!s.busy&&!s.roulette&&!s.hero.moving&&s.orbs===0,30000,'idle');
const onRoads=()=>p.evaluate(()=>{const g=window.__templeDebug.game;const mk=g.marker;if(!mk)return null;
  const segs=g.nav.edges.map(e=>[g.nav.nodes[e.a],g.nav.nodes[e.b]]);
  const d=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy||1;const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l));return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t);};
  return Math.max(...mk.dots.map(p=>Math.min(...segs.map(([a,b])=>d(p,a,b)))));});
const fight=async(id,add,label)=>{const before=(await snap()).power;const tq=await tapT(id,3);
  await p.waitForTimeout(150);const off=await onRoads();if(off===null)await p.screenshot({path:`out/${prefix}-nomarker.png`});check(off!==null&&off<1.5,`${label}: точки дорожки лежат на проходах (откл. ${off&&off.toFixed(2)}; нажатие ${Math.round(tq.x)},${Math.round(tq.y)})`);
  const s=await until(s=>s.power===before+add,30000,label);await idle();const s2=await snap();
  check(s2.power===before+add,`${label}: ${before}→${s2.power}`);return s2;};
const chest=async(id,pick)=>{const before=(await snap()).power;await tapT(id,2);
  let s=await until(s=>s.roulette&&s.roulette.phase==='spinning',15000,'spin '+id);
  await p.mouse.click(+W/2,+H/2);
  s=await until(s=>s.roulette&&s.roulette.phase!=='spinning',15000,'cards '+id);
  return {before,s};};

// ---- start → 56 (уже проверено route.cjs; здесь быстрый проход) ----
await tapT('goblin-1');await until(s=>s.power===3,20000,'p3');await idle();
let r=await chest('chest-1');await p.mouse.click(r.s.roulette.cards[first==='armor'?0:1].x,r.s.roulette.cards[first==='armor'?0:1].y);
await until(s=>s.power===6,10000,'p6');await idle();
await tapT('enemy-3');await until(s=>s.power===9,20000,'p9');await idle();
await tapT('goblin-5');await until(s=>s.power===14,20000,'p14');await idle();
r=await chest('chest-2');if(r.s.roulette.phase==='choosing')await p.mouse.click(r.s.roulette.cards[0].x,r.s.roulette.cards[0].y);
await until(s=>s.power===46,10000,'p46');await idle();
await tapT('enemy-10');await until(s=>s.power===56,20000,'p56');await idle();
let s=await snap();const outfit={equipped:{...s.equipped},speed:s.moveSpeed,body:s.slots.body,foot:s.slots.foot_a};
log('  до участка: сила',s.power,'экипировка',JSON.stringify(s.equipped),'скорость',s.moveSpeed);
// Враг 50 до освобождения героини: при силе 56 герой не идёт, подсказка ведёт к клетке.
let s0=await snap();const vp0=await p.evaluate(()=>[innerWidth,innerHeight]);const q50=s0.targets['enemy-50'].screen;
if(q50.x>10&&q50.x<vp0[0]-10&&q50.y>70&&q50.y<vp0[1]-10){await tapT('enemy-50');await p.waitForTimeout(400);s=await snap();
 check(!s.busy&&s.hero.x===s0.hero.x&&s.power===56&&s.hint.visible&&s.hint.target==='cage-1',`враг 50 закрыт до освобождения героини, подсказка на клетку (${s.hint.target})`);}
else log('  — враг 50 вне кадра до освобождения героини, нажатие не проверяется в этом размере');
await tapT('cage-1',2);await until(s=>!s.heroines[0].following&&s.heroines[0].freed&&!s.busy,30000,'freed');await idle();

// ---- шаг 6: враг 50 ----
s=await fight('enemy-50',50,'враг 50');
check(s.power===106&&s.cleared.includes('zone-east'),'сила 106, участок за 50 посветлел');
check(s.attackStyle==='normal'&&Math.abs(s.attackDuration-0.75)<1e-9,'атака мечом героини 0,75 с');
// Нельзя пройти к 176 мимо живого 72.
s0=await snap();await tapT('goblin-176');await p.waitForTimeout(400);s=await snap();
check(!s.busy&&s.hero.x===s0.hero.x&&s.power===106,'гоблин 176 недоступен, пока стоит 72');
await p.screenshot({path:`out/${prefix}-1-after50.png`});

// ---- золотой сундук и гоблин 72 в выбранном порядке ----
const goldChest=async()=>{const before=(await snap()).power;await tapT('chest-gold',3);
  let s=await until(s=>s.roulette&&s.roulette.phase==='spinning',15000,'gold spin');
  await p.mouse.click(+W/2,+H/2);
  s=await until(s=>s.roulette&&s.roulette.phase!=='spinning',15000,'gold cards');
  check(s.roulette.phase==='choosing'&&s.roulette.chosen===null,'во время прокрутки нажатие не выбрало награду');
  check(Math.abs(s.lastSpin-1.5)<0.06,`прокрутка ${s.lastSpin.toFixed(2)} с игрового времени`);
  check(s.roulette.items.join()==='sword-dmg,sword-speed','карточки: слева DMG +20%, справа +Speed');
  await p.screenshot({path:`out/${prefix}-2-gold-cards.png`});
  const k=sword==='dmg'?0:1;const c=s.roulette.cards[k];
  await p.mouse.click(c.x,c.y);await p.mouse.click(c.x,c.y);await p.mouse.click(s.roulette.cards[1-k].x,s.roulette.cards[1-k].y);
  s=await until(s=>!s.roulette&&!s.busy,15000,'gold claimed');await idle();s=await snap();
  check(s.power===before+20,`золотой сундук: ${before}→${s.power} (+20)`);
  check(s.equipped.weapon===(sword==='dmg'?'sword-dmg':'sword-speed')&&s.items.filter(i=>/^sword/.test(i)).length===1,'выдан ровно один меч: '+s.equipped.weapon);
  check(s.slots.sword&&s.slots.sword.includes(sword==='dmg'?'samurai':'demon'),'в руке новый меч: '+s.slots.sword);
  check(s.weaponScale>1.2,'меч крупнее прежнего, масштаб '+s.weaponScale);
  check(s.equipped.torso===outfit.equipped.torso&&s.equipped.feet===outfit.equipped.feet&&s.moveSpeed===outfit.speed&&s.slots.body===outfit.body&&s.slots.foot_a===outfit.foot,
    `одежда и обувь сохранены (скорость ${s.moveSpeed})`);
  check(Math.abs(s.attackDuration-(sword==='dmg'?0.85:0.5))<1e-9,`темп атаки ${s.attackDuration} с`);
  // Повторное нажатие на открытый сундук ничего не выдаёт.
  const q=s.targets['chest-gold'].screen;await p.mouse.click(q.x,q.y);await p.waitForTimeout(300);await idle();
  check((await snap()).power===s.power,'повторное нажатие на открытый сундук без награды');
  await p.screenshot({path:`out/${prefix}-3-sword.png`});
};
const gob72=async()=>{const st=(await snap()).equipped.weapon;const s=await fight('goblin-72',72,'гоблин 72');
  check(s.cleared.includes('zone-corridor'),'коридор за 72 посветлел');
  const exp=st?(sword==='dmg'?'blades':'shatter'):'normal';check(s.lastDefeatStyle===exp,'эффект победы: '+s.lastDefeatStyle);};
if(order==='chest'){await goldChest();await gob72();}else{await gob72();check((await snap()).power===178,'без сундука 106→178');await goldChest();}
s=await snap();check(s.power===198,'после сундука и 72 сила 198: '+s.power);

// ---- шаг 7: гоблин 176 (с поворотом экрана во время хода) ----
const fx0=s.fx;
await tapT('goblin-176');
const mv=await snap();check(mv.busy,'нажатие на 176 запустило ход');
if(rotate){const was=await snap();await p.setViewportSize({width:+H,height:+W});log('  поворот экрана',`${W}x${H} → ${H}x${W}`,'герой в движении:',was.hero.moving);check(was.hero.moving,'поворот пришёлся на движение героя');}
await tapT('goblin-176',2);
if(sword==='dmg'){await until(s=>s.fx.blades>fx0.blades,30000,'blades');await p.waitForTimeout(120);await p.screenshot({path:`out/${prefix}-4-blades.png`});}
else{await until(s=>s.fx.chunks>fx0.chunks,30000,'chunks');await p.waitForTimeout(60);await p.screenshot({path:`out/${prefix}-4-chunks.png`});}
s=await until(s=>s.power===374,30000,'p374');await idle();s=await snap();
check(s.power===374&&s.defeated.includes('goblin-176'),'гоблин 176: 198→374');
check(s.lastDefeatStyle===(sword==='dmg'?'blades':'shatter'),'атака выбранного меча: '+s.lastDefeatStyle+(sword==='dmg'?` (клинков ${s.fx.blades-fx0.blades})`:` (ошмётков ${s.fx.chunks-fx0.chunks})`));
if(sword==='dmg')check(s.fx.blades-fx0.blades===3,'в цель вонзились три клинка');
check(s.cleared.includes('zone-corridor-2'),'участок за 176 посветлел');
const vw=await p.evaluate(()=>[innerWidth,innerHeight]);const hs=s.hero.screen;
check(hs.x>0&&hs.x<vw[0]&&hs.y>0&&hs.y<vw[1],`герой в кадре после ${rotate?'поворота':'боя'} (${Math.round(hs.x)},${Math.round(hs.y)} в ${vw})`);
// Враг 429 сильнее: реакция на ошибку, сила и награды не меняются.
await tapT('enemy-429');await until(s=>s.busy,10000,'429 start');s=await until(s=>!s.busy,30000,'429 end');await idle();s=await snap();
check(s.power===374&&!s.defeated.includes('enemy-429'),'враг 429 сильнее: ошибочная атака, сила 374');
check(s.hint.target===null||s.hint.target==='enemy-429'||!s.hint.visible,'подсказка не ведёт дальше 176: '+s.hint.target);
await p.screenshot({path:`out/${prefix}-5-final.png`});
if(south){
// ---- шаги 8–10: лестница вниз, враги 42 и 69, вторая героиня ----
const vp=()=>p.evaluate(()=>[innerWidth,innerHeight]);
s0=await snap();
check(!s0.heroines[1].freed,'вторая героиня ждёт');
// До победы над 69 к героине не пройти: подсказка ведёт на ближайшую цель.
const qh=s0.targets['heroine-2'].screen;const v0=await vp();
if(qh.x>10&&qh.x<v0[0]-10&&qh.y>70&&qh.y<v0[1]-10){await tapT('heroine-2');await p.waitForTimeout(400);s=await snap();check(!s.busy&&!s.heroines[1].freed&&s.power===374,'героиня недоступна до победы над 69');}
else log('  — героиня вне кадра, раннее нажатие не проверяется');
let fx1=s0.fx;
// Если 42 за кадром (альбомный экран), игрок идёт по светлой площадке к лестнице: она должна быть видна.
{const v=await vp();const q=(await snap()).targets['enemy-42'].screen;
 if(!(q.x>10&&q.x<v[0]-10&&q.y>70&&q.y<v[1]-10)){
  const st=await p.evaluate(()=>{const g=window.__templeDebug.game;const n=g.nav.nodes['stairs2-top'];return g.toScreen(n.x-25,n.y-12);});
  check(st.x>10&&st.x<v[0]-10&&st.y>70&&st.y<v[1]-10,'42 за кадром, но верх лестницы виден ('+Math.round(st.x)+','+Math.round(st.y)+')');
  const hs=await until(s=>s.hint.visible&&s.hint.alpha>0.9,40000,'hint 42');check(hs.hint.visible&&hs.hint.target==='enemy-42','подсказка показывает на 42 (рука у края: '+hs.hint.offscreen+')');
  await p.mouse.click(st.x,st.y);await until(s=>s.busy||s.hero.moving,5000,'walk to stairs');await idle();
  log('  — игрок дошёл до лестницы по светлой площадке');}}
s=await fight('enemy-42',42,'враг 42 (спуск по лестнице)');
check(s.power===416&&s.cleared.includes('zone-descent'),'сила 416, спуск посветлел');
check(s.lastDefeatStyle===(sword==='dmg'?'blades':'shatter'),'атака меча: '+s.lastDefeatStyle);
await p.screenshot({path:`out/${prefix}-6-after42.png`});
s0=await snap();await tapT('heroine-2');await p.waitForTimeout(400);s=await snap();
check(!s.heroines[1].freed&&s.power===416&&s.hint.target==='enemy-69','до победы над 69 героиня закрыта, подсказка на 69: '+s.hint.target);
await idle();
s=await fight('enemy-69',69,'враг 69');
check(s.power===485&&s.cleared.includes('zone-heroine2'),'сила 485, участок героини посветлел');
await p.screenshot({path:`out/${prefix}-7-after69.png`});
const pre=await snap();
await tapT('heroine-2');
if(rotateSouth){const was=await snap();await p.setViewportSize({width:+H,height:+W});log('  поворот экрана у героини, герой в движении:',was.hero.moving);check(was.busy,'поворот во время хода к героине');}
await tapT('heroine-2',2);
s=await until(s=>s.heroines[1].freed,30000,'heroine2');
check(s.power===530,'награда сразу при взаимодействии: 485→'+s.power);
await p.waitForTimeout(900);await p.screenshot({path:`out/${prefix}-8-gift.png`});
await idle();s=await snap();
check(s.power===530,'итог 530');
check(s.equipped.torso==='armor-power'&&s.defenseTier===3,'надеты мощные доспехи, ступень защиты 3');
check(s.slots.body&&s.slots.body!==pre.slots.body,'внешний вид торса изменился: '+pre.slots.body+' → '+s.slots.body);
check(s.equipped.feet===pre.equipped.feet&&s.slots.foot_a===pre.slots.foot_a&&s.moveSpeed===pre.moveSpeed,'обувь и её скорость сохранены ('+s.moveSpeed+')');
check(s.equipped.weapon===pre.equipped.weapon&&s.slots.sword===pre.slots.sword,'меч сохранён: '+s.slots.sword);
check(!s.roulette,'без рулетки и выбора');
check(s.fx.shields===pre.fx.shields,'щит не показывается при получении доспехов');
// Повторное нажатие не даёт награду.
const q2=s.targets['heroine-2'].screen;await p.mouse.click(q2.x,q2.y);await p.waitForTimeout(400);await idle();
check((await snap()).power===530,'повторное нажатие на героиню без награды');
await p.screenshot({path:`out/${prefix}-9-armor.png`});
// Защита мощных доспехов: проверяется на временно усиленной цели (в этом участке врага сильнее 530 нет).
const a0=await snap();
await p.evaluate(()=>{const e=window.__templeDebug.game.enemies.find(e=>e.cfg.id==='enemy-429');e.cfg.fragmentEnd=false;e.cfg.__p=e.cfg.power;e.cfg.power=999;});
await p.evaluate(()=>{const g=window.__templeDebug.game;g.goAttack(g.enemies.find(e=>e.cfg.id==='enemy-429'));});await until(s=>s.busy,10000,'shield start'); // 429 за кадром: то же действие, что и нажатие
const sh=await until(s=>s.fallPhase==='falling',60000,'fall');
await p.waitForTimeout(150);await p.screenshot({path:`out/${prefix}-10-shield.png`});
const at=sh.hero;s=await until(s=>!s.busy,30000,'shield end');await idle();s=await snap();
await p.evaluate(()=>{const e=window.__templeDebug.game.enemies.find(e=>e.cfg.id==='enemy-429');e.cfg.power=e.cfg.__p;delete e.cfg.fragmentEnd;});
check(s.lastFailedReaction==='fall'&&s.fx.shields===a0.fx.shields,'герой падает и в мощных доспехах, без щита');
const backD=Math.hypot(s.hero.x-at.x,s.hero.y-at.y);check(backD>5,'герой отошёл назад на '+backD.toFixed(0)+' px');
check(s.power===530&&s.equipped.torso==='armor-power'&&!s.defeated.includes('enemy-429'),'после ошибки сила 530, доспехи на месте');
const vw2=await vp();const hs2=s.hero.screen;check(hs2.x>0&&hs2.x<vw2[0]&&hs2.y>0&&hs2.y<vw2[1],'герой в кадре');
}
if(final){log('  ---- финал: шлем, сундук, охранники, босс ----');s=await require('./route-final.cjs').finalSteps({p,errs,log,prefix,rotate:rotateFinal,W,H,cp:'полный маршрут'});}
const sc=await p.evaluate(()=>[document.scrollingElement.scrollHeight,innerHeight,document.scrollingElement.scrollWidth,innerWidth]);check(sc[0]<=sc[1]&&sc[2]<=sc[3],'нет прокрутки страницы');
log('  итог: defeated',s.defeated.join(','),'opened',s.opened.join(','));
log(errs.length?'ERRORS:\n'+errs.join('\n'):'ALL OK');await b.close();process.exit(errs.length?1:0);
})().catch(async e=>{console.log('CRASH',e.message);process.exit(2)});
