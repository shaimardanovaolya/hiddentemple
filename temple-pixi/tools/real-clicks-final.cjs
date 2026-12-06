// Dev tool: финальный участок только настоящими нажатиями по экрану (без goAttack/goFree из отладки).
// Вторая героиня (+45) → охранник ключа 515 → ключ → дистанционный сундук → карточка → охранники (подход и общий удар) → босс → End Card.
// Каждая цель перед нажатием должна быть внутри экрана. Usage: node tools/real-clicks-final.cjs [shots-folder]
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const assert=require('assert/strict');const fs=require('fs');
const OUT=process.argv[2]||path.join(__dirname,'out');fs.mkdirSync(OUT,{recursive:true});
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(Number(String(d).trim()))));const base='http://127.0.0.1:'+port;
b=await chromium.launch({channel:'chrome',headless:true});
for(const [W,H,card,rotate] of [[390,844,0,false],[812,375,1,false],[390,844,1,true]]){
  const tag=`${W}x${H}-${card?'thunder':'reaper'}${rotate?'-rot':''}`;
  const p=await b.newPage({viewport:{width:W,height:H},hasTouch:false});const errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});p.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status()+' '+r.url());});
  const snap=()=>p.evaluate(()=>window.__templeDebug.snapshot());
  const shot=n=>p.screenshot({path:path.join(OUT,`${tag}-${n}.png`)});
  const wait=async(fn,what,arg)=>{try{await p.waitForFunction(fn,arg,{timeout:30000});}catch(e){console.log('FAILED',tag,what,JSON.stringify(await snap()).slice(0,1500),errors);await shot('failed');throw e;}};
  const idle=()=>wait(()=>{const s=window.__templeDebug.snapshot();return !s.busy&&!s.roulette&&!s.orbs&&!s.hero.moving;},'idle');
  const tap=async(id,times=1)=>{const s=await snap();const q=s.targets[id].screen;const vw=p.viewportSize();
    const inside=q.x>8&&q.x<vw.width-8&&q.y>60&&q.y<vw.height-8;console.log(tag,'tap',id,Math.round(q.x),Math.round(q.y),inside?'on-screen':'OFF-SCREEN');assert(inside,id+' off-screen');
    for(let i=0;i<times;i++){await p.mouse.click(q.x,q.y);await p.waitForTimeout(60);}};
  const closeStore=async(tag)=>{await p.waitForSelector('.store-mock.open .store-close',{timeout:15000});const r=await snap();if(tag)console.log('store',tag,JSON.stringify(r.redirect));await p.waitForTimeout(350);await p.click('.store-mock .store-close');};
  const storeCheck=async(name)=>{await p.waitForSelector('.store-mock.open .store-close',{timeout:15000});await p.waitForTimeout(400);const r=(await snap()).redirect;const vw=p.viewportSize();
    console.log(tag,'store',name,'target top/bottom',Math.round(r.targetTop),Math.round(r.target.y),'of',vw.height,'paused',r.paused);assert(r.paused&&r.mockOpen);assert(r.target.y<vw.height*0.36,'target above sheet');await shot('store-'+name);
    // нажатия по сцене над шторкой ничего не запускают
    await p.mouse.click(vw.width/2,vw.height*0.2);await p.waitForTimeout(200);await p.click('.store-mock .store-close');};
  await p.goto(base+'/?checkpoint=second-heroine');await wait(()=>window.__ready,'load');await p.waitForTimeout(400);
  assert.equal((await snap()).power,485);
  await tap('heroine-2',3);
  await p.waitForTimeout(1500);await shot('heroine2-power');
  await idle();await p.waitForTimeout(700);
  assert.equal((await snap()).power,530,'heroine +45 once');
  await shot('after-heroine2');
  await tap('enemy-515',2);await idle();assert.equal((await snap()).power,1045);
  await tap('key');await storeCheck('chest');await wait(()=>window.__templeDebug.snapshot().roulette?.phase==='choosing','super roulette');
  if(rotate){await p.setViewportSize({width:H,height:W});await p.waitForTimeout(500);}
  const c=(await snap()).roulette.cards[card];await p.mouse.click(c.x,c.y);await idle();
  assert.equal((await snap()).power,1080);const hero0=(await snap()).hero;console.log(tag,'hero after loot',Math.round(hero0.x),Math.round(hero0.y));
  await shot('legendary');
  // Охранники: подход заметными шагами, затем общий удар; кадры по дороге.
  await tap('guard-268',2);const trail=[];let struck=false;
  for(let i=0;i<80;i++){const s=await snap();trail.push([Math.round(s.hero.x),Math.round(s.hero.y),s.hero.anim]);
    if(!struck&&!s.hero.moving&&i>2){struck=true;await p.waitForTimeout(250);await shot('guards-strike');}
    if(s.defeated.includes('guard-256')&&!s.busy)break;await p.waitForTimeout(30);}
  await idle();const s1=await snap();
  const pts=[[hero0.x,hero0.y],...trail];const walked=pts.reduce((a,t,i)=>i?a+Math.hypot(t[0]-pts[i-1][0],t[1]-pts[i-1][1]):0,0);
  console.log(tag,'walked to guards',Math.round(walked),'px; path',JSON.stringify(trail.filter((t,i)=>i%3===0).map(t=>t.slice(0,2))));
  assert(s1.defeated.includes('guard-256')&&s1.defeated.includes('guard-268'));assert.equal(s1.power,1667);assert(walked>120,'visible walk');
  await shot('after-guards');
  if(rotate){await p.setViewportSize({width:W,height:H});await p.waitForTimeout(400);}
  await tap('boss-1666',2);await storeCheck('boss');
  // Удары по боссу настоящими нажатиями: каждое — следующий удар; после последнего — ответный удар босса, затем нажатие запускает решающий замах и End Card.
  for(let i=0;i<8;i++){await wait(()=>!window.__templeDebug.game.busy||window.__templeDebug.game.bossPhase==='end-card','boss hit');if(await p.evaluate(()=>window.__templeDebug.game.bossPhase==='end-card'))break;await tap('boss-1666',2);await p.waitForTimeout(120);}
  await wait(()=>window.__templeDebug.game.bossPhase==='end-card','boss end card');console.log(tag,'ударов по боссу',await p.evaluate(()=>window.__templeDebug.game.state.bossHits));
  assert(!(await snap()).defeated.includes('boss-1666'));await wait(()=>window.__templeDebug.game.packshot?.root.alpha>.98,'end card');await shot('end-card');
  assert.equal((await snap()).power,1667);assert.equal(await p.locator('.store-mock').count(),0);assert.deepEqual(errors,[]);console.log('COMPLETE',tag);await p.close();}
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
