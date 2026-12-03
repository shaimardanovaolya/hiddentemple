const assert=require('node:assert/strict'),fs=require('node:fs'),R=require('./rules.js');
(async()=>{
const {hop:routeHop}=await import('./navigation.mjs');
const source=fs.readFileSync(__dirname+'/game.js','utf8');
const ascent=new Function('return '+source.match(/const ascent=(.*);/)[1])();
const lerp=(a,b,t)=>a+(b-a)*t;
const mid=ascent.D2,low=ascent.D1,high=ascent.F;
assert.equal(mid.x,lerp(low.x,high.x,.5));assert.equal(mid.y,lerp(low.y,high.y,.5));
assert.ok(R.armor.offsetX>R.foes.E300.offsetX+80);
assert.ok(R.rooms.D1[0]+R.armor.offsetX<low.x-40);
const moveSource=source.slice(source.indexOf(' moveRoom(')+1,source.indexOf('\n finish(){'));
const move=new Function('R','roomPoint','ascent','routeHop','return function '+moveSource)(R,id=>({x:R.rooms[id][0],y:R.rooms[id][1]}),ascent,routeHop);
for(const[from,to]of [['D1','D2'],['D2','F'],['F','D2'],['D2','D1']]){
 const visited=[],s={hero:{root:{x:0,y:0}},state:{room:from,dead:[],enemy:()=>null},walk(p,done){visited.push(p);this.hero.root.x=p.x;this.hero.root.y=p.y;done();},arrival:()=>ascent[to],refresh(){}};
 move.call(s,{room:to,via:'stairs'});assert.deepEqual(visited.slice(0,2),[ascent[from],ascent[to]]);assert.equal(s.state.room,to);
}
console.log('PASS: straight connected ascent, movement up/down uses the drawn endpoints, armor behind guard and before stairs.');
 const PIXI=await import('pixi.js');
 const renderer=fs.readFileSync(__dirname+'/pixi-renderer.js','utf8');
 const Graphics=new Function('PIXI',renderer.slice(renderer.indexOf('function view('),renderer.indexOf('\nclass Signals'))+';return Draw;')(PIXI);
 const body=source.slice(source.indexOf(' drawPortal(')+1,source.indexOf('\n sword('));
 const draw=new Function('ViewMath','return function '+body)({Math:{Clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),Easing:{Cubic:{Out:t=>1-(1-t)**3}}}});
 const s={portalBack:new Graphics(),portal:{x:2285,y:265,start:1000}},front=new Graphics();
 for(const t of [1000,1300,1700,5000]){
  front.clear();draw.call(s,front,t);
  for(const g of [s.portalBack,front]){const b=g.getBounds();for(const n of [b.x,b.y,b.width,b.height])assert.ok(Number.isFinite(n));}
 }
 assert.ok(s.portalBack.getBounds().width>100);
 s.portal=null;draw.call(s,front,6000);assert.equal(s.portalBack.context.instructions.length,0);
 console.log('PASS: portal draws through opening and animation on real Pixi graphics, then clears on reset.');
})().catch(e=>{console.error(e);process.exitCode=1;});
