/* Optional development test; Node is NOT required to play. */
const assert = require('node:assert/strict');
const C = require('./curriculum.js');
const G = require('./goo-physics.js');
function permutations(xs) { return xs.length ? xs.flatMap((x,i)=>permutations(xs.filter((_,j)=>i!==j)).map(p=>[x,...p])) : [[]]; }
assert.deepEqual(C.lessons.map(l=>l.tasks.length), [8,9,8]);
let checked=0;
const variants=new Map();
const gooPlans=[[[440,300],[540,220],[600,320]],[[460,360],[580,360],[520,240],[400,240],[460,120]],[[280,320],[280,200],[400,220],[400,340],[720,320],[720,200],[600,220],[500,260]]];
for(const lesson of C.lessons) {
  assert.equal(new Set(lesson.tasks.map(t=>t.type)).size,lesson.tasks.length,'Every task uses a different mechanic');
  assert.equal(lesson.minutes,'9–12');
  for(let i=1;i<lesson.tasks.length;i++) {
    assert.notEqual(lesson.tasks[i].type,lesson.tasks[i-1].type);
    assert(lesson.tasks[i].level>=lesson.tasks[i-1].level);
  }
  for(const t of lesson.tasks) {
    const signature=JSON.stringify({points:t.points,edges:t.edges,rounds:t.rounds,walls:t.walls,rules:t.rules,masks:t.masks,initial:t.initial,path:t.path,goal:t.goal,target:t.target,targets:t.targets,objects:t.objects});
    const earlier=variants.get(t.type)||new Set();assert(!earlier.has(signature),t.id+' duplicate content');earlier.add(signature);variants.set(t.type,earlier);
    if(t.type==='goo') {
      const state=G.create(t);if(t.tutorialBalls){assert.equal(t.tutorialBalls.length,t.theme==='garden'?2:1);for(let i=0;i<600;i++)G.step(state,t,1/60);assert.equal(state.stable,0,'Tutorial waits for player');}assert(!G.add(state,{x:950,y:40},t).ok);assert.equal(state.used,0);
      if(t.docking){const fake=G.create(t);fake.nodes.push({x:500,y:260,px:500,py:260,fixed:false});for(let i=0;i<120;i++)G.step(fake,t,1/60);assert.equal(fake.stable,0,'Touching the center without connecting banks cannot win');}
      for(const [moveIndex,[x,y]]of gooPlans[lesson.id].entries()){
        if(t.docking&&moveIndex===gooPlans[lesson.id].length-1){const near=G.candidates(state,{x:500,y:300},t);assert(near.some(v=>state.nodes[v.i].x<500)&&near.some(v=>state.nodes[v.i].x>500),'Docking preview picks one connection from each bank');}
        const r=G.add(state,{x,y},t);assert(r.ok&&r.connections===2,t.id+' stable triangulated path');for(let i=0;i<120;i++)G.step(state,t,1/60);
        if(t.docking&&moveIndex<gooPlans[lesson.id].length-1){assert.equal(G.dockingPath(state,t).length,0);assert.equal(state.stable,0,'Separate halves cannot win');}
      }
      let reached=false;for(let i=0;i<(t.wind?1200:180);i++)if(G.step(state,t,1/60))reached=true;
      assert(reached,t.id+' physical structure reaches goal and holds for 1.2 seconds');
      if(t.wind){const positions=[];for(let i=0;i<600;i++){G.step(state,t,1/60);positions.push(state.nodes.at(-1).x);}assert(Math.max(...positions)-Math.min(...positions)>20,'Gusts visibly move the bridge');t.anchors.forEach(([x,y],i)=>{assert.equal(state.nodes[i].x,x);assert.equal(state.nodes[i].y,y);});}
      if(t.theme==='space'){assert.equal(t.supply,8);assert.equal(t.link,165);assert.equal(t.wind,0);assert.equal(state.used,8);assert.equal(G.add(state,{x:850,y:250},t).reason,'empty');}
      if(t.docking)assert(G.dockingPath(state,t).length>0,'Both banks must be joined');
      const before=state.used;assert(G.undo(state));if(t.docking)assert.equal(G.dockingPath(state,t).length,0,'Undo removes the docking link');assert.equal(state.used,before-1);assert.equal(state.stable,0);
      const looseTask={...t,initialBalls:undefined};const loose=G.create(looseTask);const a=loose.nodes[1];assert(G.add(loose,{x:a.x+t.link-35,y:a.y-80},t).ok);const startY=loose.nodes.at(-1).y;for(let i=0;i<90;i++)G.step(loose,t,1/60);assert(loose.nodes.at(-1).y>startY+15,'An unsupported ball actually falls');
    }
    if(t.type==='mirror') {
      assert(t.fixed.some(Boolean));assert.notDeepEqual(t.initial,t.target);
      for(let i=0;i<t.target.length;i++){const x=i%t.n,y=Math.floor(i/t.n),j=t.horizontal?(t.n-y-1)*t.n+x:y*t.n+t.n-x-1;assert.equal(t.target[i],t.target[j]);if(t.fixed[i])assert.equal(t.initial[i],t.target[i]);}
    }
    if(t.type==='robot') {
      assert(C.runRobot(t,t.solution),t.id);
      assert(!C.runRobot(t,[]),t.id+' must require a program');
      assert(!C.runRobot(t,['L']),t.id+' wall/bounds');
    }
    if(t.type==='sequence') {
      assert.equal(t.rounds.length,1,'No consecutive hidden rounds');
      for(const r of t.rounds) {
      assert.equal(r.options.filter(v=>v===r.answer).length,1);
      assert.equal(r.series[r.hole],r.answer);
      assert.equal(new Set(r.options).size,r.options.length);
      }
    }
    if(t.type==='hidden'){assert.equal(t.targets.length,t.theme==='space'?8:6);if(t.theme==='space')assert.equal(t.timeLimit,60);assert.equal(new Set(t.objects.map(o=>o.id)).size,t.objects.length);assert(t.targets.every(id=>t.objects.some(o=>o.id===id)));assert(t.objects.length>t.targets.length);}
    if(t.type==='slide') {
      assert.notDeepEqual(t.initial,t.goal);
      const queue=[t.initial],previous=new Map([[t.initial.join(','),null]]);let goalFound=false;
      for(let head=0;head<queue.length&&!goalFound;head++) {
        const board=queue[head];
        for(const at of C.slideNeighbors(board.indexOf(0),t.cols,t.rows)) {
          const next=board.slice();assert(C.slideMove(next,at,t));
          const key=next.join(',');if(previous.has(key))continue;
          previous.set(key,{board,at});queue.push(next);
          if(key===t.goal.join(',')){goalFound=true;break;}
        }
      }
      assert(goalFound,t.id+' slide must be solvable');let moves=0,key=t.goal.join(',');while(previous.get(key)){moves++;key=previous.get(key).board.join(',');}assert(moves<=6,'Introductory sliding puzzle needs at most six moves');
      const unchanged=t.initial.slice();assert(!C.slideMove(unchanged,unchanged.indexOf(0),t));assert.deepEqual(unchanged,t.initial);
    }
    if(t.type==='bridge') {
      assert(C.validBridge(t.ports,t));
      assert(!C.validBridge(t.initial,t));
      for(const ports of t.initial) for(const d of ports) assert(d>=0&&d<4);
      const broken=t.ports.map(p=>p.slice());broken[0]=[0,2];assert(!C.validBridge(broken,t));
    }
    if(t.type==='order') {
      assert(C.validOrder(t.solution,t));assert(C.orderErrors(t.solution,t).every(v=>!v));assert(C.orderErrors(t.solution.slice().reverse(),t).some(Boolean));
      assert.equal(permutations(t.items).filter(p=>C.validOrder(p,t)).length,1,t.id+' unique arrangement');
    }
    if(t.type==='lights') {
      const solutions=[];
      for(let mask=0;mask<1<<t.n;mask++) {
        const state=t.initial.slice();
        for(let i=0;i<t.n;i++) if(mask&(1<<i)) for(const j of t.masks[i]) state[j]=!state[j];
        if(state.every(Boolean)) solutions.push(mask);
      }
      assert.equal(solutions.length,1,t.id+' unique switches');
      assert(!t.initial.every(Boolean));
    }
    if(t.type==='trace') {
      const adjacency=t.points.map(()=>[]),keys=new Set();
      t.edges.forEach(([a,b],i)=>{const k=[a,b].sort().join('-');assert(!keys.has(k));keys.add(k);adjacency[a].push([b,i]);adjacency[b].push([a,i]);});
      const odd=adjacency.map((v,i)=>v.length%2?i:-1).filter(i=>i>=0);
      assert([0,2].includes(odd.length));
      const used=new Set(),stack=[odd[0]??0];let walked=0;
      while(stack.length){const v=stack.at(-1),e=adjacency[v].find(e=>!used.has(e[1]));if(e){used.add(e[1]);stack.push(e[0]);}else{stack.pop();walked++;}}
      assert.equal(used.size,t.edges.length,t.id+' connected Euler trail');
      assert.equal(walked,t.edges.length+1);
    }
    checked++;
  }
}
console.log(`PASS: ${checked} puzzles, solutions, unique answers, invalid routes, alternation and difficulty steps`);
