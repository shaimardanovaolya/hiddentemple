const assert=require('node:assert/strict'),{Maze,rooms,links,normalize}=require('./rules.js');
function visit(m,id,ability){const plan=m.plan(id);assert(plan,'No route to '+id);for(const n of plan.path)m.arrive(n);if(plan.entrance)m.dig(plan.entrance,id);return m.resolve(id,ability);}
assert.equal(rooms.length,15);assert.equal(links.length,20);assert.deepEqual(rooms.filter(r=>['empty','passage'].includes(r.type)),[]);
assert.equal(rooms.find(r=>r.id==='S').y,Math.max(...rooms.map(r=>r.y)));
for(const ability of['fire','lightning'])for(const branch of['E6','L6']){
 const m=new Maze();assert.equal(m.power,1);visit(m,'W');assert.equal(m.power,4);
 for(const value of[5,6,7]){const result=visit(m,'R');assert.equal(result.reward,1);assert.equal(m.power,value);assert.equal(m.waveDefeated,value-4);}
 assert(m.shirt&&m.cleared.has('R'));assert.equal(visit(m,'R').reward,0);
 for(const id of['C1','C2','C3'])assert.equal(m.plan(id),null,'Chest bypasses its guard: '+id);
 const powers=[7];for(const id of[branch,'E10','E20','E38','E80']){assert.equal(m.plan(id).path.length,1,'Main route backtracks');visit(m,id);powers.push(m.power);}
 assert.deepEqual(powers,[7,13,23,43,81,161]);visit(m,'A');assert.equal(m.power,161);assert.equal(m.resolve('A',ability).reward,2100);assert.equal(m.power,2261);assert(m.armor);assert.equal(m.resolve('A',ability).reward,0);
 visit(m,'E21');assert.equal(m.power,3261);for(const id of['C1','C2','C3']){assert.equal(m.plan(id).path.length,1);visit(m,id);}assert.equal(m.power,6861);
 assert.equal(m.plan('B').entrance,'C3');assert.equal(m.plan('B').path.length,1);visit(m,'B');assert.equal(m.power,12860);m.betray();assert.equal(m.power,2);assert(m.ended&&m.betrayed);assert.equal(m.betray(),false);
}
// Four independent boss entrances, all reached without unlocking the boss itself.
for(const entrance of['R','L6','E80','C3']){const m=new Maze();m.cleared=new Set(rooms.filter(r=>r.id!=='B').map(r=>r.id));m.open=new Set(m.cleared);m.current=entrance;for(const[a,b]of links)if(a!=='B'&&b!=='B')m.edges.add([a,b].sort().join(':'));assert.equal(m.plan('B').entrance,entrance);assert.equal(m.plan('B').path.length,1);}
const weak=new Maze();visit(weak,'W');for(let i=0;i<3;i++)visit(weak,'R');const miss=visit(weak,'B');assert.equal(miss.win,false);assert.equal(weak.power,7);assert.equal(miss.retreat.length,3);assert(weak.plan('B'));assert(!weak.ended);
const partial=new Maze();visit(partial,'W');visit(partial,'R');assert.equal(partial.waveDefeated,1);partial.power=1;assert.equal(partial.resolve('R').win,false);assert.equal(partial.waveDefeated,1);partial.power=2;partial.resolve('R');partial.resolve('R');assert.equal(partial.power,4);assert.equal(partial.waveDefeated,3);
assert.deepEqual(normalize(null),{speed:5,dig:.3,tempo:1});assert.deepEqual(normalize({speed:99,dig:-99,tempo:Infinity}),{speed:8,dig:.15,tempo:1});
console.log('PASS: compact 15-room graph, no empty intermediate rooms, bottom start, 3 separately rewarded foes, both branches + both abilities, forward route with no backtracking, guarded chests, multiple boss edges, repel and partial-wave retry, finale to 2, faster settings.');
