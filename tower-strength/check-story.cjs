const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),R=require('./rules.js');
const source=fs.readFileSync(path.join(__dirname,'game.js'),'utf8');
function method(name,next){const a=source.indexOf(' '+name+'('),b=source.indexOf('\n '+next+'(',a);assert.ok(a>=0&&b>a);return new Function('R','Phaser','$','return function '+source.slice(a+1,b))(R,{Math:{Easing:{Cubic:{Out:t=>t}}}},()=>({hidden:true}));}
function view(){return {visible:true,alpha:1,x:0,y:383,setVisible(v){this.visible=v;return this;},setAlpha(a){this.alpha=a;return this;},setPosition(x,y){this.x=x;this.y=y;return this;},setText(){return this;},destroy(){}};}
function timeline(s){s.run=(duration,tick,done)=>{s.task={duration,tick,done};};s.complete=()=>{const t=s.task;assert.ok(t);s.task=null;t.tick(1);t.done();};}
const cage={clock:123,hero:{root:view(),spine:{},scale:1},bubble:view(),state:new R.State(),track(){},sfx(){},anim(){},walk(p,done){this.arrive=done;},storyStep(step){this.next=step;}};
timeline(cage);cage.breakCage=method('breakCage','storyStep');cage.startStory=method('startStory','breakCage');
cage.startStory();assert.equal(cage.state.rescued,false);assert.ok(!cage.cageBroken);cage.arrive();assert.ok(!cage.cageBroken);assert.equal(cage.task.duration,320);cage.complete();assert.equal(cage.cageBroken,true);assert.equal(cage.state.rescued,true);cage.complete();assert.equal(cage.next,'thanks');assert.equal(cage.slash,null);
console.log('PASS: cage stays through approach and swing, breaks at impact, then starts the transformation.');
const end={state:new R.State(),clock:0,hero:{root:view(),spine:{updatePose(){}}},skeletonView:view(),anim(){},sfx(){},track(){},caption:view()};
timeline(end);end.storyStep=method('storyStep','normalZoom');end.storyStep('kneel');end.complete();assert.equal(end.story,'skeleton');assert.equal(end.kneelMix,1);assert.ok(!end.state.ended);end.complete();assert.equal(end.story,'install');assert.ok(end.state.ended);assert.equal(end.skeletonMix,1);assert.equal(end.skeletonView.alpha,1);assert.equal(end.hero.root.visible,false);assert.equal(end.kneelMix,1);
console.log('PASS: hero kneels, transforms into the kneeling skeleton, and holds the final pose.');
