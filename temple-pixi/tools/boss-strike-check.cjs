// Dev tool: бой с боссом (обновление 10) настоящими нажатиями на телефоне.
// Счётчик жизни уменьшается строго в моменты попаданий; после третьей атаки — маленькое мигающее число;
// ответный удар босса: герой падает и встаёт, нажатия в это время не запускают удар; следующее нажатие —
// решающий замах: стоп-кадр на 2,0–2,2 с (в кадре герой, босс, девушка; коса в замахе), End Card с логотипом и
// кнопкой CONTINUE и перчаткой, которая нажимает на неё, частицы и пульсация идут; «Начать заново» снимает стоп-кадр и возвращает бой к началу.
// Usage: node tools/boss-strike-check.cjs [shots-folder] [WxH]
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');const assert=require('assert/strict');
const OUT=process.argv[2]||path.join(__dirname,'out','strike');fs.mkdirSync(OUT,{recursive:true});
const [W,H]=(process.argv[3]||'385x812').split('x').map(Number);
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));
b=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage({viewport:{width:W,height:H},isMobile:true,hasTouch:true,deviceScaleFactor:2});const errors=[];p.on('pageerror',e=>errors.push(e.message));
const shot=t=>p.screenshot({path:path.join(OUT,`${W}x${H}-${t}.png`)});
const G=(fn,a)=>p.evaluate(fn,a);
await p.goto(`http://127.0.0.1:${port}/?checkpoint=guards`);await p.waitForFunction(()=>window.__ready);
await p.mouse.click(6,H-6);await p.waitForTimeout(300);
// Журналы: звуки, попадания (время и жизнь), число над боссом по кадрам.
await G(()=>{const g=window.__templeDebug.game;window.__log={snd:[],imp:[],frames:[]};
  const sb=g.sound,pl=sb.play.bind(sb);sb.play=(n,x)=>{window.__log.snd.push([n,+g.time.toFixed(3)]);return pl(n,x);};
  const bi=g.bossImpact.bind(g);g.bossImpact=(...a)=>{window.__log.imp.push(+g.time.toFixed(3));return bi(...a);};
  g.app.ticker.add(()=>{const bo=g.enemies.find(e=>e.cfg.boss);window.__log.frames.push([+g.time.toFixed(3),bo.label.text,+bo.label.alpha.toFixed(2)]);});});
const tapBoss=async()=>{const q=await G(()=>{const g=window.__templeDebug.game,c=g.enemies.find(e=>e.cfg.boss).cfg;return g.toScreen(c.x,c.y-c.hitBox.h*0.45);});
  assert(q.x>0&&q.x<W&&q.y>0&&q.y<H,'босс на экране');await p.touchscreen.tap(q.x,q.y);};
const settle=async()=>{for(let i=0;i<400;i++){if(await p.$('.store-mock.open .store-close')){await p.click('.store-mock.open .store-close');await p.waitForTimeout(250);continue;}
  if(!(await G(()=>window.__templeDebug.game.busy)))return;await p.waitForTimeout(80);}throw new Error('stuck');};
// охрана
await G(()=>{const g=window.__templeDebug.game;g.goAttack(g.targetById('guard-256').obj);});await settle();
const hits=await G(()=>window.__templeDebug.game.data.bossFight.hits.length);
for(let i=0;i<hits;i++){await tapBoss();await p.waitForTimeout(150);if(i<hits-1)await settle();else await p.waitForFunction(()=>window.__templeDebug.game.bossPhase==='counter',null,{timeout:15000});
  if(i<hits-1){const life=await G(()=>window.__templeDebug.game.state.bossLife);console.log('атака',i+1,'жизнь босса',life);await shot(`attack${i+1}`);}}
// после третьей атаки — ответный удар
const a3=await G(()=>({phase:window.__templeDebug.game.bossPhase,life:window.__templeDebug.game.state.bossLife,power:window.__templeDebug.game.state.power}));
console.log('атака 3: жизнь',a3.life,'фаза',a3.phase);
// проверка «строго в моменты попаданий»
const log=await G(()=>window.__log);
let prev=null,checked=0;for(const [t,txt] of log.frames){const v=+txt;if(prev!==null&&v<prev){const imp=log.imp.filter(x=>x<=t+1e-3).pop();assert(imp!==undefined&&t-imp<0.7,`число уменьшилось в ${t} без попадания`);checked++;}prev=v;}
const firstDrops=log.imp.map(ti=>{const f=log.frames.find(([t,txt],k)=>t>=ti&&k>0&&+txt<+log.frames[k-1][1]);return f?+(f[0]-ti).toFixed(3):null;});
console.log('попаданий',log.imp.length,'кадров с уменьшением',checked,'задержка от попадания до первого изменения, с:',firstDrops.join(' '));
assert(firstDrops.every(d=>d!==null&&d<=0.05),'число меняется в кадр попадания');
assert(a3.life>0&&a3.life<require('../data/level.json').enemies.find(e=>e.boss).power*0.2,'маленькое положительное число');
// ответный удар: рык в начале замаха, касание → падение, heroFall, подъём; нажатия в это время не запускают удар
await p.waitForFunction(()=>(window.__templeDebug.game.fxCount.bossCounterHits||0)>0,null,{timeout:8000});
const t=await G(()=>{const l=window.__log;const roar=l.snd.find(s=>s[0]==='bossRoar');return {roar:roar&&roar[1],phase:window.__templeDebug.game.fallPhase};});
console.log('ответный удар: рык в',t.roar,'фаза героя',t.phase);await p.waitForTimeout(120);await shot('counter-hit');
await p.waitForFunction(()=>window.__templeDebug.game.fallPhase==='lying',null,{timeout:4000});await shot('hero-lying');
// удар босса отнимает силу героя: остаётся чуть больше жизни босса
{const lv=require('../data/level.json'),above=lv.enemies.find(e=>e.boss).roarSwing.heroPowerAbove??0.15;const pw=await G(()=>({power:window.__templeDebug.game.state.power,label:window.__templeDebug.game.hero.label.text,life:window.__templeDebug.game.state.bossLife}));
console.log('сила героя до удара босса',a3.power,'после',pw.power,'на экране',pw.label,'жизнь босса',pw.life);
assert.equal(pw.power,Math.min(a3.power,Math.round(pw.life*(1+above))),'сила героя после удара босса');assert(pw.power>pw.life,'герой сильнее босса');}
await tapBoss();await p.waitForTimeout(100);await tapBoss();
assert.equal(await G(()=>window.__templeDebug.game.fxCount.finalStrikes||0),0,'во время падения удар заблокирован');
await p.waitForFunction(()=>window.__templeDebug.game.fallPhase===null&&!window.__templeDebug.game.busy,null,{timeout:5000});
const fallSnd=await G(()=>window.__log.snd.filter(s=>['heroGrunt','heroFall'].includes(s[0])).map(s=>s[0]));console.log('звуки падения',fallSnd.join(','));
assert(fallSnd.includes('heroFall')&&fallSnd.includes('heroGrunt'));
// мигание
const alphas=await G(()=>window.__log.frames.slice(-40).map(f=>f[2]));assert(Math.min(...alphas)<0.8,'число мигает');
await p.waitForTimeout(300);await shot('before-final');
// решающий замах
await tapBoss();const t0=await G(()=>window.__templeDebug.game.time);
assert.equal(await G(()=>window.__templeDebug.game.fxCount.finalStrikes),1,'нажатие запускает решающий замах');
await p.waitForFunction(()=>window.__templeDebug.game.strike?.frozen,null,{timeout:6000});
const fr=await G(()=>{const g=window.__templeDebug.game,s=g.strike,e=g.hero.spine.state.getCurrent(0);return {frozenAt:+s.frozenAt.toFixed(3),slowFrom:s.cfg.slowFrom,anim:e.animation.name,track:+e.trackTime.toFixed(3),hitAt:0.5,ts:e.timeScale,zoom:+(g.zoom/s.zoom0).toFixed(3)};});
console.log('стоп-кадр:',JSON.stringify(fr));
assert(fr.frozenAt>=fr.slowFrom&&fr.frozenAt<=fr.slowFrom+0.25,"стоп-кадр после начала замедления");assert.equal(fr.anim,await G(()=>window.__templeDebug.game.data.bossFight.finalStrike.animation));
const lead=(0.5-fr.track)/fr.ts;console.log('до касания оставалось',lead.toFixed(3),'с ≈',(lead*60).toFixed(1),'кадров');assert(lead>0&&lead<=0.07,'2–3 кадра до касания');
await p.waitForTimeout(20);await shot('freeze');
// в кадре трое
const vis=await G(()=>{const g=window.__templeDebug.game,w=g.app.screen.width,h=g.app.screen.height,room=g.endCardRoom(w,h);
  const r=(x,y)=>{const q=g.toScreen(x,y);return {x:Math.round(q.x),y:Math.round(q.y)};};const b=g.enemies.find(e=>e.cfg.boss).cfg,c=g.captives[0].cfg;
  return {room,hero:[r(g.hero.x,g.hero.y),r(g.hero.x,g.hero.y-g.data.hero.worldHeight)],tip:r(g.swordPoint(1).x,g.swordPoint(1).y),boss:[r(b.x,b.y),r(b.x,b.y-b.hitBox.h)],girl:[r(c.x,c.y),r(c.x,c.y-110)],w,h};});
console.log('кадр:',JSON.stringify(vis));
for(const q of [...vis.hero,vis.tip,...vis.boss,...vis.girl])assert(q.x>=vis.room.left&&q.x<=vis.room.right&&q.y>=vis.room.top-30&&q.y<=vis.room.bottom+10,'в кадре '+JSON.stringify(q));
// End Card
await p.waitForFunction(()=>window.__templeDebug.game.packshot?.slide>=1,null,{timeout:4000});
const card=await G(()=>{const g=window.__templeDebug.game,ps=g.packshot,s=g.strike;const lb=ps.logo.getBounds(),bb=ps.button.getBounds();return {shownAt:+(s.real).toFixed(2),logo:[lb.x,lb.y,lb.width,lb.height].map(Math.round),btn:[bb.x,bb.y,bb.width,bb.height].map(Math.round),cta:g.data.packshot.button,hand:!!(ps.hand&&ps.hand.visible),frozen:g.battleScale};});
console.log('End Card:',JSON.stringify(card));
assert(card.logo[0]>=0&&card.logo[1]>=0&&card.logo[0]+card.logo[2]<=W&&card.logo[1]+card.logo[3]<=H,'логотип целиком');
assert(card.btn[0]>=0&&card.btn[0]+card.btn[2]<=W&&card.btn[1]+card.btn[3]<=H,'кнопка целиком');assert.equal(card.cta,'assets/ui/button-continue.png');
{const hs=[];for(let i=0;i<8;i++){hs.push(await G(()=>{const ps=window.__templeDebug.game.packshot,hb=ps.hand.getBounds(),bb=ps.button.getBounds();return {x:Math.round(hb.x),y:Math.round(hb.y),tipIn:ps.hand.x>=bb.x-ps.bottom.x&&ps.hand.x<=bb.x+bb.width&&ps.hand.y-ps.bottom.y>=bb.y-2&&ps.hand.y-ps.bottom.y<=bb.y+bb.height,bs:+ps.button.scale.x.toFixed(3)};}));await p.waitForTimeout(150);}
 await p.waitForFunction(()=>{const g=window.__templeDebug.game,u=(g.packshot.t%1.2)/1.2;return u>0.45&&u<0.55;});await shot('end-card-press');console.log('перчатка:',JSON.stringify(hs));assert(new Set(hs.map(h=>h.x+','+h.y)).size>2,'перчатка двигается');assert(hs.some(h=>h.tipIn),'палец касается кнопки');assert(new Set(hs.map(h=>h.bs)).size>1,'кнопка нажимается');}assert.equal(card.frozen,0);
// частицы и пульсация идут, позы стоят
const m1=await G(()=>{const g=window.__templeDebug.game;return {s:g.button?0:g.packshot.button.scale.x,sp:g.fxCount.freezeSparks,tr:g.hero.spine.state.getCurrent(0).trackTime,bt:g.enemies.find(e=>e.cfg.boss).spine.state.getCurrent(0).trackTime};});
await p.waitForTimeout(400);
const m2=await G(()=>{const g=window.__templeDebug.game;return {s:g.packshot.button.scale.x,sp:g.fxCount.freezeSparks,tr:g.hero.spine.state.getCurrent(0).trackTime,bt:g.enemies.find(e=>e.cfg.boss).spine.state.getCurrent(0).trackTime};});
console.log('за 0,4 с: искр',m2.sp-m1.sp,'кнопка',m1.s.toFixed(3),'→',m2.s.toFixed(3),'позы героя/босса',m1.tr===m2.tr&&m1.bt===m2.bt?'стоят':'двигаются');
assert(m2.sp>m1.sp&&m1.s!==m2.s&&m1.tr===m2.tr&&m1.bt===m2.bt);
await shot('end-card');
// кнопка нажимается (ведёт в магазин)
const v0=await G(()=>window.__templeDebug.game.state.storeVisits);const bb=card.btn;await p.touchscreen.tap(bb[0]+bb[2]/2,bb[1]+bb[3]/2);await p.waitForTimeout(300);
const v1=await G(()=>window.__templeDebug.game.state.storeVisits);console.log('нажатие CONTINUE: переходов в магазин',v0,'→',v1);assert(v1>v0);
if(await p.$('.store-mock.open .store-close'))await p.click('.store-mock.open .store-close');
// перезапуск
await p.click('#restart-button');await p.waitForTimeout(400);
const rs=await G(()=>{const g=window.__templeDebug.game,bo=g.enemies.find(e=>e.cfg.boss);return {strike:g.strike,scale:g.battleScale,packshot:!!g.packshot,hits:g.state.bossHits,hp:g.state.bossHp,label:bo.label.text,alpha:bo.label.alpha,phase:g.bossPhase,busy:g.busy};});
console.log('после перезапуска:',JSON.stringify(rs));
assert(rs.strike===null&&rs.scale===1&&!rs.packshot&&rs.hits===0&&rs.hp===1&&rs.label===String(require('../data/level.json').enemies.find(e=>e.boss).power)&&rs.alpha===1&&!rs.phase&&!rs.busy);
assert.deepEqual(errors,[]);console.log('BOSS STRIKE OK',W,H);
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
