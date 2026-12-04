// Dev tool: FPS по фазам игры (покой, движение, атака, рулетка, шарики, верхняя зона, атаки мечей).
// Usage: node perf.cjs <baseUrl> <gpu|gpu-headed|swiftshader> <w> <h> [dpr]
// gpu — headless Chrome с видеокартой; gpu-headed — обычное окно Chrome (видеокарта, вертикальная синхронизация);
// swiftshader — программная отрисовка, как в автотестах маршрута.
const {chromium}=require('playwright-core');
const [base,mode,W,H,dpr]=process.argv.slice(2);
const launch={swiftshader:{headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']},gpu:{headless:true,args:[]},'gpu-headed':{headless:false,args:[]}}[mode];
(async()=>{
const b=await chromium.launch({channel:'chrome',...launch});
const ctx=await b.newContext({viewport:{width:+W,height:+H},deviceScaleFactor:+dpr||1});
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{try{localStorage.clear()}catch(e){}});
await p.goto(base+'/');await p.waitForFunction(()=>window.__templeDebug||window.__templeError,null,{timeout:30000});
const info=await p.evaluate(()=>{const g=window.__templeDebug.game;const gl=g.app.renderer.gl;const e=gl.getExtension('WEBGL_debug_renderer_info');
  return {renderer:e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'?',canvas:[g.app.canvas.width,g.app.canvas.height],resolution:g.app.renderer.resolution};});
// Запись кадров: фаза определяется по состоянию игры, время расчёта и отрисовки — по обёрткам.
await p.evaluate(()=>{const g=window.__templeDebug.game;const R=window.__perf={frames:[],phase:null,forced:null,upd:0,ren:0};
  const u=g.update.bind(g);g.update=(dt)=>{const t=performance.now();u(dt);R.upd+=performance.now()-t;};
  const r=g.app.renderer.render.bind(g.app.renderer);g.app.renderer.render=(...a)=>{const t=performance.now();r(...a);R.ren+=performance.now()-t;};
  const phase=()=>{if(R.forced)return R.forced;if(g.roulette)return 'рулетка';const a=g.hero.spine.state.getCurrent(0)?.animation?.name||'';
    if(/attack/.test(a))return 'атака';if(g.hero.move)return 'движение';if(g.orbs.length)return 'шарики';return 'покой';};
  let last=performance.now();const loop=(t)=>{R.frames.push({ph:phase(),dt:t-last,upd:R.upd,ren:R.ren});R.upd=0;R.ren=0;last=t;requestAnimationFrame(loop);};requestAnimationFrame(loop);});
const snap=()=>p.evaluate(()=>window.__templeDebug.snapshot());
let stage='старт';const until=async(fn,ms=60000)=>{const t=Date.now();while(Date.now()-t<ms){const s=await snap();if(fn(s))return s;await p.waitForTimeout(50);}const s=await snap();throw new Error('timeout на шаге «'+stage+'» power '+s.power+' busy '+s.busy+' hero '+JSON.stringify(s.hero.screen)+' targets '+JSON.stringify(Object.fromEntries(Object.entries(s.targets).map(([k,v])=>[k,v.screen]))));};
const tap=async(id)=>{const s=await snap();const q=s.targets[id].screen;await p.mouse.click(q.x,q.y);};
const force=(name)=>p.evaluate((n)=>{window.__perf.forced=n;},name);
await p.waitForTimeout(3000);
stage='гоблин 1';await tap('goblin-1');await until(s=>s.power===3&&s.orbs===0&&!s.busy);
stage='сундук';await tap('chest-1');await until(s=>s.roulette&&s.roulette.phase==='choosing');await p.waitForTimeout(1500);
let s=await snap();await p.mouse.click(s.roulette.cards[1].x,s.roulette.cards[1].y);await until(s=>!s.roulette&&!s.busy&&s.orbs===0);
// Верхняя зона: героя переносим к врагу 50 с состоянием после героини (только для замера).
const setup=async(weapon)=>p.evaluate((w)=>{const g=window.__templeDebug.game;const st=g.state;
  for(const id of ['goblin-1','enemy-3','goblin-5','enemy-10','enemy-50'])if(!st.defeated.has(id)){const e=g.enemies.find(e=>e.cfg.id===id);e.alive=false;e.spine.visible=false;e.label.visible=false;st.defeated.add(id);}
  st.freed.add('cage-1');const hr=g.heroines[0];hr.freed=true;hr.cage.visible=false;hr.help.visible=false;hr.following=true;hr.x=980;hr.y=1200;
  st.enchanted=hr.cfg.gift;st.equipped.weapon=w;if(w)st.items.add(w);st.power=200;g.applyLook();
  const n=g.nav.nodes['east-plaza'];g.hero.x=n.x;g.hero.y=n.y;g.hero.trail=[{x:n.x,y:n.y}];g.placeHero();g.snapCamera=true;},weapon);
await setup(null);await force('покой, верхняя зона');await p.waitForTimeout(3000);await force(null);
stage='клинки';await setup('sword-dmg');await p.waitForTimeout(300);await p.evaluate(()=>{const g=window.__templeDebug.game;g.busy=false;g.goAttack(g.enemies.find(e=>e.cfg.id==='goblin-72'));});await force('атака: три клинка');await until(s=>s.defeated.includes('goblin-72')&&!s.busy&&s.orbs===0);await force(null);
stage='ошмётки';await setup('sword-speed');await p.waitForTimeout(300);await p.evaluate(()=>{const g=window.__templeDebug.game;g.busy=false;g.goAttack(g.enemies.find(e=>e.cfg.id==='goblin-176'));});await force('атака: ошмётки');await until(s=>s.defeated.includes('goblin-176')&&!s.busy&&s.orbs===0&&s.fx.chunksAlive===0);await force(null);
const frames=await p.evaluate(()=>window.__perf.frames);
const by={};for(const f of frames.slice(5)){(by[f.ph]=by[f.ph]||[]).push(f);}
console.log(`${mode} ${W}x${H} dpr${dpr||1} | ${info.renderer} | canvas ${info.canvas.join('x')} res ${info.resolution}`);
for(const [ph,fs] of Object.entries(by)){const dts=fs.map(f=>f.dt).sort((a,b)=>a-b);const sum=dts.reduce((a,b)=>a+b,0);
  const p95=dts[Math.floor(dts.length*0.95)];const upd=fs.reduce((a,f)=>a+f.upd,0)/fs.length;const ren=fs.reduce((a,f)=>a+f.ren,0)/fs.length;
  console.log(`  ${ph.padEnd(22)} FPS ${(1000*fs.length/sum).toFixed(1).padStart(5)}  кадр p95 ${p95.toFixed(1).padStart(6)} мс  расчёт ${upd.toFixed(2)} мс  отрисовка(CPU) ${ren.toFixed(2)} мс  кадров ${fs.length}`);}
if(errs.length)console.log('ERRORS',errs.join('\n'));
await b.close();})().catch(e=>{console.log('CRASH',e.message);process.exit(2);});
