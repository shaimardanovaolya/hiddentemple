// Dev tool: full route check. Usage: node route.cjs <baseUrl> <w> <h> <armor|boots> <chest|enemy> <prefix>
const {chromium}=require('playwright-core');
const [base,W,H,first,order,prefix]=process.argv.slice(2);
const log=(...a)=>console.log(...a);
(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:+W,height:+H}});
const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.addInitScript(()=>{try{localStorage.clear()}catch(e){}});
await p.goto(base+'/');await p.waitForFunction(()=>window.__ready,null,{timeout:30000});
const snap=()=>p.evaluate(()=>window.__templeDebug.snapshot());
const until=async(fn,ms=20000,what='')=>{const t=Date.now();while(Date.now()-t<ms){const s=await snap();if(fn(s))return s;await p.waitForTimeout(60);}throw new Error('timeout: '+what+' '+JSON.stringify(await snap()).slice(0,600));};
const tapT=async(id,n=1)=>{const s=await snap();const q=s.targets[id].screen;for(let i=0;i<n;i++){await p.mouse.click(q.x,q.y);await p.waitForTimeout(40);}return q;};
const check=(c,msg)=>{if(!c){errs.push('FAIL '+msg);log('  FAIL',msg);}else log('  ok',msg);};
const idle=()=>until(s=>!s.busy&&!s.roulette&&!s.hero.moving&&s.orbs===0,25000,'idle');
// Blocked target before stairs enemy: no movement, hint shown
let s0=await snap();await tapT('goblin-5');await p.waitForTimeout(300);let s=await snap();
check(!s.busy&&s.hero.x===s0.hero.x,'goblin-5 недоступен до врага 3 (герой не пошёл)');
await tapT('goblin-1',3);s=await until(s=>s.power===3,15000,'p3');check(true,'гоблин 1 → сила 3');
await idle();
await tapT('chest-1',3);s=await until(s=>s.roulette&&s.roulette.phase==='spinning',8000,'spin');
const t0=Date.now();await p.mouse.click(+W/2,+H/2);
s=await until(s=>s.roulette&&s.roulette.phase==='choosing',8000,'choose');log('  spin ms',Date.now()-t0);
check(s.roulette.chosen===null,'во время прокрутки нажатие не выбирает');
const ci=first==='armor'?0:1;const c=s.roulette.cards[ci];
await p.mouse.click(c.x,c.y);await p.mouse.click(c.x,c.y);await p.mouse.click(s.roulette.cards[1-ci].x,s.roulette.cards[1-ci].y);
s=await until(s=>s.power===6,8000,'p6');await idle();s=await snap();
check(s.items.length===1&&s.items[0]===(first==='armor'?'armor-immortal':'boots'),'один предмет: '+s.items);
await p.screenshot({path:`out/${prefix}-1-chest1.png`});
// Enemy 3 + marker
await tapT('enemy-3',2);await p.waitForTimeout(250);s=await snap();
check(s.marker&&s.marker.target==='enemy-3'&&s.marker.dotsTotal>3,'кольцо и дорожка к врагу 3, точек '+(s.marker&&s.marker.dotsTotal));
const v1=s.marker.dotsVisible;await p.screenshot({path:`out/${prefix}-2-marker.png`});
await p.waitForTimeout(600);s=await snap();check(s.marker&&s.marker.dotsVisible<v1,`пройденные точки исчезают (${v1}→${s.marker&&s.marker.dotsVisible})`);
s=await until(s=>s.hero.anim&&s.hero.anim.includes('attack'),10000,'attack');check(!s.marker||s.marker.dotsVisible===0,'перед ударом дорожка исчезла, кольцо есть: '+(s.marker&&s.marker.ring.toFixed(2)));
s=await until(s=>s.power===9,10000,'p9');await idle();s=await snap();check(!s.marker,'кольцо убрано после боя');
check(s.cleared.includes('zone-stairs'),'участок лестницы посветлел');
// marker change & restart-clear checked later
await tapT('goblin-5');s=await until(s=>s.power===14,15000,'p14');await idle();
check((await snap()).cleared.includes('zone-fork'),'развилка посветлела');
await p.screenshot({path:`out/${prefix}-3-fork.png`});
// cage before enemy 10 -> blocked
s0=await snap();await tapT('cage-1');await p.waitForTimeout(300);s=await snap();check(!s.busy&&!s.freed.length,'клетка недоступна до врага 10');
// wrong attack on 50
await tapT('enemy-50');s=await until(s=>!s.busy,8000,'wrong50');await p.waitForTimeout(100);s=await snap();
check(s.power===14&&s.defeated.indexOf('enemy-50')<0,'ошибочная атака на 50: сила не изменилась, defenseTier='+s.defenseTier);
await idle();
const doChest=async()=>{const before=(await snap()).power;await tapT('chest-2',2);
 s=await until(s=>s.roulette&&s.roulette.phase!=='spinning',8000,'c2');
 if(first==='armor'){check(s.roulette.phase==='auto'&&s.roulette.items.join()==='boots','второй сундук: сапоги выдаются сами');}
 else{check(s.roulette.phase==='choosing'&&s.roulette.items.join()==='armor-exp,armor-hp','второй сундук: выбор двух доспехов');
  await p.screenshot({path:`out/${prefix}-4-cards2.png`});const k=order==='chest'?0:1;await p.mouse.click(s.roulette.cards[k].x,s.roulette.cards[k].y);}
 s=await until(s=>s.power===before+32,10000,'+32');await idle();s=await snap();check(true,`сундук 2: ${before}→${s.power}`);};
const doTen=async()=>{const before=(await snap()).power;await tapT('enemy-10',3);s=await until(s=>s.power===before+10,15000,'+10');await idle();check(true,`враг 10: ${before}→${(await snap()).power}`);};
if(order==='chest'){await doChest();await doTen();}else{await doTen();await doChest();}
s=await snap();check(s.power===56,'сила 56: '+s.power);
check(s.equipped.feet==='boots','сапоги на месте: '+JSON.stringify(s.equipped)+' speed '+s.moveSpeed);
check(s.moveSpeed>s.moveSpeed/1.25+1&&Math.abs(s.moveSpeed-275)<1,'ускорение сапог сохранено: '+s.moveSpeed);
check(/boot|angel/i.test(s.slots.foot_a||''),'вид ступней: '+s.slots.foot_a+' торс '+s.slots.body);
await p.screenshot({path:`out/${prefix}-5-before-cage.png`});
await tapT('cage-1',3);s=await until(s=>s.freed.includes('cage-1')&&!s.busy&&!s.heroines[0].following&&s.heroines[0].freed,20000,'freed');
s=await snap();check(s.enchanted&&s.power===56&&s.weaponGlow,'светящийся меч, сила без изменения: '+s.power+' sword='+s.slots.sword);
await p.screenshot({path:`out/${prefix}-6-freed.png`});
// dash: walk back toward fork
const fs=s.targets['chest-2'].screen;await p.mouse.click(fs.x,fs.y+30);await p.waitForTimeout(120);await p.screenshot({path:`out/${prefix}-7-dash.png`});
await idle();
// fast attack timing check
s=await snap();check(s.attackDuration<1,'атака быстрее: '+s.attackDuration);
// restart
await p.click('#restart-button');await p.waitForTimeout(400);s=await snap();
check(s.power===2&&!s.marker&&!s.enchanted&&s.items.length===0&&s.freed.length===0,'перезапуск: всё сброшено');
// marker change: tap goblin-1 then restart mid-walk
await tapT('goblin-1');await p.waitForTimeout(150);s=await snap();check(s.marker&&s.marker.target==='goblin-1','кольцо после перезапуска на новой цели');
await p.click('#restart-button');await p.waitForTimeout(300);s=await snap();check(!s.marker,'перезапуск во время хода убирает обозначение');
const sc=await p.evaluate(()=>[document.scrollingElement.scrollHeight,innerHeight]);check(sc[0]<=sc[1],'нет прокрутки');
log(errs.length?'ERRORS:\n'+errs.join('\n'):'ALL OK');await b.close();process.exit(errs.length?1:0);
})().catch(async e=>{console.log('CRASH',e.message);process.exit(2)});
