// Development only. Exercises the game's real Matter engine and controller without a browser.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const R=require('./rules.js');
const bundle=fs.readFileSync(__dirname+'/lib/phaser.min.js','utf8');
const physicsContext={module:{exports:{}},exports:{},console,performance,Date,Math,setTimeout,clearTimeout};
vm.createContext(physicsContext);
vm.runInContext(bundle.replace(/i\(85454\)(?=\}\)\(\)\)\);?$)/,'i'),physicsContext);
const M=physicsContext.module.exports(19933);
const elements=new Map();
const el=id=>{if(!elements.has(id))elements.set(id,{hidden:false,textContent:'',addEventListener(){},getBoundingClientRect:()=>({top:700,bottom:160}),replaceChildren(){},append(){},focus(){},close(){},showModal(){}});return elements.get(id);};
const saved=new Map();
const context={PandaRules:R,Phaser:{Scene:class{},Physics:{Matter:{Matter:M}}},document:{getElementById:el,hidden:false,addEventListener(){},querySelector:()=>el('controls')},window:{addEventListener(){}},localStorage:{getItem:()=>null,setItem:(key,value)=>saved.set(key,value)},performance,console:{...console,debug(){}},Math,Date,Number,JSON};
vm.createContext(context);
let source=fs.readFileSync(__dirname+'/game.js','utf8');source=source.slice(0,source.indexOf('  const game=new Phaser.Game'))+'globalThis.TestScene=PandaScene;})();';vm.runInContext(source,context);
function create(index){const s=new context.TestScene();s.line={clear(){}};s.layout=()=>{};s.renderWorld=()=>{};s.loadLevel(index);s.canCut=()=>!s.busy&&!s.walking&&!s.outcome&&s.remaining>0;s.paused=false;return s;}
function settle(s){for(let f=0;f<400&&s.busy&&!s.outcome;f++)s.step();assert.equal(s.outcome,null,`settling failed: ${s.level.name}`);assert.equal(s.busy,false);}
function walk(s){s.startWalk();for(let f=0;f<1800&&!s.outcome;f++)s.step();return s.outcome;}
if(require.main===module){
  let successes=0;
  for(let repeat=0;repeat<10;repeat++)for(let index=0;index<R.LEVELS.length;index++){
    const s=create(index);for(const [a,b] of R.LEVELS[index].cuts){assert(s.performCut(a,b),`cut rejected ${index+1}`);settle(s);}
    assert.equal(walk(s),'win',`level ${index+1}, repeat ${repeat+1}`);successes++;
  }
  console.log(`${successes} successful complete physics runs (10 per level).`);
  for(const fps of [30,60])for(let index=0;index<R.LEVELS.length;index++){
    const s=create(index);for(const [a,b] of R.LEVELS[index].cuts){assert(s.performCut(a,b));for(let f=0;f<fps*7&&s.busy;f++)s.update(0,1000/fps);assert.equal(s.busy,false);assert.equal(s.outcome,null);}
    s.startWalk();for(let f=0;f<fps*25&&!s.outcome;f++)s.update(0,1000/fps);assert.equal(s.outcome,'win',`fps ${fps} level ${index+1}`);
  }
  console.log(`All ${R.LEVELS.length} levels pass at 30 and 60 fps.`);
  for(let index=0;index<R.LEVELS.length;index++)for(const offset of [-4,4]){
    const s=create(index);for(let k=0;k<R.LEVELS[index].cuts.length;k++){const [a,b]=R.LEVELS[index].cuts[k],tail=(R.LEVELS[index].tailCuts||[]).includes(k),dy=tail?Math.abs(offset):offset;assert(s.performCut({...a,y:a.y+dy},{...b,y:b.y+dy}));settle(s);}assert.equal(walk(s),'win',`offset ${offset}, level ${index+1}`);
  }
  // Regression: fractional mouse coordinates used to snag exactly aligned board ends on island corners.
  const sRegression=create(3);for(const [a,b] of R.LEVELS[3].cuts){assert(sRegression.performCut({...a,y:217.4627976190476},{...b,y:217.4627976190476}));settle(sRegression);for(let n=0;n<300;n++)sRegression.step();}assert.equal(walk(sRegression),'win');
  for(let index=0;index<R.LEVELS.length;index++){const s=create(index);assert.equal(walk(s),'lose','cannot cross missing bridges');}
  let s=create(0);const before=s.objects.length;assert.equal(s.performCut({x:200,y:200},{x:210,y:200}),false);assert.equal(s.remaining,1);assert.equal(s.objects.length,before);
  s=create(3);assert.equal(s.performCut({x:80,y:218},{x:520,y:218}),false);assert.equal(s.remaining,2,'one gesture cannot cut two panels');
  s=create(6);const concaveObjects=s.objects.length;assert.equal(s.performCut({x:370,y:257},{x:450,y:257}),false,'a concave cut must not create disconnected fragments');assert.equal(s.remaining,4);assert.equal(s.objects.length,concaveObjects);
  s=create(0);assert(s.performCut({x:150,y:205},{x:450,y:205}));settle(s);assert.equal(walk(s),'lose','too thick a bridge blocks the panda');
  s=create(3);assert(s.performCut(...R.LEVELS[3].cuts[0]));settle(s);assert.equal(walk(s),'lose','one of two bridges is insufficient');
  s=create(0);const [a,b]=R.LEVELS[0].cuts[0];assert(s.performCut(b,a));settle(s);assert.equal(walk(s),'win','right-to-left swipe works');
  s=create(0);assert(s.performCut(a,b));settle(s);s.loadLevel(0);assert.equal(s.remaining,1);assert.equal(s.objects.filter(o=>o.kind==='wood').length,1);assert.equal(s.hero.position.x,61);
  s=create(0);assert(s.performCut(a,b));s.paused=true;const pausedPositions=JSON.stringify(s.objects.map(o=>o.body.position));for(let n=0;n<100;n++)s.update(0,1000/30);assert.equal(JSON.stringify(s.objects.map(o=>o.body.position)),pausedPositions,'settings pause must freeze physical bodies');s.paused=false;settle(s);assert.equal(walk(s),'win');
  s=create(4);assert(s.performCut(...R.LEVELS[4].cuts[0]));settle(s);const [tailA,tailB]=R.LEVELS[4].cuts[1];assert(s.performCut({...tailA,y:248},{...tailB,y:248}));settle(s);assert.equal(s.nextHint()[0].x,308,'hint must advance past an already removed tail');
  s=create(0);assert(s.performCut(a,b));settle(s);const started=s.engine.timing.timestamp;assert.equal(walk(s),'win');assert(s.engine.timing.timestamp-started<5000,'panda should cross in about four seconds');assert.equal(s.celebrating,true);assert.equal(el('result').hidden,true,'reward animation precedes the result');s.paused=true;s.update(0,100);assert.equal(s.celebrationElapsed,0);s.paused=false;for(let n=0;n<145;n++)s.update(0,1000/60);assert.equal(s.celebrating,false);assert.equal(el('result').hidden,false);
  s.navigate(1);assert.equal(s.level,R.LEVELS[1]);assert.equal(s.remaining,2);assert.equal(el('result').hidden,true);assert.equal(el('cheer').hidden,true);s.loadLevel(R.LEVELS.length-1);s.navigate(1);assert.equal(s.level,R.LEVELS[R.LEVELS.length-1]);s.navigate(-1);assert.equal(s.level,R.LEVELS[R.LEVELS.length-2]);s.loadLevel(0);s.navigate(-1);assert.equal(s.level,R.LEVELS[0]);
  for(const index of [8,9]){
    const hill=create(index);for(const cut of hill.level.cuts){assert(hill.performCut(...cut));settle(hill);}hill.startWalk();const heights={};
    const targets=index===8?[300,530]:[225,375,530];
    for(let f=0;f<1000&&!hill.outcome;f++){hill.step();for(const x of targets)if(heights[x]===undefined&&hill.hero.position.x>=x)heights[x]=hill.hero.position.y+20;}
    assert.equal(hill.outcome,'win');
    if(index===8){assert(heights[300]<hill.level.startY-35,'panda must physically climb');assert(heights[530]>heights[300]+35,'panda must physically descend');}
    else{assert(heights[225]<hill.level.startY-25);assert(heights[375]>heights[225]+25);assert(heights[530]<heights[375]-20);}
  }
  for(let index=0;index<R.LEVELS.length;index++){
    const guard=create(index);guard.finish(true);assert.equal(guard.outcome,'lose','unused cuts cannot earn a win');assert.equal(guard.celebrating,false);assert.equal(el('result').hidden,false,'retry must appear immediately');assert.equal(el('result-action').textContent,'Попробовать ещё раз');
  }
  s=create(0);assert(s.performCut({x:150,y:205},{x:450,y:205}));settle(s);s.startWalk();let lastProgress=s.clock,previousProgress=s.progressX;for(let f=0;f<600&&!s.outcome;f++){s.step();if(s.progressX>previousProgress){lastProgress=s.clock;previousProgress=s.progressX;}}assert.equal(s.outcome,'lose');assert(s.clock-lastProgress<1000,'blocked retry should take less than one second after forward progress stops');
  s=create(0);s.startWalk();let belowBank=null;for(let f=0;f<600&&!s.outcome;f++){s.step();if(s.hero.position.y+20>s.level.startY+10&&belowBank===null)belowBank=s.clock;}assert.equal(s.outcome,'lose');assert(s.clock-belowBank<500,'falling retry must not wait for the bottom of the screen');
  s=create(0);assert(s.performCut(a,b));s.engine.gravity.y=0;const unsettled=s.objects.find(o=>o.kind==='wood'&&!o.anchor);for(let f=0;f<240&&!s.outcome;f++){M.Body.setVelocity(unsettled.body,{x:.5,y:0});s.step();}assert.equal(s.outcome,'lose');assert(s.settleTime<=3020,'unstable constructions must offer retry after three seconds');
  assert.deepEqual(R.normalise({speed:'bad',slope:Infinity,sound:'true'}),R.normalise({}));assert.equal(R.normalise({speed:1.56,slope:31,unlocked:99}).speed,1.6);assert.equal(R.normalise({slope:31}).slope,30);
  for(const level of R.LEVELS)for(const poly of level.panels){const triangles=R.triangles(poly);assert(Math.abs(triangles.reduce((n,t)=>n+Math.abs(R.area(t)),0)-Math.abs(R.area(poly)))<.01);}
  for(const index of [8,9]){
    const help=create(index);for(const cut of help.level.cuts){assert(help.performCut(...cut));settle(help);}assert.equal(walk(help),'win');help.loadLevel(index);
    for(let failed=1;failed<=3;failed++){
      help.finish(false,'Путь перекрыт');help.finish(false,'Путь перекрыт');
      const data=JSON.parse(saved.get('panda-bamboo-bridge:progress:v1'));assert.equal(data.failedAttempts[index],failed,'one failure counts once and is saved');
      assert.equal(el('result-text').textContent.startsWith('Подсказка:'),failed===3,'hint appears on the third failure');
      help.loadLevel(index);assert.equal(help.assisted,failed===3,'retry preserves the failure streak');
    }
    assert(help.nextHint(),'assistance must show an actual next cut');assert(el('guide').textContent.startsWith('Подсказка:'));
    help.loadLevel(0);assert.equal(help.assisted,false,'automatic hint is limited to the two mountain levels');help.loadLevel(index);assert.equal(help.assisted,true,'navigation preserves assistance');
    for(const cut of help.level.cuts){assert(help.performCut(...cut));settle(help);}assert.equal(walk(help),'win');help.loadLevel(index);assert.equal(help.assisted,false,'victory clears the failure streak');
  }
  assert.equal(R.normalise({failedAttempts:[99,-5,'bad']}).failedAttempts[0],3);assert.equal(R.normalise({failedAttempts:[99,-5,'bad']}).failedAttempts[1],0);assert.equal(R.normalise({failedAttempts:[99,-5,'bad']}).failedAttempts[2],0);
  console.log('Passed cut tolerance, early launch, bad cuts, missing/thick bridges, reverse swipe, reset, concave geometry and saved-data validation.');
}
module.exports={R,M,create,settle,walk};



