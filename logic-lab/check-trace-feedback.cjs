const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('./curriculum.js'),source=fs.readFileSync(__dirname+'/game.js','utf8');
const key=(a,b)=>[a,b].sort((a,b)=>a-b).join('-');
const functions=source.slice(source.indexOf('function visitPoint(i){'),source.indexOf('class TraceScene'));
const drawings=C.lessons.flatMap(l=>l.tasks).filter(t=>t.type==='trace');
function context(task){
 const status={textContent:'',dataset:{}},undo={disabled:true};let paused=false;
 const ctx={C,task,traceNotice:'',traceNoticeKind:'',tracePath:[],usedEdges:new Set(),solved:false,attempts:0,dragging:false,keyboardMode:false,traceTapMode:true,edgeKey:key,blocked:()=>paused,phaserScene:{redraw(){}},feedback(){},$:s=>s==='#trace-status'?status:s==='#trace-undo'?undo:null};
 ctx.success=()=>ctx.solved=true;vm.createContext(ctx);vm.runInContext(functions,ctx);ctx.pause=v=>paused=v;ctx.status=status;ctx.undo=undo;return ctx;
}
for(const task of drawings){
 let dead,blocked;
 function search(path,used){
  const state=C.traceStatus(task,used,path.at(-1));
  if(state==='deadend'&&!dead)dead=path;
  if(state==='blocked'&&!blocked)blocked=path;
  if(dead&&blocked||path.length>task.edges.length)return;
  for(const [a,b]of task.edges){const prev=path.at(-1),next=a===prev?b:b===prev?a:-1,k=key(a,b);if(next<0||used.has(k))continue;search([...path,next],new Set([...used,k]));if(dead&&blocked)return;}
 }
 for(let i=0;i<task.points.length&&(!dead||!blocked);i++)search([i],new Set());
 assert(dead,task.name+' has a testable dead end');
 for(const [path,kind]of [[dead,'deadend'],[blocked,'wrong']]){
  if(!path)continue;const ctx=context(task);for(const i of path)ctx.visitPoint(i);
  assert.equal(ctx.traceNoticeKind,kind);assert(ctx.status.textContent.includes(kind==='deadend'?'Заново':'Шаг назад'));
  const before=ctx.usedEdges.size,last=path.at(-1),previous=path.at(-2);
  assert.equal(ctx.undo.disabled,false);ctx.undoTrace();assert.equal(ctx.usedEdges.size,before-1);assert.equal(ctx.tracePath.at(-1),previous);assert(!ctx.usedEdges.has(key(last,previous)));
  assert.equal(ctx.tracePath.length,ctx.usedEdges.size+1);
  ctx.pause(true);const snapshot=JSON.stringify(ctx.tracePath);ctx.undoTrace();ctx.visitPoint(last);assert.equal(JSON.stringify(ctx.tracePath),snapshot);
 }
}
const house=drawings[0],ctx=context(house);
for(const i of [0,1,2,4,0])ctx.visitPoint(i);
const snapshot=JSON.stringify(ctx.tracePath),count=ctx.usedEdges.size;
ctx.visitPoint(1);assert.equal(JSON.stringify(ctx.tracePath),snapshot,'Repeated edge must preserve the route');assert.equal(ctx.usedEdges.size,count);assert.equal(ctx.traceNoticeKind,'wrong');assert(ctx.status.textContent.includes('Шаг назад'));
ctx.visitPoint(3);assert.equal(JSON.stringify(ctx.tracePath),snapshot,'Missing road must preserve the route');assert.equal(ctx.usedEdges.size,count);
ctx.visitPoint(4);assert.equal(ctx.usedEdges.size,count-1,'Tapping previous point undoes one edge');assert.equal(ctx.traceNotice,'');
// Continuous drawing can stop/resume, and an invalid endpoint reports recovery.
const drag=context(house),listeners={},capture=new Set(),points=house.points.map(([x,y])=>[x*300,y*330]);drag.traceTapMode=false;
const input=source.slice(source.indexOf('installTraceInput(){'),source.indexOf('installGooInput(){'));
const release=source.slice(source.indexOf('release(){'),source.indexOf('\ncoords(){'));
const scene=vm.runInContext('({'+input+','+release+'})',drag);
scene.scale={width:300,height:330};scene.coords=()=>points;scene.nearest=p=>points.findIndex(([x,y])=>Math.hypot(x-p.x,y-p.y)<25);
scene.game={canvas:{style:{},addEventListener:(n,f)=>listeners[n]=f,getBoundingClientRect:()=>({left:0,top:0,width:300,height:330}),setPointerCapture:i=>capture.add(i),hasPointerCapture:i=>capture.has(i),releasePointerCapture:i=>capture.delete(i)}};
scene.installTraceInput();
const event=i=>({clientX:points[i][0],clientY:points[i][1],pointerId:5,button:0,preventDefault(){}});
listeners.pointerdown(event(0));listeners.pointermove(event(1));listeners.pointerup(event(1));assert.equal(drag.usedEdges.size,1,'Lifting must preserve the line');
listeners.pointerdown(event(1));listeners.pointermove(event(3));listeners.pointerup(event(3));assert.equal(drag.usedEdges.size,1);assert.equal(drag.traceNoticeKind,'wrong');assert(drag.status.textContent.includes('Шаг назад'));
// All three stages retain a real start-to-finish solution and increase effort.
const roads=C.lessons.map(l=>l.tasks.find(t=>t.type==='bridge'));
assert.deepEqual(roads.map(t=>t.n),[3,3,4]);assert.deepEqual(roads.map(t=>t.path.length),[5,7,11]);
assert.equal(new Set(C.lessons.flatMap(l=>l.tasks).map(t=>t.id)).size,25,'New task ID must not collide with saved results');
const turns=t=>t.ports.filter(p=>p.length&&Math.abs(p[0]-p[1])%2===1).length;
assert(turns(roads[0])<turns(roads[1])&&turns(roads[1])<turns(roads[2]));
for(const t of roads)assert(C.validBridge(t.ports,t));
const moves=roads.map(t=>t.path.reduce((sum,i)=>{let p=t.initial[i].slice(),n=0;while(p.slice().sort().join()!==t.ports[i].slice().sort().join()&&n<4){p=p.map(d=>(d+1)%4);n++;}return sum+n;},0));
assert(moves[0]<moves[1]&&moves[1]<moves[2],'Minimum rotations must increase too');
console.log('PASS: all drawings detect dead ends and trapped routes; invalid moves preserve progress; undo, backtracking and pause; 5/7/11 road progression');
