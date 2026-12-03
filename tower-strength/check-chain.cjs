const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),R=require('./rules.js');
function powered(power=93){const s=new R.State();s.god=true;s.power=power;s.room='BT';s.open=['T2'];return s;}
const s=powered(),ids=['R25','R45','R125'];
assert.deepEqual(s.chainPreview(ids),{ok:true,gain:195,power:288});assert.equal(s.power,93);assert.deepEqual(s.dead,[]);
assert.equal(s.fightChain(ids).gain,195);assert.equal(s.power,288);assert.equal(s.room,'C1');assert.deepEqual(s.dead,ids);assert.equal(s.fightChain(ids),false);assert.equal(s.power,288);
for(const candidate of [['R125','R45','R25'],['R25','R25'],['R25','E300'],['R25']]){const t=powered();assert.equal(t.fightChain(candidate),false);assert.equal(t.power,93);assert.deepEqual(t.dead,[]);}
const low=powered(41);assert.equal(low.fightChain(ids),false);assert.equal(low.power,41);assert.deepEqual(low.dead,[]);
const equal=powered(25);assert.equal(equal.fightChain(ids),false);const locked=new R.State();assert.equal(locked.fightChain(ids),false);
const partial=powered();assert.equal(partial.fightChain(['R25','R45']).gain,70);assert.equal(partial.power,163);assert.equal(partial.fight('R125'),'win');
console.log('PASS: ordered cumulative power, atomic failure, strict strength boundary, no duplicates or repeat rewards, partial chains.');

const source=fs.readFileSync(path.join(__dirname,'game.js'),'utf8');
const names=['chainAvailable','chainOverview','chainHit','cancelChain','extendChain','beginDrag','moveDrag','clampView','panView','awardAngel','takeArmor','strikeChain','enemyPoint','enemyTarget','handlePointer','pathTo'];
const phaser={Math:{Clamp:(v,lo,hi)=>Math.max(lo,Math.min(hi,v))}};
const camera={scrollX:0,scrollY:0,width:1280,height:720,getWorldPoint:(x,y)=>({x,y})};
function inputScene(){
 const v={state:powered(),zoom:1,busy:false,story:'',clock:0,chainCapturedAt:{},track(){},hero:{root:{x:500,y:380}},cameras:{main:camera},scale:{width:1280,height:720},enemySize:id=>R.foes[id].size||88,toast(){},strikeChain(ids){this.selected=[...ids];this.state.fightChain(ids);}};
 for(let i=0;i<names.length-1;i++){const name=names[i];if(['chainOverview','panView','awardAngel','takeArmor','strikeChain'].includes(name))continue;
  const a=source.indexOf(' '+name+'('),b=source.indexOf('\n '+names[i+1]+'(',a);assert.ok(a>=0&&b>a,name);
  v[name]=new Function('R','ViewMath','paused','game','blockUntil','$','roomPoint','return function '+source.slice(a+1,b))(R,phaser,()=>false,{sound:{unlock(){}}},0,()=>({hidden:false}),id=>({x:R.rooms[id][0],y:R.rooms[id][1]}));
 }
 return v;
}
const v=inputScene();v.beginDrag({x:785,y:333});assert.ok(v.chainStroke);v.moveDrag({x:785,y:719,isDown:true});assert.deepEqual(v.chainStroke.ids,ids);v.handlePointer({x:785,y:719});assert.deepEqual(v.selected,ids);assert.equal(v.state.power,288);assert.equal(v.manualView,undefined);
const cancelled=inputScene();cancelled.beginDrag({x:785,y:333});cancelled.moveDrag({x:785,y:719,isDown:true});cancelled.cancelChain();cancelled.handlePointer({x:785,y:719});assert.equal(cancelled.state.power,93);assert.equal(cancelled.selected,undefined);
console.log('PASS: actual pointer handlers capture a fast sweep across all three targets, freeze panning, and cancel without attacking.');
