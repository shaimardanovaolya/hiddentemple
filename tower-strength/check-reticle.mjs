import assert from 'node:assert/strict';
import {RunState,normalize,defaults,enemyDefinitions,chestDefinitions,network,snap,route,project,mapAnimations} from './reticle-rules.mjs';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
assert.deepEqual(normalize({start:'20',speed:Infinity,tempo:null}),defaults);
assert.equal(normalize({speed:277,tempo:1.13,start:99,bonus:-20}).speed,280);
assert.equal(normalize({tempo:1.13}).tempo,1.25);
assert.equal(normalize({start:99}).start,20);assert.equal(normalize({bonus:-20}).bonus,1);
const state=new RunState();assert.equal(state.collect('T0'),5);assert.equal(state.power,6);assert.equal(state.collect('T0'),0);assert.equal(state.fight('G1'),'win');assert.equal(state.power,9);assert.equal(state.fight('G1'),'done');assert.equal(state.fight('G2'),'win');assert.equal(state.power,17);assert.equal(state.collect('T1'),15);assert.equal(state.fight('D20'),'win');assert.equal(state.collect('T2'),40);assert.equal(state.fight('D55'),'win');assert.equal(state.fight('W125'),'win');assert.equal(state.collect('T3'),100);assert.equal(state.collect('T4'),0);assert.equal(state.fight('D300'),'win');assert.equal(state.collect('T4'),126);assert.equal(state.power,798);assert.equal(state.fight('BOSS'),'defeat');assert.ok(state.ended);assert.equal(state.collect('T0'),0);assert.equal(state.fight('L1'),'done');
const equal=new RunState({start:3});assert.equal(equal.fight('G1'),'repel');assert.ok(!equal.ended);assert.equal(equal.power,3);
const maximum=20+20+chestDefinitions.filter(c=>typeof c.bonus==='number').reduce((n,c)=>n+c.bonus,0)+enemyDefinitions.filter(e=>e.id!=='BOSS').reduce((n,e)=>n+e.power,0);assert.ok(maximum<enemyDefinitions.at(-1).power);
// Every projected point stays on a walkable segment, and every route leg follows it.
for(let i=0;i<120;i++){
 const p=snap({x:(i*173)%2600-100,y:(i*89)%1250}),q=snap({x:(i*367)%2400,y:(i*139)%1200});
 assert.ok(network.edges.some(e=>distance(p,project(p,{a:network.nodes[e.a],b:network.nodes[e.b]}))<.001));
 const path=route(p,q);assert.ok(path.length||distance(p,q)<.01);let last=p;
 for(const node of path){assert.ok(network.edges.some(e=>{const line={a:network.nodes[e.a],b:network.nodes[e.b]};return distance(last,project(last,line))<.01&&distance(node,project(node,line))<.01;}));last=node;}
 assert.ok(distance(last,q)<.01);
}
for(const p of [{x:200,y:965},{x:900,y:770},{x:1480,y:380}])assert.ok(route(p,{x:2190,y:380}).length>0);
const map=mapAnimations(['idle','move/run','melee_attack/slashing/attack_x1','death','happy','jump/land','open']);assert.equal(map.run,'move/run');assert.equal(map.death,'death');assert.equal(map.land,'jump/land');assert.equal(map.upgrade,'happy');assert.equal(map.open,'open');
console.log('PASS: power progression, guarded chest, strict strength boundary, unavoidable boss defeat, normalization, all network segments and 120 floor-clamped routes.');
