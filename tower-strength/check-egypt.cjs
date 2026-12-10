const assert=require('node:assert/strict');const R=require('./rules.js');
assert.equal(Object.keys(R.rooms).length,14);assert.equal(Object.keys(R.foes).length,11);assert.equal(Object.keys(R.chests).length,3);assert.equal(R.foes.E99,undefined);assert.equal(R.chests.T3,undefined);
assert.equal(R.foes.R25.type,'goblin');assert.equal(R.foes.R45.type,'goblin');assert.equal(R.foes.E300.variant,'king');
assert.ok(R.edges.every(e=>e[2]!=='door'));assert.ok(R.edges.some(e=>e.slice(0,2).includes('C1')&&e.slice(0,2).includes('D1')));
assert.deepEqual(R.edges.filter(e=>e.slice(0,2).includes('D1')).map(e=>e.slice(0,2).find(id=>id!=='D1')),['D2','C1']);
function simulator(){const s=new R.State();return{s,move(to){assert.equal(s.gate(to),'',`Blocked ${s.room} -> ${to}`);s.room=to;},fight(id){assert.equal(R.foes[id].room,s.room);assert.equal(s.fight(id),'win',`${id} at power ${s.power}`);},chest(id){assert.equal(R.chests[id].room,s.room);assert.equal(s.collect(id),true);assert.equal(s.collect(id),false);}};}
// Upper route skips the enemies 2/4/5 on the lower side branch.
const fast=simulator();fast.chest('T0');fast.move('A1');fast.fight('E1');fast.move('A2');fast.fight('E2');fast.chest('T1');fast.move('B2');fast.fight('E10');fast.move('BT');fast.chest('T2');assert.equal(fast.s.power,107);
assert.equal(fast.s.fightChain(['R25','R45','R125']).gain,195);assert.equal(fast.s.power,302);assert.equal(fast.s.room,'C1');assert.equal(fast.s.gate('D1'),'');
fast.move('D1');assert.equal(fast.s.claimArmor(),false);assert.notEqual(fast.s.gate('D2'),'');fast.fight('E300');assert.equal(fast.s.claimArmor(),true);assert.equal(fast.s.claimArmor(),false);assert.equal(fast.s.power,728);
fast.move('D2');fast.move('F');fast.fight('BOSS');assert.equal(fast.s.power,1394);for(const id of ['L1','L2','R5'])assert.ok(!fast.s.dead.includes(id));
// Lower branch first, ordinary fights; enemy 5 can be skipped.
const alt=simulator();alt.chest('T0');alt.move('A1');alt.fight('E1');alt.move('B1');alt.fight('L2');alt.move('B0');alt.fight('L1');alt.move('B1');alt.move('A1');alt.move('A2');alt.fight('E2');alt.chest('T1');alt.move('B2');alt.fight('E10');alt.move('BT');alt.chest('T2');assert.equal(alt.s.power,113);
alt.move('CT');alt.fight('R25');alt.move('C2');alt.fight('R45');alt.move('C1');alt.fight('R125');assert.equal(alt.s.power,308);
alt.move('D1');alt.fight('E300');assert.equal(alt.s.claimArmor(),true);assert.equal(alt.s.power,734);alt.move('D2');alt.move('F');alt.fight('BOSS');assert.ok(!alt.s.dead.includes('R5'));
const guarded=new R.State();guarded.room='D1';assert.equal(guarded.claimArmor(),false);guarded.dead.push('E300');assert.equal(guarded.claimArmor(),true);
const boundary=new R.State();boundary.open=['T2'];boundary.power=666;assert.equal(boundary.fight('BOSS'),'repel');boundary.power=667;assert.equal(boundary.fight('BOSS'),'win');fast.s.betray();assert.equal(fast.s.power,1);
assert.equal(R.normalize({chest:Infinity}).chest,72);assert.equal(R.normalize({chest:'72'}).chest,72);assert.equal(R.normalize({tempo:1.13}).tempo,1.25);
console.log('PASS: three chests, no door, swapped enemies, teleport to 125, armor only behind 300, upper/lower routes (728/734 before boss).');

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

assert.equal(R.foes.E1.individualValue,1);assert.equal(R.foes.E2.individualValue,1);assert.equal(R.foes.E2.count,2);assert.equal(R.foes.E2.value,2);assert.equal(R.foes.R45.armor,'steel');assert.equal(R.foes.R125.armor,'gold');

assert.equal(R.foes.E300.room,'D1');assert.equal(R.armor.room,'D1');assert.equal(R.foes.E300.offsetX,140);assert.equal(R.armor.offsetX,240);

assert.ok(!R.edges.some(e=>e.includes('C2')&&e.includes('D2')));
