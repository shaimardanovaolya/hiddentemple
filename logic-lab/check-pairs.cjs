/* Optional checks; Node is not needed to play. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const P=require('./pairs.js'),C=require('./curriculum.js');
const art={};vm.createContext(art);vm.runInContext('window=globalThis;'+fs.readFileSync(__dirname+'/hidden-objects.js','utf8')+'\n'+fs.readFileSync(__dirname+'/pairs.js','utf8'),art);
for(let lesson=0;lesson<3;lesson++){
  const t=C.lessons[lesson].tasks.at(-1);
  assert.equal(t.id,`${lesson+1}-8`);assert.equal(t.type,'pairs');assert.equal(t.initial.length,[16,24,32][lesson]);
  assert.equal(t.tutorial,lesson===0);assert.equal(t.timeLimit,lesson>=1?25:undefined);
  const counts=new Map();
  for(const c of t.initial){counts.set(c.picture,(counts.get(c.picture)||0)+1);const svg=art.LogicPairs.picture(c);assert(svg.includes(`viewBox="${c.side*50} 0 50 100"`));assert(!svg.includes('undefined'));assert(/<(path|circle|rect|ellipse)\b/.test(svg));}
  assert.equal(counts.size,t.pairCount);assert([...counts.values()].every(n=>n===2));
  for(const c of t.initial)assert(art.LogicPairs.picture(c).includes(`<rect x="${c.side*50}" y="0" width="50" height="100"/>`),'The drawing is clipped to its half even in wide cards');
  const state={board:t.initial.map(c=>({...c})),matched:[],selected:null,moves:0},original=JSON.stringify(t.initial);
  assert.equal(P.choose(state,-1),'ignored');assert.equal(P.choose(state,100),'ignored');assert.equal(P.choose(state,0),'select');assert.equal(P.choose(state,0),'cancel');assert.equal(state.moves,0);
  const a=state.board[0],b=state.board[1];assert.notEqual(a.picture,b.picture);
  P.choose(state,0);assert.equal(P.choose(state,1),'mismatch');assert.equal(state.board[0],a);assert.equal(state.board[1],b);assert.equal(state.moves,1);assert.equal(state.matched.length,0);
  const originalBoard=JSON.stringify(state.board);
  for(let n=0;n<80;n++){const eligible=state.board.map((c,i)=>i);P.choose(state,eligible[n%eligible.length]);P.choose(state,eligible[(n*7+3)%eligible.length]);assert.equal(JSON.stringify(state.board),originalBoard,'Every card keeps its original slot');}
  state.selected=null;
  for(const id of counts.keys()){
    if(state.matched.includes(id))continue;
    const indices=state.board.flatMap((c,i)=>c.picture===id?[i]:[]);assert.notEqual(state.board[indices[0]].side,state.board[indices[1]].side);
    assert.equal(P.choose(state,indices[0]),'select');assert.equal(P.choose(state,indices[1]),'match');assert.equal(P.choose(state,indices[0]),'ignored');
  }
  assert.equal(state.matched.length,t.pairCount);assert.equal(new Set(state.matched).size,t.pairCount);assert.equal(JSON.stringify(t.initial),original,'Replay uses the unchanged initial layout');
}
console.log('PASS: 16/24/32 halves, pictures, stationary mismatches, cancellation, matched protection, full solutions and replay');
