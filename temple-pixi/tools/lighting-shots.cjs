// Dev tool: кадры «до/после» подсветки зачистки при одинаковом положении камеры.
// Usage: node tools/lighting-shots.cjs [out-folder] [prefix]
// Камера фиксируется на точке мира; «до» — начало попытки, «после» — все участки зачищены мгновенно.
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');
const OUT=process.argv[2]||path.join(__dirname,'out');const PREFIX=process.argv[3]||'light';fs.mkdirSync(OUT,{recursive:true});
const VIEWS=[['stairs',960,1720,1.15],['fork',640,1440,1.15],['corridor',1120,1130,1.15],['final',1720,1460,0.9],['deck-end',1440,1040,1.15]];
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(Number(String(d).trim()))));
b=await chromium.launch({channel:'chrome',headless:true});const p=await b.newPage({viewport:{width:900,height:620}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+port+'/');await p.waitForFunction(()=>window.__ready,null,{timeout:30000});await p.waitForTimeout(500);
// Убираем персонажей и подсказки, чтобы были видны только камень и края масок.
await p.evaluate(()=>{const g=window.__templeDebug.game;g.__hideActors=()=>{g.actors.visible=false;g.groundFx.visible=false;g.airFx.visible=false;g.screen.visible=false;};
  g.updateCamera=function(){const w=this.app.screen.width,h=this.app.screen.height;const f=window.__fixCam;if(!f)return;this.zoom=f[2];this.world.scale.set(f[2]);this.world.position.set(Math.round(w/2-f[0]*f[2]),Math.round(h/2-f[1]*f[2]));};});
for(const state of ['before','after']){
  if(state==='after')await p.evaluate(()=>{const g=window.__templeDebug.game;for(const z of g.zones)g.clearZone(z.cfg.id,true);});
  for(const [name,x,y,z] of VIEWS){await p.evaluate(([x,y,z])=>{window.__fixCam=[x,y,z];const g=window.__templeDebug.game;g.__hideActors();g.updateCamera(0);},[x,y,z]);await p.waitForTimeout(150);
    await p.screenshot({path:path.join(OUT,`${PREFIX}-${name}-${state}.png`)});}}
console.log('errors',JSON.stringify(errors));
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
