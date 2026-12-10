const assert=require('node:assert/strict'),fs=require('node:fs'),R=require('./rules.js');
(async()=>{
const {clampToFloor}=await import('./navigation.mjs');const {edgePan}=await import('./camera-layout.mjs');
function powered(power=107){const s=new R.State();s.god=true;s.power=power;s.room='BT';s.open=['T2'];s.captureTrioDone=true;return s;}
const ids=['R25','R45','R125'],six=[...ids,'L2','L1','R5'];
const s=powered();assert.deepEqual(s.chainPreview(six),{ok:true,gain:206,power:313});assert.equal(s.power,107);assert.deepEqual(s.dead,[]);
assert.equal(s.fightChain(six).gain,206);assert.equal(s.power,313);assert.equal(s.room,'C0');assert.deepEqual(s.dead,six);assert.equal(s.fightChain(six),false);
for(const candidate of [['R125','R45','R25'],['R25','R25'],['R25','E300'],['R25'],[...six,'E300'],['R25','BOSS']]){const t=powered();assert.equal(t.fightChain(candidate),false);assert.equal(t.power,107);assert.deepEqual(t.dead,[]);}
const locked=new R.State();assert.equal(locked.fightChain(ids),false);assert.equal(powered(25).fightChain(ids),false);assert.equal(powered(41).fightChain(ids),false);
const source=fs.readFileSync(__dirname+'/game.js','utf8'),math={Math:{Clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),Linear:(a,b,t)=>a+(b-a)*t}};
function method(name){const a=source.indexOf(' '+name+'('),next=source.slice(a+1).search(/\n [A-Za-z]\w*\(/),body=source.slice(a+1,a+1+next);assert.ok(a>=0&&next>0,name);return new Function('R','ViewMath','paused','game','blockUntil','$','roomPoint','clampToFloor','edgePan','return function '+body)(R,math,()=>false,{sound:{unlock(){}}},0,()=>({hidden:false}),id=>({x:R.rooms[id][0],y:R.rooms[id][1]}),clampToFloor,edgePan);}
const camera={scrollX:0,scrollY:0,width:1280,height:720,getWorldPoint:(x,y)=>({x,y})};
function inputScene(god=true){const v={state:powered(),zoom:1,busy:false,story:'',clock:0,chainCapturedAt:{},track(){},hero:{root:{x:435,y:380}},cameras:{main:camera},scale:{width:1280,height:1024},enemySize:id=>R.foes[id].size||88,toast(){},strikeChain(ids){this.selected=[...ids];this.state.fightChain(ids);},startRoute(i){this.intent=i;},executeIntent(){}};v.state.god=god;for(const name of ['chainHit','cancelChain','extendChain','beginDrag','moveDrag','enemyPoint','enemyTarget','handlePointer'])v[name]=method(name);return v;}
const v=inputScene();v.beginDrag({x:785,y:336});for(const p of [[785,530],[785,719],[520,726],[520,921],[795,921],[1140,680]])v.moveDrag({x:p[0],y:p[1],isDown:true});assert.deepEqual(v.chainStroke.ids,six);v.handlePointer({x:1140,y:680});assert.deepEqual(v.selected,six);assert.equal(v.state.power,313);assert.equal(v.manualView,null);
const single=inputScene(false);single.beginDrag({x:785,y:336});single.moveDrag({x:785,y:719,isDown:true});assert.equal(single.chainStroke.ids.length,1);single.handlePointer({x:785,y:719});assert.equal(single.intent.id,'R25');assert.equal(single.selected,undefined);
// The first post-chest press selects the canonical trio, even on 125 or a side enemy.
for(const firstId of ['R25','R45','R125','L1']){
 const first=inputScene();first.state.captureTrioDone=false;
 const point=first.enemyTarget(firstId);first.beginDrag({x:point.x,y:point.y});
 assert.deepEqual(first.chainStroke.ids,ids,'automatic highlight from '+firstId);
 first.handlePointer({x:point.x,y:point.y});assert.deepEqual(first.selected,ids);
 assert.equal(first.state.power,302);assert.equal(first.state.room,'C1');
 assert.equal(first.state.captureTrioDone,true);assert.deepEqual(first.state.captureTargets(['L1']),['L1']);
}
const beforeChest=new R.State();assert.deepEqual(beforeChest.captureTargets(['R125']),['R125']);
console.log('PASS: any first target after T2 auto-selects 25/45/125, yields 302 and teleports to C1 exactly once.');
const cancelled=inputScene();cancelled.beginDrag({x:785,y:336});cancelled.moveDrag({x:785,y:719,isDown:true});cancelled.cancelChain();cancelled.handlePointer({x:785,y:719});assert.equal(cancelled.state.power,107);assert.equal(cancelled.selected,undefined);
console.log('PASS: progression 1x to 6x, swept capture order, seventh target ignored, cancellation, duplicate protection, atomic strength checks and six rewards.');
function sprite(){return{x:0,y:0,setDepth(){return this;},setDisplaySize(){return this;},setPosition(x,y){this.x=x;this.y=y;return this;},setRotation(){return this;},setVisible(){return this;},destroy(){this.destroyed=true;}};}
const chain={...inputScene(),hero:{root:sprite(),spine:{},scale:1},add:{image:()=>sprite()},foeViews:Object.fromEntries(six.map(id=>[id,{labels:[sprite()],list:[{root:sprite()}]}])),anim(){},sfx(){},impact(){},flyReward(){},showGain(){},equip(){},voice(){},refresh(){},finish(){this.finished=true;},run(ms,tick,done){this.task={ms,tick,done};}};
chain.hero.root.setPosition(435,380);method('strikeChain').call(chain,six);assert.equal(chain.chainBlades.length,6);assert.equal(chain.state.power,107);const fly=chain.task;fly.tick(.5);assert.equal(chain.hero.root.x,435);assert.ok(chain.chainBlades.some(b=>b.image.x!==435));fly.tick(1);fly.done();assert.equal(chain.state.power,313);assert.equal(chain.hero.root.x,chain.enemyPoint('R5').x);assert.equal(chain.hero.root.y,965);assert.equal(chain.state.room,'C0');assert.equal(chain.chainBlades.length,0);chain.task.done();assert.ok(chain.finished);
console.log('PASS: six flying blades, no premature rewards, teleport to the last target at impact and normal completion.');
const firstAttack={...chain,state:powered()};firstAttack.state.captureTrioDone=false;firstAttack.hero.root.setPosition(435,380);
method('strikeChain').call(firstAttack,['R125']);assert.equal(firstAttack.chainBlades.length,3);assert.equal(firstAttack.state.power,107);
const trioFlight=firstAttack.task;trioFlight.tick(.5);assert.deepEqual(firstAttack.state.dead,[]);
trioFlight.tick(1);trioFlight.done();assert.deepEqual(firstAttack.state.dead,ids);assert.equal(firstAttack.state.power,302);assert.equal(firstAttack.state.room,'C1');
console.log('PASS: first attack on 125 launches three blades and resolves all three deaths together at impact.');

const tutorialSource=source.slice(source.indexOf(' tutorialActive(')+1,source.indexOf('\n drawChainTutorial('));
const tutorialActive=new Function('params','R','return function '+tutorialSource)({hints:true},R);
const tutorial={tutorialTargets:method('tutorialTargets'),state:powered(),busy:true,mode:'upgrade',clock:100,lastGesture:performance.now(),chainMarks:[sprite(),sprite(),sprite()],tutorialSelection:new Set(),tutorialActive,enemyTarget:id=>({x:785,y:R.rooms[R.foes[id].room][1]-44,w:100,h:88}),track(){this.started=true;},showHand(){this.handShown=true;}};
for(const m of tutorial.chainMarks)m.setText=function(){return this;};
method('drawChainTutorial').call(tutorial,{lineStyle(){return this;},strokePoints(){return this;}});
assert.ok(tutorial.handShown&&tutorial.started&&tutorial.chainTutorialShown);assert.equal(tutorial.chainTutorStart,100);assert.ok(tutorial.tutorialSelection.has('R25'));tutorial.clock=1901;tutorial.handShown=false;tutorial.tutorialSelection.clear();method('drawChainTutorial').call(tutorial,{lineStyle(){return this;},strokePoints(){return this;}});assert.ok(tutorial.chainTutorialDone);assert.equal(tutorial.handShown,false);assert.equal(tutorialActive.call(tutorial),false);assert.equal(tutorial.tutorialSelection.size,0);
 tutorial.chainTutorialDone=false;tutorial.state.dead.push('R25');assert.equal(tutorialActive.call(tutorial),false);assert.deepEqual(tutorial.tutorialTargets(),[]);tutorial.mode='battle';assert.equal(tutorialActive.call(tutorial),false);
console.log('PASS: immediate vertical tutorial plays once, stops at 1800 ms and never switches to optional remaining enemies.');
})().catch(e=>{console.error(e);process.exitCode=1;});
