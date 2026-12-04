// Dev tool: settings dialog, restart, rotation mid-move, blocked storage.
const {chromium}=require('playwright-core');
(async()=>{const base=process.argv[2];const out=process.argv[3];
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];const L=(...a)=>console.log(a.join(' '));
async function page(vp,init){const ctx=await b.newContext({viewport:vp});if(init)await ctx.addInitScript(init);const p=await ctx.newPage();
 p.on('pageerror',e=>errors.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errors.push('console '+m.text())});
 await p.goto(base);await p.waitForFunction(()=>window.__ready,null,{timeout:30000});return p;}
const snap=p=>p.evaluate(()=>{if(window.__templeError)throw new Error('LOAD ERROR '+window.__templeError);return window.__templeDebug.snapshot();});
// 1. settings dialog
let p=await page({width:375,height:812});
await p.click('#settings-button');await p.waitForTimeout(200);
L('dialog open',await p.evaluate(()=>document.getElementById('settings').open),'paused',(await snap(p)).paused);
await p.screenshot({path:out+'/ui-settings-portrait.png'});
const r=await p.$('input[data-path="timing.moveSpeed"]');await r.focus();for(let i=0;i<5;i++)await p.keyboard.press('ArrowRight');
L('speed after keys',(await snap(p)).moveSpeed,'stored',await p.evaluate(()=>localStorage.getItem('hidden-temple:settings:v2')));
// close by backdrop click (outside dialog) - must not trigger game action
await p.mouse.click(5,800);await p.waitForTimeout(150);let s=await snap(p);
L('closed by backdrop',!(await p.evaluate(()=>document.getElementById('settings').open)),'hero moving',s.hero.moving,'busy',s.busy,'focus',await p.evaluate(()=>document.activeElement.id));
// Escape close
await p.click('#settings-button');await p.waitForTimeout(100);await p.keyboard.press('Escape');await p.waitForTimeout(100);
L('closed by escape',!(await p.evaluate(()=>document.getElementById('settings').open)),'paused',(await snap(p)).paused);
// reload keeps settings
await p.reload();await p.waitForFunction(()=>window.__ready);L('speed after reload',(await snap(p)).moveSpeed);
// reset
await p.click('#settings-button');await p.click('#settings-reset');L('speed after reset',(await snap(p)).moveSpeed);await p.keyboard.press('Escape');await p.waitForTimeout(500);
// 2. rotation mid-move + restart
s=await snap(p);await p.mouse.click(s.targets['goblin-1'].screen.x,s.targets['goblin-1'].screen.y);await p.waitForTimeout(400);L('moving before rotate',(await snap(p)).hero.moving);
await p.setViewportSize({width:812,height:375});await p.waitForTimeout(1800);s=await snap(p);
L('after rotate mid-move: defeated',s.defeated,'power',s.power);await p.screenshot({path:out+'/ui-rotated.png'});
await p.setViewportSize({width:375,height:812});await p.waitForTimeout(300);
const vis=await p.evaluate(()=>({scrollW:document.documentElement.scrollWidth,scrollH:document.documentElement.scrollHeight,iw:innerWidth,ih:innerHeight}));L('no scroll',JSON.stringify(vis));
await p.click('#restart-button');await p.waitForTimeout(300);s=await snap(p);L('after restart power',s.power,'defeated',s.defeated,'speed (settings kept)',s.moveSpeed);
// 3. corrupted + blocked storage
p=await page({width:375,height:812},()=>{localStorage.setItem('hidden-temple:settings:v2','{"timing.moveSpeed":"abc","timing.attackDuration":99}')});
s=await snap(p);L('corrupted values -> speed',s.moveSpeed,'attack',await p.evaluate(()=>document.querySelector('input[data-path="timing.attackDuration"]').value));
p=await page({width:375,height:812},()=>{const f=()=>{throw new Error('blocked')};Object.defineProperty(window,'localStorage',{get:f});});
s=await snap(p);L('blocked storage power',s.power);await p.click('#settings-button');const inp=await p.$('input[data-path="timing.moveSpeed"]');await inp.focus();await p.keyboard.press('ArrowRight');
L('error shown',await p.evaluate(()=>!document.getElementById('settings-error').hidden));
await p.setViewportSize({width:320,height:480});await p.screenshot({path:out+'/ui-settings-small.png'});
console.log(errors.length?errors.join('\n'):'no errors');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
