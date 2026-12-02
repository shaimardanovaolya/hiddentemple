const assert=require('node:assert/strict');const R=require('./rules.js');
assert.equal(Object.keys(R.rooms).length,14);assert.equal(Object.keys(R.foes).length,12);assert.equal(Object.keys(R.chests).length,4);
function simulator(){const s=new R.State();return{s,move(to){assert.equal(s.gate(to),'',`Blocked ${s.room} -> ${to}`);s.room=to;},fight(id){assert.equal(R.foes[id].room,s.room);assert.equal(s.fight(id),'win',`${id} at power ${s.power}`);if(id==='E99')assert.equal(s.claimArmor(),true);},chest(id){assert.equal(R.chests[id].room,s.room);assert.equal(s.collect(id),true);assert.equal(s.collect(id),false);}};}
// Preferred route: upper starting branch, armor guardian, direct upper passage to 300.
const fast=simulator();fast.chest('T0');assert.equal(fast.s.power,2);fast.move('A1');fast.fight('E1');assert.equal(fast.s.power,3);
assert.ok(fast.s.power>R.foes.E2.value&&fast.s.power>R.foes.L2.value);assert.ok(fast.s.power<=R.foes.E10.value);
fast.move('A2');fast.fight('E2');fast.chest('T1');fast.move('B2');fast.fight('E10');fast.move('BT');fast.chest('T2');assert.equal(fast.s.power,93);
fast.move('B2');fast.move('B1');fast.fight('L2');fast.move('C1');fast.fight('R25');fast.move('C2');fast.fight('R45');fast.move('CT');fast.fight('E99');assert.equal(fast.s.power,390);
fast.move('C2');fast.move('D2');fast.fight('E300');assert.equal(fast.s.power,690);fast.move('F');fast.fight('BOSS');assert.equal(fast.s.power,1356);
for(const id of ['L1','R5','R125'])assert.ok(!fast.s.dead.includes(id));assert.ok(!fast.s.open.includes('T3'));
// A genuinely different path skips the upper spiders, their gold chest, guardian 99 and wings.
const alt=simulator();alt.chest('T0');alt.move('A1');alt.fight('E1');alt.move('B1');alt.fight('L2');alt.move('B0');alt.fight('L1');alt.move('C0');alt.fight('R5');assert.equal(alt.s.power,14);
alt.move('B0');alt.move('B1');alt.move('B2');alt.fight('E10');alt.move('BT');alt.chest('T2');assert.equal(alt.s.power,96);
alt.move('B2');alt.move('B1');alt.move('C1');alt.fight('R25');alt.move('C2');alt.fight('R45');alt.chest('T3');assert.equal(alt.s.power,256);
alt.move('C1');alt.move('D1');alt.fight('R125');alt.move('D2');alt.fight('E300');assert.equal(alt.s.power,681);alt.move('F');alt.fight('BOSS');assert.equal(alt.s.power,1347);
for(const id of ['E2','E99'])assert.ok(!alt.s.dead.includes(id));assert.ok(!alt.s.open.includes('T1'));assert.equal(alt.s.armor,false);
const boundary=new R.State();boundary.power=666;assert.equal(boundary.fight('BOSS'),'repel');boundary.power=667;assert.equal(boundary.fight('BOSS'),'win');fast.s.betray();assert.equal(fast.s.power,2);
assert.equal(R.normalize({chest:Infinity}).chest,72);assert.equal(R.normalize({chest:'72'}).chest,72);assert.equal(R.normalize({tempo:1.13}).tempo,1.25);
console.log('PASS: два разных маршрута по настоящим проходам, две первые доступные цели, пропуск разных врагов/сундуков, 690 и 681 перед боссом.');

// Exercise the actual input handler against the small-screen landing/passage overlap.
const fs=require('node:fs');const source=fs.readFileSync(require('node:path').join(__dirname,'game.js'),'utf8').replace(/\r\n/g,'\n');
const body=source.match(/ pickLadder\(p\)\{([\s\S]*?)\n \}\n selectFloor/)[1];
const pick=new Function('R','roomPoint','return function(p){'+body+'}')(R,id=>({x:R.rooms[id][0],y:R.rooms[id][1]}));
const stops=[{room:'B2',x:590,y:563,railX:590},{room:'B1',x:590,y:758,railX:590}];
const input={zoom:.63,state:{room:'B2',dead:Object.keys(R.foes)},targets:[{kind:'move',via:'passage',x:615,y:546,w:95,h:90}],floorStops:()=>stops,ladderColumns:()=>[{x:590,ids:['B2','B1']}],enemyTarget:()=>null};
assert.equal(pick.call(input,{x:615,y:546}),null);assert.equal(pick.call(input,{x:590,y:563}).room,'B2');
console.log('PASS: нажатие на проход возле лестницы не перехватывается площадкой.');

const objectiveBody=source.match(/ objective\(\)\{([\s\S]*?)\n \}\n nextHint/)[1];
const objective=new Function('R','return function(){'+objectiveBody+'}')(R);
assert.deepEqual(objective.call({state:fast.s}),{id:'rescue',room:'F'});assert.deepEqual(objective.call({state:alt.s}),{id:'rescue',room:'F'});
console.log('PASS: после босса подсветка ведёт к девушке, даже если остались необязательные противники.');

assert.equal(R.edges.find(([a,b])=>a==='A0'&&b==='B0')[2],'passage');
const availableBody=source.match(/ available\(t\)\{([\s\S]*?)\n choose\(t\)/)[1].replace(/\}\s*$/,'');
const available=new Function('return function(t){'+availableBody+'}')();
assert.equal(available.call({state:new R.State()},{kind:'move',room:'B0'}),true);
console.log('PASS: открытый проход к 4 доступен со старта, обучение его не запирает.');
