// Dev tool: overview of the world with ?debug overlay. Usage: node overview.cjs <baseUrl> <out.png> [x y w h]
const {chromium}=require('playwright-core');
(async()=>{const [base,out,x,y,w,h]=process.argv.slice(2);
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1000,height:1000}});
const logs=[];p.on('pageerror',e=>logs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')logs.push(m.text())});
await p.goto(base+'/?debug');await p.waitForFunction(()=>window.__ready,null,{timeout:30000});
await p.evaluate(([x,y,w,h])=>{const g=window.__templeDebug.game;g.updateCamera=()=>{};g.updateLabels=()=>{};
const z=1000/Math.max(w,h);g.world.scale.set(z);g.world.position.set(-x*z,-y*z);g.screen.visible=false;},[+x||0,+y||0,+w||1400,+h||1400]);
await p.waitForTimeout(400);await p.screenshot({path:out});console.log(logs.join('\n')||'ok');await b.close();})();
