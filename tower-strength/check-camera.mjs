import assert from 'node:assert/strict';
import fs from 'node:fs';
import './rules.js';
import {normalZoom,bossZoom,bossHeight,storyZoom,edgePan} from './camera-layout.mjs';
const R=globalThis.TowerRules,source=fs.readFileSync(new URL('./game.js',import.meta.url),'utf8');
function method(name){const a=source.indexOf(' '+name+'('),n=source.slice(a+1).search(/\n [A-Za-z]\w*\(/);return new Function('R','roomPoint','cameraNormalZoom','cameraBossZoom','cameraBossHeight','cameraStoryZoom','ViewMath','return function '+source.slice(a+1,a+1+n))(R,id=>({x:R.rooms[id][0],y:R.rooms[id][1]}),normalZoom,bossZoom,bossHeight,storyZoom,{Math:{Clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),Linear:(a,b,t)=>a+(b-a)*t,Easing:{Cubic:{InOut:t=>t}}}});}
for(const scale of [{width:390,height:844},{width:844,height:390},{width:320,height:568}]){
 const s={scale,state:new R.State(),hero:{root:{x:1140,y:770}},girl:{root:{x:2265,y:383}},tutorialActive(){return false;},story:'',clock:0};
 for(const n of ['normalZoom','bossZoom','viewZoom','cameraTarget','chainOverview','enemySize'])s[n]=method(n);
 s.state.god=true;s.state.room='D1';assert.equal(s.chainOverview(),false);const near=s.cameraTarget().x;s.hero.root.x=1390;assert.ok(s.cameraTarget().x>near,'camera follows rightward movement despite optional living enemies');
 s.state.room='D2';s.hero.root.x=1390;s.hero.root.y=575;let z=s.viewZoom(),p=s.cameraTarget();const stairX=scale.width/2+(1435-p.x)*z;assert.ok(stairX>20&&stairX<scale.width-20,'island stair target is inside portrait/landscape view');
 s.state.room='F';s.hero.root.x=1480;s.hero.root.y=380;z=s.viewZoom();p=s.cameraTarget();const label=scale.height/2+(380-s.enemySize('BOSS')-25-p.y)*z,feet=scale.height/2+(380-p.y)*z;assert.ok(label>=75&&feet<=scale.height-20,'boss and strength label fit below HUD and above the bottom');
 s.story='drain';s.hero.root.x=2045;s.hero.root.y=383;s.portal={x:2440};z=s.viewZoom();p=s.cameraTarget();const left=scale.width/2+(2045-55-p.x)*z,right=scale.width/2+(2440+72-p.x)*z;assert.ok(left>=0&&right<=scale.width,'energy-transfer scene and portal fit');assert.ok((2265-2045)*z>110,'energy stream has visible screen length');
}
assert.ok(normalZoom({width:844,height:390})>1);assert.ok(normalZoom({width:390,height:844})>.69);
assert.equal(edgePan({x:200,y:400},{width:390,height:844}).x,0);assert.ok(edgePan({x:385,y:400},{width:390,height:844}).x>0);assert.ok(edgePan({x:5,y:400},{width:390,height:844}).x<0);
console.log('PASS: camera follows past optional enemies, portrait route to island stays tappable, larger landscape zoom, boss framing, visible energy gap and edge panning.');
