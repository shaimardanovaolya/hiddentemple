// Dev tool (обновление 7, 6 декабря 2026): обводит нынешнюю подсветку каждого участка (контур ∩ маска камня)
// точными контурами zones[i].light тем же кодом, что кнопка редактора (ZoneLight.trace в src/zone-light.js).
// Результат — tools/out/zone-light.json; переносится в data/level.json патчем tools/patch-light7.cjs.
// Usage: node tools/trace-zone-light.cjs && node tools/format-level.cjs data/level.json tools/patch-light7.cjs
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));b=await chromium.launch({channel:'chrome',headless:true});
const p=await b.newPage({viewport:{width:390,height:844}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto(`http://127.0.0.1:${port}/`);await p.waitForFunction(()=>window.__ready);
const res=await p.evaluate(()=>{const g=window.__templeDebug.game;const {stone}=g.zoneSources();const out={};
 for(const z of g.data.zones){if(z.alwaysLit)continue;out[z.id]=window.ZoneLight.trace(z.lightPolygon||z.polygon,stone);}return out;});
fs.mkdirSync(path.join(__dirname,'out'),{recursive:true});fs.writeFileSync(path.join(__dirname,'out','zone-light.json'),JSON.stringify(res));
for(const [id,c] of Object.entries(res))console.log(id,'кусков',c.length,'вершин',c.reduce((a,x)=>a+x.length,0));
if(errors.length)throw new Error(errors.join('\n'));
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
