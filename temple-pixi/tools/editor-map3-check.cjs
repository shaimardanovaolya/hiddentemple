// Dev tool: редактор — подсветка участков как в игре и перенос старого варианта (мост, прежние контуры, храм со сдвигом) кнопкой
// «Обновить карту и сцену к боссу». Usage: node tools/editor-map3-check.cjs <old-level.json> [out-folder]
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');const assert=require('assert/strict');
const OLD=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));const OUT=process.argv[3]||path.join(__dirname,'out');fs.mkdirSync(OUT,{recursive:true});
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(Number(String(d).trim()))));const base=`http://127.0.0.1:${port}`;
b=await chromium.launch({channel:'chrome',headless:true});const p=await b.newPage({viewport:{width:1400,height:860}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
// Старый вариант пользователя: прежние данные + своя правка (сила 152 → 153), чтобы проверить сохранение.
OLD.enemies.find(e=>e.id==='enemy-152').power=153;
await p.goto(base+'/editor/');await p.evaluate((d)=>localStorage.setItem('hidden-temple:editor:v1',JSON.stringify({current:{name:'Мой вариант',data:d},variants:{}})),OLD);
await p.reload();await p.waitForTimeout(2500);
const vis=await p.evaluate(()=>!document.getElementById('map-update').hidden);assert(vis,'кнопка обновления карты видна');
await p.click('#map-update');await p.waitForTimeout(800);
const st=await p.evaluate(()=>JSON.parse(localStorage.getItem('hidden-temple:editor:v1')));const d=st.current.data;
assert(!d.world.tiles.some(t=>t.id==='boss-water-bridge'),'накладки моста нет');
assert(!d.nav.nodes['boss-bridge-entry']&&!d.nav.edges.some(e=>/boss-bridge/.test(e[0]+e[1])),'узлов моста нет');
assert(d.world.stoneMask&&d.zoneLook,'маска камня и вид подсветки перенесены');
assert.equal(d.enemies.find(e=>e.id==='enemy-152').power,153,'правка пользователя сохранена');
fs.writeFileSync(path.join(OUT,'migrated-level.json'),JSON.stringify(d));assert.equal(d.world.mapRevision,10);assert.equal(d.bossFight.finalStrike.endCardAt,1.72);assert(d.bossFight&&d.bossFight.hits.length===3&&d.bossFight.finalStrike&&!d.bossFight.bar&&d.packshot.style==="strike"&&d.packshot.ctaText==="Play now","бой с боссом и End Card перенесены");assert(d.zones.filter(z=>!z.alwaysLit).every(z=>Array.isArray(z.light)&&z.light.length&&!z.lightPolygon),"подсветка — точные контуры");assert(!d.enemies.some(e=>e.id==='goblin-72')&&!d.zones.some(z=>z.id==='zone-corridor'),'гоблин 72 и его участок убраны');assert(!d.nav.edges.some(e=>e[2]&&e[2].blockedBy==='goblin-72'),'проход 72 открыт');assert(!d.hintOrder.includes('goblin-72')&&d.hintOrder.indexOf('enemy-42')<d.hintOrder.indexOf('goblin-176'),'42 до 176');assert(!d.enemies.some(e=>(e.requires||[]).length),'без «Доступен после» у врагов');assert(d.world.tiles.some(t=>t.id==='temple')&&d.world.tiles.some(t=>t.id==='shore')&&!d.world.tiles.some(t=>t.id==='final'||t.id==='boss-approach-additions'),'фон по сетке 2×2');assert.equal(d.world.width,2800);assert.deepEqual([d.enemies.find(e=>e.id==='boss-1666').x,d.chests.find(c=>c.id==='chest-final').x],[2065,1952],'финальная сцена перенесена');assert(Object.keys(st.variants).some(k=>/До обновления карты/.test(k)),'резервный вариант');
// Вид участков в редакторе: до / после.
await p.evaluate(()=>{document.getElementById('show-nav').checked=false;});
for(const look of ['before','after']){await p.selectOption('#zone-look',look);await p.waitForTimeout(600);await p.locator('#map').screenshot({path:path.join(OUT,`editor-zones-${look}.png`)});}
const rep=await p.evaluate(()=>window.__editorValidate?window.__editorValidate():null);
console.log('editor map3 OK; errors',JSON.stringify(errors));assert.deepEqual(errors,[]);
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
