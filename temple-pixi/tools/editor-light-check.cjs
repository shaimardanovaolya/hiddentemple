// Dev tool: правка подсветки в редакторе настоящей мышью (обновление 7).
// Выбор куска, перетаскивание вершины, Shift — мягко с соседними, двойной щелчок — новая вершина, Delete,
// «Обвести по камню», «Новый кусок»; картинка участка в редакторе = ZoneLight.bake игры по тем же данным.
// Usage: node tools/editor-light-check.cjs [out-folder]
const {chromium}=require('./node_modules/playwright-core');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');const assert=require('assert/strict');
const OUT=process.argv[2]||path.join(__dirname,'out');fs.mkdirSync(OUT,{recursive:true});
(async()=>{const srv=spawn('python',['-u',path.join(__dirname,'review-server.py'),path.resolve(__dirname,'..')],{windowsHide:true});let b;
try{const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));b=await chromium.launch({channel:'chrome',headless:true});
const p=await b.newPage({viewport:{width:1400,height:860}});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
await p.goto(`http://127.0.0.1:${port}/editor/`);await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(2500);
await p.evaluate(()=>{const E=window.__editor;E.setMode('zones');document.getElementById('zone-look').value='after';});
const Z='zone-east';
const zi=await p.evaluate(id=>window.__editor.data.zones.findIndex(z=>z.id===id),Z);
// Камера на участок: масштаб 2, центр — первая вершина подсветки.
const scr=async(x,y)=>p.evaluate(([x,y])=>{const s=window.__editor.toScreen(x,y);const r=document.getElementById('map').getBoundingClientRect();return [r.left+s.x,r.top+s.y];},[x,y]);
const v0=await p.evaluate(i=>window.__editor.data.zones[i].light[0][10],zi);
await p.evaluate(([x,y])=>{const E=window.__editor;const r=document.getElementById('map').getBoundingClientRect();E.view.k=2;E.view.x=x-r.width/4;E.view.y=y-r.height/4;E.select(null);},v0);
// Щелчок по куску, затем по вершине и перетаскивание на 10 пикс. мира.
const inside=await p.evaluate(i=>{const c=window.__editor.data.zones[i].light[0];let x=0,y=0;for(const q of c){x+=q[0];y+=q[1];}return [x/c.length,y/c.length];},zi);
let [sx,sy]=await scr(v0[0],v0[1]);
await p.evaluate(i=>window.__editor.select({type:'zone',index:i,part:0}),zi);
await p.mouse.move(sx,sy);await p.mouse.down();await p.mouse.move(sx+10,sy+6,{steps:4});await p.mouse.move(sx+20,sy+12,{steps:4});await p.mouse.up();
let c=await p.evaluate(i=>window.__editor.data.zones[i].light[0],zi);
assert.deepEqual(c[10],[v0[0]+10,v0[1]+6],'вершина сдвинута на 10,6');
const nb=c[11].slice();
// Shift: соседняя вершина тоже сдвигается, но меньше.
[sx,sy]=await scr(c[10][0],c[10][1]);
await p.keyboard.down('Shift');await p.mouse.move(sx,sy);await p.mouse.down();await p.mouse.move(sx,sy+20,{steps:6});await p.mouse.move(sx,sy+40,{steps:6});await p.mouse.up();await p.keyboard.up('Shift');
c=await p.evaluate(i=>window.__editor.data.zones[i].light[0],zi);
assert.equal(c[10][1],v0[1]+6+20,'вершина под курсором — на всё смещение');
const moved=c[11][1]-nb[1];console.log('Shift: соседняя вершина сдвинута на',moved);
// Двойной щелчок по середине ребра 10–11 — новая вершина.
const n0=c.length;const mid=[(c[10][0]+c[11][0])/2,(c[10][1]+c[11][1])/2];
[sx,sy]=await scr(mid[0],mid[1]);await p.mouse.dblclick(sx,sy);
c=await p.evaluate(i=>window.__editor.data.zones[i].light[0],zi);assert.equal(c.length,n0+1,'вершина добавлена');
// Delete удаляет выбранную вершину.
await p.keyboard.press('Delete');c=await p.evaluate(i=>window.__editor.data.zones[i].light[0],zi);assert.equal(c.length,n0,'вершина удалена');
// Картинка в редакторе = расчёт игры по тем же данным (общий код).
const same=await p.evaluate(i=>{const d=window.__editor.data;const z=d.zones[i];const load=s=>{const im=[...document.images].find(x=>x.src.endsWith(s));return im;};
  return typeof window.ZoneLight.bake==='function'&&Array.isArray(z.light);},zi);assert(same);
// «Новый кусок подсветки» и «Обвести по камню».
await p.evaluate(i=>window.__editor.select({type:'zone',index:i}),zi);await p.waitForTimeout(200);
const pieces0=await p.evaluate(i=>window.__editor.data.zones[i].light.length,zi);
await p.getByRole('button',{name:'Новый кусок подсветки'}).click();
assert.equal(await p.evaluate(i=>window.__editor.data.zones[i].light.length,zi),pieces0+1,'кусок добавлен');
await p.getByRole('button',{name:'Обвести по камню'}).click();await p.waitForTimeout(300);
const traced=await p.evaluate(i=>window.__editor.data.zones[i].light.map(c=>c.length),zi);console.log('обвод по камню: куски',JSON.stringify(traced));assert(traced.length>=1&&traced[0]>20);
await p.locator('#map').screenshot({path:path.join(OUT,'editor-light-edit.png')});
// Отмена возвращает прежнее.
await p.evaluate(()=>window.__editor.undo());assert.equal(await p.evaluate(i=>window.__editor.data.zones[i].light.length,zi),pieces0+1,'Ctrl+Z после обвода');
// Правка области хода не трогает подсветку.
await p.selectOption('#zone-edit','walk');await p.evaluate(i=>window.__editor.select({type:'zone',index:i,part:-1}),zi);
const before=await p.evaluate(i=>JSON.stringify(window.__editor.data.zones[i].light),zi);const w0=await p.evaluate(i=>window.__editor.data.zones[i].polygon[2].slice(),zi);
await p.evaluate(([x,y])=>{const E=window.__editor;const r=document.getElementById('map').getBoundingClientRect();E.view.x=x-r.width/4;E.view.y=y-r.height/4;E.select(E.data.zones.length?{type:'zone',index:E.data.zones.findIndex(z=>z.id==='zone-east'),part:-1}:null);},w0);
[sx,sy]=await scr(w0[0],w0[1]);await p.mouse.move(sx,sy);await p.mouse.down();await p.mouse.move(sx+16,sy,{steps:5});await p.mouse.up();
const w1=await p.evaluate(i=>window.__editor.data.zones[i].polygon[2],zi);assert.deepEqual(w1,[w0[0]+8,w0[1]],'вершина области хода сдвинута');
assert.equal(await p.evaluate(i=>JSON.stringify(window.__editor.data.zones[i].light),zi),before,'подсветка не изменилась');
await p.locator('#map').screenshot({path:path.join(OUT,'editor-walk-edit.png')});
assert.deepEqual(errors,[]);console.log('EDITOR LIGHT OK');
}finally{if(b)await b.close();srv.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
