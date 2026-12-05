// Dev tool: кадры финальной сцены при фиксированной камере (общая композиция).
// Usage: node tools/final-shots.cjs [out-folder] [checkpoint=helmet] [W=1280] [H=720] [cx,cy,zoom | auto — игровая камера]
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');
const OUT=process.argv[2]||path.join(__dirname,'out');const CP=process.argv[3]||'helmet';const W=+(process.argv[4]||1280),H=+(process.argv[5]||720);
const cam=(process.argv[6]==='auto'?'0,0,1':(process.argv[6]||'1765,1440,0.95')).split(',').map(Number);fs.mkdirSync(OUT,{recursive:true});
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(Number(String(d).trim()))));
b=await chromium.launch({channel:'chrome',headless:true});const p=await b.newPage({viewport:{width:W,height:H}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto(`http://127.0.0.1:${port}/?checkpoint=${CP}`);await p.waitForFunction(()=>window.__ready,null,{timeout:30000});await p.waitForTimeout(1200);
if(process.argv[6]!=='auto')await p.evaluate((f)=>{const g=window.__templeDebug.game;g.updateCamera=function(){const w=this.app.screen.width,h=this.app.screen.height;this.zoom=f[2];this.world.scale.set(f[2]);this.world.position.set(Math.round(w/2-f[0]*f[2]),Math.round(h/2-f[1]*f[2]));};g.updateCamera();},cam);
await p.waitForTimeout(400);const f=path.join(OUT,`final-${CP}-${W}x${H}.png`);await p.screenshot({path:f});console.log(f,'errors',JSON.stringify(errors));
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
