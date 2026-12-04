// Dev tool: play the fragment in a real browser and save screenshots.
// Usage: node flow.cjs <baseUrl> <w> <h> <choice 0|1> <outPrefix>
const {chromium}=require('playwright-core');
(async()=>{
const [base,w,h,choice,prefix]=process.argv.slice(2);
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
const ctx=await b.newContext({viewport:{width:+w,height:+h},hasTouch:true,isMobile:+w<+h});
const p=await ctx.newPage();
const errors=[];p.on('pageerror',e=>errors.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errors.push('console '+m.text())});
p.on('requestfailed',r=>errors.push('REQFAIL '+r.url()));p.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status()+' '+r.url())});
await p.goto(base);await p.waitForFunction(()=>window.__ready,null,{timeout:30000});
const snap=()=>p.evaluate(()=>window.__templeDebug.snapshot());
const shot=n=>p.screenshot({path:`${prefix}-${n}.png`});
const tap=async(x,y)=>{await p.mouse.click(x,y)};
const log=[];const L=(...a)=>{log.push(a.join(' '));};
await p.waitForTimeout(1500);let s=await snap();L('start',JSON.stringify({power:s.power,hint:s.hint,zoom:s.zoom,slots:s.slots}));await shot('01-start');
// tap chest first: locked, must not open
await tap(s.targets['chest-1'].screen.x,s.targets['chest-1'].screen.y);await p.waitForTimeout(400);s=await snap();L('chest-early opened=',s.opened.length,'busy=',s.busy,'hint=',s.hint.visible);
// tap goblin
const t0=Date.now();await tap(s.targets['goblin-1'].screen.x,s.targets['goblin-1'].screen.y);
await tap(s.targets['goblin-1'].screen.x,s.targets['goblin-1'].screen.y);// duplicate tap
let walked=null;for(let i=0;i<60;i++){await p.waitForTimeout(50);s=await snap();if(!s.hero.moving&&walked===null&&i>2){walked=Date.now()-t0;}if(s.defeated.length)break;}
L('walk+hit ms',Date.now()-t0,'power after defeat',s.power,'shown',s.shownPower);await p.waitForTimeout(250);await shot('02-hit');
await p.waitForTimeout(1300);s=await snap();L('after orbs power',s.power,'shown',s.shownPower,'cleared',s.cleared,'orbs',s.orbs);await shot('03-cleared');
// chest
await tap(s.targets['chest-1'].screen.x,s.targets['chest-1'].screen.y);
for(let i=0;i<80;i++){await p.waitForTimeout(50);s=await snap();if(s.roulette)break;}
await p.waitForTimeout(250);s=await snap();L('roulette spin',JSON.stringify(s.roulette),'power',s.power);await shot('04-spin');
await p.waitForFunction(()=>window.__templeDebug.snapshot().roulette?.phase==='choosing');
s=await snap();L('roulette choices',JSON.stringify(s.roulette),'power',s.power);await shot('04-roulette');
// tapping the scene behind should do nothing
await tap(10,+h-10);await p.waitForTimeout(100);s=await snap();L('after background tap roulette still',!!s.roulette);
const c=s.roulette.cards[+choice];await tap(c.x,c.y);await tap(c.x,c.y);
await p.waitForTimeout(750);await shot('05-reward');await p.waitForTimeout(200);await shot('05b-joy');await p.waitForTimeout(250);await shot('05c-joy');
await p.waitForTimeout(1500);s=await snap();L('final',JSON.stringify({power:s.power,shown:s.shownPower,rewards:s.rewards,equipment:s.equipment,tier:s.defenseTier,speed:s.moveSpeed,slots:s.slots,busy:s.busy}));await shot('06-final');
// walking speed test on cleared ground: walk fixed distance
const hx=s.hero.screen.x,hy=s.hero.screen.y;const dist=-120;
const t1=Date.now();await tap(hx+dist,hy+5);for(let i=0;i<100;i++){await p.waitForTimeout(20);s=await snap();if(!s.hero.moving&&i>1)break;}L('walk 120px ms',Date.now()-t1,'speed',s.moveSpeed);
console.log(log.join('\n'));console.log(errors.length?errors.join('\n'):'no errors');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
