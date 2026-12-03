const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),R=require('./rules.js');
const source=fs.readFileSync(path.join(__dirname,'game.js'),'utf8');
const elements=new Map();const dom=id=>{if(!elements.has(id))elements.set(id,{hidden:true,textContent:''});return elements.get(id);};
function method(name,next){const a=source.indexOf(' '+name+'('),b=source.indexOf('\n '+next+'(',a);assert.ok(a>=0&&b>a);return new Function('R','ViewMath','$','gsap','return function '+source.slice(a+1,b))(R,{Math:{Linear:(a,b,t)=>a+(b-a)*t,Easing:{Cubic:{Out:t=>t}}}},dom,{fromTo(){}});}
function view(){return {visible:true,alpha:1,x:0,y:383,setVisible(v){this.visible=v;return this;},setAlpha(a){this.alpha=a;return this;},setScale(v){this.scale=v;return this;},setPosition(x,y){this.x=x;this.y=y;return this;},setText(){return this;},destroy(){}};}
function timeline(s){s.run=(duration,tick,done)=>{s.task={duration,tick,done};};s.complete=()=>{const t=s.task;assert.ok(t);s.task=null;t.tick(1);t.done();};}
const cage={impact(){},clock:123,hero:{root:view(),spine:{},scale:1},bubble:view(),state:new R.State(),track(){},sfx(){},anim(){},walk(p,done){this.arrive=done;},storyStep(step){this.next=step;}};
timeline(cage);cage.breakCage=method('breakCage','storyStep');cage.startStory=method('startStory','breakCage');
cage.startStory();assert.equal(cage.state.rescued,false);assert.ok(!cage.cageBroken);cage.arrive();assert.ok(!cage.cageBroken);assert.equal(cage.task.duration,650);cage.complete();assert.equal(cage.cageBroken,true);assert.equal(cage.state.rescued,true);cage.complete();assert.equal(cage.next,'thanks');assert.equal(cage.slash,null);
console.log('PASS: cage stays through approach and swing, breaks at impact, then starts the false victory.');
const end={state:new R.State(),clock:0,hero:{root:view(),spine:{updatePose(){}}},skeletonView:view(),anim(){},sfx(){},track(){},caption:view()};
timeline(end);end.storyStep=method('storyStep','normalZoom');end.storyStep('kneel');end.complete();assert.equal(end.story,'defeated');assert.equal(end.kneelMix,1);assert.ok(!end.state.ended);end.complete();assert.equal(end.story,'install');assert.ok(end.state.ended);assert.equal(end.skeletonMix,0);assert.equal(end.skeletonView.visible,false);assert.equal(end.hero.root.visible,true);assert.equal(end.hero.root.alpha,1);assert.equal(end.kneelMix,1);
console.log('PASS: hero stays human on his knees and keeps the final pose without a skeleton.');


end.state.betray();assert.equal(end.state.power,1);assert.ok(end.state.betrayed);

const ending={state:new R.State(),clock:0,hero:{root:view(),spine:{updatePose(){}}},girl:{root:view()},witch:{root:view()},skeletonView:view(),heroLabel:view(),caption:view(),anim(){},sfx(){},track(){},equip(){this.stripped=this.state.betrayed;}};
ending.state.power=1394;ending.state.armor=true;ending.state.god=true;
timeline(ending);ending.storyStep=method('storyStep','normalZoom');
ending.storyStep('thanks');assert.equal(dom('victory').hidden,false);assert.ok(ending.eyesGlowing);assert.equal(ending.task.duration,1000);
ending.complete();assert.equal(ending.girl.root.x-ending.hero.root.x,220);assert.equal(dom('victory').hidden,true);assert.equal(ending.story,'drain');
ending.task.tick(.5);assert.ok(ending.state.power>1&&ending.state.power<1394);assert.ok(!ending.stripped);
ending.complete();assert.equal(ending.state.power,1);assert.ok(ending.stripped);assert.ok(ending.state.betrayed);assert.equal(ending.drain,null);assert.equal(ending.story,'portal');
ending.complete();assert.equal(ending.story,'escape');ending.task.tick(.5);assert.ok(ending.girl.root.y<383);assert.ok(ending.girl.root.x>0);
ending.complete();assert.equal(ending.girl.root.visible,false);assert.equal(ending.eyesGlowing,false);ending.complete();ending.complete();assert.equal(ending.state.ended,true);
assert.ok(source.includes("if(id==='BOSS'){this.startStory();return;}"));
assert.ok(!source.includes("storyStep('transform')"));
console.log('PASS: automatic rescue, one-second Victory with glowing eyes, power drain to 1, equipment stripped, girl flies into portal and ending completes.');
