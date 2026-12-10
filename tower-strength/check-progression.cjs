const assert = require('node:assert/strict');
const R = require('./rules.js');

const targets = ['R25', 'R45', 'R125'];
const protectedFoes = [...targets, 'E300', 'BOSS'];
const lockedRooms = ['CT', 'C2', 'C1', 'D1', 'D2', 'F'];
const message = 'Открой третий сундук — получи огненный меч';

function copy(s) {
  const next = new R.State(s.params);
  Object.assign(next, s, {open: [...s.open], dead: [...s.dead], history: [...s.history]});
  return next;
}
function key(s) {
  // Repulsions and history cannot affect available actions; all rewards are one-time.
  return JSON.stringify([s.room, s.power, [...s.open].sort(), [...s.dead].sort()]);
}
function explore(params, label) {
  const initial = new R.State(params);
  const queue = [initial], visited = new Set([key(initial)]);
  let ready = null;
  function enqueue(s) {
    const k = key(s);
    if (!visited.has(k)) { visited.add(k); queue.push(s); }
  }
  for (let i = 0; i < queue.length; i++) {
    const s = queue[i];
    assert.ok(!s.open.includes('T2'), `${label}: T2 opened during search`);
    assert.ok(protectedFoes.every(id => !s.dead.includes(id)), `${label}: protected enemy defeated before T2`);
    for (const room of lockedRooms) assert.equal(s.roomGate(room), message);
    if (s.room === R.chests.T2.room && !s.chestGate('T2')) ready ||= s;

    for (const [a, b] of R.edges) {
      const destination = a === s.room ? b : b === s.room ? a : null;
      if (destination && !s.gate(destination)) {
        const next = copy(s); next.room = destination; enqueue(next);
      }
    }
    const enemy = s.enemy(s.room);
    if (enemy) {
      const next = copy(s);
      if (next.fight(enemy) === 'win') enqueue(next);
    }
    for (const [id, chest] of Object.entries(R.chests)) {
      if (id !== 'T2' && chest.room === s.room && !s.chestGate(id)) {
        const next = copy(s); assert.equal(next.collect(id), true); enqueue(next);
      }
    }
    assert.ok(queue.length < 100000, `${label}: search exceeded finite-state bound`);
  }
  assert.ok(ready, `${label}: no reachable unguarded T2`);
  const after = copy(ready);
  assert.equal(after.collect('T2'), true);
  assert.equal(after.god, true);
  for (const room of lockedRooms) assert.equal(after.roomGate(room), '');
  for (const room of ['CT', 'C2', 'C1']) {
    // gate checks adjacency and the current room's guard as well as the destination.
    const edge = R.edges.find(([a, b]) => a === room || b === room);
    const from = edge[0] === room ? edge[1] : edge[0];
    const probe = copy(after); probe.room = from;
    const guard = probe.enemy(from);
    if (guard) probe.dead.push(guard);
    assert.equal(probe.gate(room), '', `${label}: entrance to ${room} remains closed`);
  }
  assert.ok(targets.every(id => !after.dead.includes(id)), `${label}: chain targets must remain alive`);
  if (label === 'defaults') {
    const preview = after.chainPreview(targets);
    assert.equal(preview.ok, true);
    assert.equal(preview.gain, 195);
    const power = after.power;
    assert.equal(after.fightChain(targets).gain, 195);
    assert.equal(after.power, power + 195);
    assert.ok(targets.every(id => after.dead.includes(id)));
  }
  console.log(`PASS: ${label}, ${visited.size} reachable states before T2`);
}

const direct = new R.State();
direct.power = 999;
const before = {power: direct.power, dead: [...direct.dead], history: [...direct.history]};
assert.equal(direct.fight('R25'), 'locked');
assert.deepEqual({power: direct.power, dead: direct.dead, history: direct.history}, before);
const noChest = new R.State(); noChest.god = true; noChest.power = 999;
assert.equal(noChest.chainPreview(targets).ok, false);
const noSword = new R.State(); noSword.open.push('T2'); noSword.power = 999;
assert.equal(noSword.chainPreview(targets).ok, false);
explore(R.defaults, 'defaults');
explore({start: 20, barrel: 10, chest: 150}, 'maximum settings');
console.log('PASS: locked direct fight, chest and sword required for chain');

// Exercise the actual controller, including a direct floor/target request.
const fs = require('node:fs');
const source = fs.readFileSync(__dirname + '/game.js', 'utf8');
const start = source.indexOf(' executeIntent('), length = source.slice(start + 1).search(/\n [A-Za-z]\w*\(/);
const execute = new Function('R', 'return function ' + source.slice(start + 1, start + 1 + length))(R);
for (const intent of [
  {kind:'fight',id:'R25',room:'CT'},
  {kind:'move',id:'go:C1',room:'C1',point:{x:750,y:770}},
  {kind:'armor',id:'armor',room:'D1'}
]) {
  const state = new R.State(); state.room='BT'; state.power=999;
  const controller = {state,travelIntent:intent,queued:intent,routeVisual:{},aim:{},toast(t){this.message=t;}};
  execute.call(controller,intent);
  assert.equal(controller.message,message);
  assert.equal(controller.travelIntent,null);
  assert.equal(controller.routeVisual,null);
  assert.equal(state.room,'BT'); assert.equal(state.power,999); assert.deepEqual(state.dead,[]);
}
console.log('PASS: real controller rejects locked enemy, floor movement and armor intents');
